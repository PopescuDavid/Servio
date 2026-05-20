"use server";

// Diner-facing order-placement action.
//
// Flow:
//   1. Resolve restaurant by slug via the published view.
//   2. Resolve table by (restaurant_id, code).
//   3. Validate cart shape (max 50 lines, qty 1–99, valid UUIDs).
//   4. Find an active table_session for this table, or create one with a
//      fresh 32-byte random token (sha256 hash stored). Lifetime comes from
//      `restaurants.session_default_minutes`. v1 supports both session_modes
//      by auto-creating — staff_open_required gating UX lands later.
//   5. Look up every cart item + its options + choices in bulk. Filter by
//      restaurant_id so cross-tenant lines are rejected.
//   6. Recompute prices server-side. Browser cart is NEVER trusted for money.
//   7. Apply min_order_bani against the gross subtotal.
//   8. Dedupe: if an order with the same total was created in this session
//      in the last 5 seconds, return it instead of inserting again.
//      Catches double-taps + retry-after-timeout.
//   9. Insert orders row + order_items rows.
//  10. Insert notifications row of type 'order_placed' so the waiter floor
//      view + push pipeline picks it up.
//  11. Fire push (best-effort, non-blocking).
//
// All writes use the service-role client because the diner is anon.

import { createAdminClient } from "@/lib/supabase/admin";
import { sendPushForSession } from "@/lib/staff/push";
import { staffTranslator } from "@/lib/staff/i18n";

import {
  computeOrderTotals,
  isOptionRejection,
  recomputeLines,
  validateCartShape,
  type IncomingLine,
  type ItemRow,
  type OptionRow,
  type ChoiceRow,
  type ValidatedLine,
} from "./validate";

export type PlaceOrderInput = {
  slug: string;
  tableCode: string;
  lines: IncomingLine[];
};

export type PlaceOrderResult =
  | {
      ok: true;
      orderId: string;
      totalBani: number;
      itemCount: number;
      // Lines accepted (after server-side validation). Used by the diner UI
      // to confirm what actually got placed.
      acceptedLines: number;
    }
  | {
      ok: false;
      code:
        | "INVALID_INPUT"
        | "INVALID_TABLE"
        | "NOT_PUBLISHED"
        | "NOT_ACCEPTING_ORDERS"
        | "BELOW_MIN"
        | "EMPTY_CART"
        | "ITEMS_UNAVAILABLE"
        | "INVALID_OPTIONS"
        | "INTERNAL";
      message: string;
      // For ITEMS_UNAVAILABLE — itemIds that the diner should remove/refresh.
      unavailableItemIds?: string[];
      // For INVALID_OPTIONS — itemIds the diner should reopen and reconfigure
      // (required group missing, single-select group over-picked, etc).
      invalidOptionItemIds?: string[];
    };

const DEDUPE_WINDOW_SECONDS = 5;

export async function placeOrder(
  input: PlaceOrderInput
): Promise<PlaceOrderResult> {
  // 1) Validate input shape.
  let cart: IncomingLine[];
  try {
    cart = validateCartShape(input.lines);
  } catch (e) {
    return {
      ok: false,
      code: "INVALID_INPUT",
      message: e instanceof Error ? e.message : "Coș invalid.",
    };
  }

  const slug = String(input.slug ?? "").trim();
  const tableCode = String(input.tableCode ?? "").trim();
  if (!slug || !tableCode) {
    return {
      ok: false,
      code: "INVALID_INPUT",
      message: "Date lipsă.",
    };
  }

  const admin = createAdminClient();

  // 2) Resolve restaurant via the published view.
  const { data: rest, error: restErr } = await admin
    .from("public_restaurants")
    .select(
      "id, name, currency, locale, tax_rate_bps, service_charge_bps, min_order_bani, is_accepting_orders, session_mode"
    )
    .eq("slug", slug)
    .maybeSingle();
  if (restErr || !rest || !rest.id) {
    return {
      ok: false,
      code: "NOT_PUBLISHED",
      message: "Restaurantul nu este disponibil.",
    };
  }
  if (rest.is_accepting_orders === false) {
    return {
      ok: false,
      code: "NOT_ACCEPTING_ORDERS",
      message: "Restaurantul nu acceptă comenzi momentan.",
    };
  }

  const restaurantId = rest.id;
  const taxRateBps = rest.tax_rate_bps ?? 900;
  const serviceChargeBps = rest.service_charge_bps ?? 0;
  const minOrderBani = rest.min_order_bani ?? 0;
  const sessionMode = rest.session_mode ?? "auto_open_on_scan";
  const sessionMinutes = 60; // session lifetime when auto-creating; align with the
  // restaurant default later when staff-gating ships.
  // (public_restaurants doesn't expose session_default_minutes; defaulting
  // to a conservative value keeps the schema CHECK happy.)

  // 3) Resolve table.
  const { data: tbl, error: tblErr } = await admin
    .from("tables")
    .select("id, code, is_active")
    .eq("restaurant_id", restaurantId)
    .eq("code", tableCode)
    .maybeSingle();
  if (tblErr || !tbl || !tbl.is_active) {
    return {
      ok: false,
      code: "INVALID_TABLE",
      message: "Masa nu există.",
    };
  }
  const tableId = tbl.id;

  // 4) Find or create the active session.
  //
  // Note: we hard-code `auto_open_on_scan` regardless of the restaurant's
  // configured `session_mode` here in v1. The schema CHECK
  // `table_sessions_staff_required` requires a real `opened_by` user when
  // the session row's mode is `staff_open_required`, and the diner doesn't
  // have a staff identity to attach. The `mode` column records "how was
  // this session opened", not a policy — and right now we're auto-opening
  // every session from a diner action. The staff-gating UX (waiter taps
  // "Open table" on the floor view) lands in a follow-up spec; that flow
  // will create the session via a different code path and pass
  // `staff_open_required` + `opened_by = auth.uid()`.
  void sessionMode; // recorded only when staff opens it (future spec)
  const sessionId = await findOrCreateSession(
    admin,
    restaurantId,
    tableId,
    "auto_open_on_scan",
    sessionMinutes
  );
  if (!sessionId) {
    return {
      ok: false,
      code: "INTERNAL",
      message: "Nu am putut deschide masa. Încearcă din nou.",
    };
  }

  // 5) Fetch items + options + choices in parallel.
  const itemIds = Array.from(new Set(cart.map((l) => l.itemId)));
  const [itemsResult, optsResult, choicesResult] = await Promise.all([
    admin
      .from("items")
      .select("id, name, price_bani, station, is_available, restaurant_id")
      .in("id", itemIds),
    admin
      .from("item_options")
      .select("id, item_id, name, kind, is_required")
      .in("item_id", itemIds),
    // choices are filtered by their parent item_option_id after we have the
    // options list. Pull them all at once to save a round-trip.
    admin
      .from("item_option_choices")
      .select("id, item_option_id, label, price_delta_bani")
      .eq("restaurant_id", restaurantId),
  ]);

  if (itemsResult.error || optsResult.error || choicesResult.error) {
    return {
      ok: false,
      code: "INTERNAL",
      message: "Eroare la validarea coșului.",
    };
  }

  const itemsById = new Map<string, ItemRow>(
    (itemsResult.data ?? []).map((r) => [
      r.id,
      {
        id: r.id,
        name: r.name,
        price_bani: r.price_bani,
        station: r.station,
        is_available: r.is_available,
        restaurant_id: r.restaurant_id,
      },
    ])
  );
  const optionsByItem = new Map<string, OptionRow[]>();
  for (const o of optsResult.data ?? []) {
    const list = optionsByItem.get(o.item_id) ?? [];
    list.push({
      id: o.id,
      item_id: o.item_id,
      name: o.name,
      kind: o.kind,
      is_required: o.is_required,
    });
    optionsByItem.set(o.item_id, list);
  }
  const choicesByOption = new Map<string, ChoiceRow[]>();
  for (const c of choicesResult.data ?? []) {
    const list = choicesByOption.get(c.item_option_id) ?? [];
    list.push({
      id: c.id,
      item_option_id: c.item_option_id,
      label: c.label,
      price_delta_bani: c.price_delta_bani,
    });
    choicesByOption.set(c.item_option_id, list);
  }

  // 6) Recompute everything from the DB.
  const { validated, rejected } = recomputeLines(
    cart,
    itemsById,
    optionsByItem,
    choicesByOption,
    restaurantId
  );

  // Partition rejections so the diner gets the right next step: either
  // "remove items" (unavailable / missing / cross-tenant) or "reopen and
  // reconfigure" (required group missing, single-select over-picked,
  // bad/duplicate choice id). Option errors take priority because they're
  // recoverable in-place without losing the line.
  if (rejected.length > 0) {
    const optionRejects = rejected.filter(isOptionRejection);
    if (optionRejects.length > 0) {
      return {
        ok: false,
        code: "INVALID_OPTIONS",
        message:
          "Unele produse au opțiuni invalide. Deschide-le din nou și alege opțiunile corecte.",
        invalidOptionItemIds: optionRejects.map((r) => r.itemId),
      };
    }
    if (validated.length === 0) {
      return {
        ok: false,
        code: "ITEMS_UNAVAILABLE",
        message:
          "Niciun produs din coș nu mai este disponibil. Reîmprospătează meniul.",
        unavailableItemIds: rejected.map((r) => r.itemId),
      };
    }
    // Partial unavailable — fail the whole order so the diner sees exactly
    // what changed. Partial commits are confusing.
    return {
      ok: false,
      code: "ITEMS_UNAVAILABLE",
      message:
        "Unele produse nu mai sunt disponibile. Le-am scos din coș — confirmă din nou.",
      unavailableItemIds: rejected.map((r) => r.itemId),
    };
  }

  // 7) Totals + min-order check.
  const totals = computeOrderTotals(validated, taxRateBps, serviceChargeBps);
  if (minOrderBani > 0 && totals.grossBani < minOrderBani) {
    return {
      ok: false,
      code: "BELOW_MIN",
      message: `Minim ${(minOrderBani / 100).toLocaleString("ro-RO", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })} lei pentru a comanda.`,
    };
  }

  // 8) Dedupe: same session + same total + < 5s old → return existing order.
  const dedupeCutoff = new Date(
    Date.now() - DEDUPE_WINDOW_SECONDS * 1000
  ).toISOString();
  const { data: existing } = await admin
    .from("orders")
    .select("id, total_bani")
    .eq("table_session_id", sessionId)
    .eq("status", "pending_payment")
    .eq("total_bani", totals.totalBani)
    .gte("created_at", dedupeCutoff)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (existing?.id) {
    return {
      ok: true,
      orderId: existing.id,
      totalBani: totals.totalBani,
      itemCount: validated.reduce((acc, l) => acc + l.quantity, 0),
      acceptedLines: validated.length,
    };
  }

  // 9) Insert order + order_items. If the items insert fails, roll back the
  // order to avoid orphans.
  const { data: orderRow, error: orderErr } = await admin
    .from("orders")
    .insert({
      restaurant_id: restaurantId,
      table_session_id: sessionId,
      status: "pending_payment",
      subtotal_bani: totals.subtotalBani,
      service_charge_bani: totals.serviceChargeBani,
      tax_bani: totals.taxBani,
      total_bani: totals.totalBani,
      currency: rest.currency ?? "ron",
    })
    .select("id")
    .single();
  if (orderErr || !orderRow) {
    return {
      ok: false,
      code: "INTERNAL",
      message: "Nu am putut salva comanda.",
    };
  }
  const orderId = orderRow.id;

  const orderItemsRows = validated.map((l) => ({
    order_id: orderId,
    restaurant_id: restaurantId,
    item_id: l.itemId,
    name_snapshot: l.name,
    unit_price_bani_snapshot: l.unitPriceBani,
    quantity: l.quantity,
    // Store the underlying IDs alongside the RO labels so prep boards,
    // floor view, and bill panel can layer EN translations on top by
    // looking up `item_options.name_en` / `item_option_choices.label_en`.
    // Existing rows that pre-date this snapshot field simply render in
    // RO (no IDs → no overlay).
    options_snapshot: l.selections.map((s) => ({
      group_id: s.optionId,
      group_name: s.optionName,
      choice_id: s.choiceId,
      choice_label: s.choiceLabel,
      price_delta_bani: s.priceDeltaBani,
    })),
    line_total_bani: l.lineTotalBani,
    station: l.station,
    status: "pending" as const,
  }));

  const { error: itemsErr } = await admin
    .from("order_items")
    .insert(orderItemsRows);
  if (itemsErr) {
    // Clean up the orphan order. Best effort; if this also fails we accept
    // the orphan over surfacing two errors.
    await admin.from("orders").delete().eq("id", orderId);
    return {
      ok: false,
      code: "INTERNAL",
      message: "Nu am putut salva produsele. Încearcă din nou.",
    };
  }

  // 10) Notification for the waiter floor view.
  const itemCount = validated.reduce((acc, l) => acc + l.quantity, 0);
  const kitchenCount = validated
    .filter((l) => l.station === "kitchen")
    .reduce((acc, l) => acc + l.quantity, 0);
  const barCount = validated
    .filter((l) => l.station === "bar")
    .reduce((acc, l) => acc + l.quantity, 0);

  const { error: notifErr } = await admin.from("notifications").insert({
    restaurant_id: restaurantId,
    table_id: tableId,
    table_session_id: sessionId,
    type: "order_placed",
    status: "pending",
    payload: {
      order_id: orderId,
      total_bani: totals.totalBani,
      item_count: itemCount,
      kitchen_count: kitchenCount,
      bar_count: barCount,
    },
  });
  if (notifErr) {
    // Order is already committed — don't fail the diner. But surface the
    // failure loudly so the floor view going silent never becomes invisible.
    // eslint-disable-next-line no-console
    console.error("[placeOrder] notification insert failed", {
      orderId,
      restaurantId,
      tableId,
      error: notifErr,
    });
  }

  // 11) Best-effort push. Session-aware routing: if the table already
  // has an owner (this isn't the first order of the session), the
  // alert ONLY pings that chelner's devices — every other chelner on
  // the floor would otherwise get a buzz for a table they can't act
  // on. For the first order on a fresh session (claimed_by IS NULL),
  // we still fan out so the next chelner to look up can Preiau.
  void sendPushForSession(restaurantId, sessionId, (recipientLocale) => {
    const loc = recipientLocale ?? "ro-RO";
    const t = staffTranslator(loc);
    const totalLei = (totals.totalBani / 100).toLocaleString(
      loc === "en-US" ? "en-US" : "ro-RO",
      { minimumFractionDigits: 2, maximumFractionDigits: 2 }
    );
    return {
      title: t("push_new_order_title", { m: tbl.code }),
      body: t("push_items_total", { n: itemCount, m: totalLei }),
      url: "/dashboard/floor",
      tag: `order-placed:${orderId}`,
      data: { tableId, orderId, type: "order_placed" },
    };
  });

  return {
    ok: true,
    orderId,
    totalBani: totals.totalBani,
    itemCount,
    acceptedLines: validated.length,
  };
}

// ---------------------------------------------------------------------------
// Session bootstrap.
//
// One active session per table is guaranteed by the partial unique index
// `table_sessions_one_active_per_table_idx` from migration 0001. Doing the
// find-or-create in Node turned out to be flaky because supabase-js
// JSON-serializes a Node Buffer as `{type:'Buffer',data:[...]}` which
// Postgres can't cast to `bytea`. We moved the whole operation into a
// SQL function (see migrations 0011 + 0012) that uses Postgres-native
// `gen_random_bytes` and `digest`, atomically races against the partial
// unique index, and returns the resulting session id.
// ---------------------------------------------------------------------------
type AdminClient = ReturnType<typeof createAdminClient>;

async function findOrCreateSession(
  admin: AdminClient,
  restaurantId: string,
  tableId: string,
  mode: "auto_open_on_scan" | "staff_open_required",
  sessionMinutes: number
): Promise<string | null> {
  const { data, error } = await admin.rpc("find_or_create_table_session", {
    p_restaurant_id: restaurantId,
    p_table_id: tableId,
    p_mode: mode,
    p_minutes: sessionMinutes,
  });
  if (error) {
    // eslint-disable-next-line no-console
    console.error("[placeOrder] find_or_create_table_session failed", {
      restaurantId,
      tableId,
      mode,
      sessionMinutes,
      error,
    });
    return null;
  }
  return (data as string | null) ?? null;
}
