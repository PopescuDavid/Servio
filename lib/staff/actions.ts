"use server";

// Staff + diner-facing server actions for the floor / notification system.
//
//   requestCheck            — DINER, anon. Cookie/session-less for v1: relies
//                             on slug + tableCode in the form (validated
//                             against the public_restaurants view + tables
//                             table). Inserts notification via admin client.
//   claimNotification       — STAFF (owner/manager/waiter). First-claim wins
//                             via update-with-where-status='pending'.
//   resolveNotification     — STAFF. Sets resolved_at + status='resolved'.
//   savePushSubscription    — STAFF. Stores the browser's push endpoint so
//                             we can wake the device later.
//   removePushSubscription  — STAFF. Drops a single endpoint (logout / opt-out).
//
// Defense in depth: every staff action re-resolves the active membership
// server-side and checks the role allowlist. RLS would also block, but we
// want clean redirects, not 500s.

import { revalidatePath } from "next/cache";

import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { getActiveMembership } from "@/lib/auth/current";
import { sendPushForSession } from "@/lib/staff/push";
import {
  loadSessionBill,
  loadSessionBillBySlug,
  type SessionBill,
} from "@/lib/orders/session-bill";
import { getStaffLocale } from "@/lib/staff/locale";
import { staffTranslator } from "@/lib/staff/i18n";
import type { Database } from "@/lib/database.types";

const FLOOR_ROLES = new Set<Database["public"]["Enums"]["member_role"]>([
  "owner",
  "manager",
  "waiter",
]);

async function requireFloorStaff() {
  const active = await getActiveMembership();
  if (!active) throw new Error("Neautentificat");
  if (!FLOOR_ROLES.has(active.role)) throw new Error("Acces interzis");
  return active;
}

// Translates the `settle_table:unserved_items` exception raised by the
// SQL gate (migration 0023) into a friendly Romanian message that names
// the exact counts of preparing / ready items. Returns null if the
// supplied error isn't the unserved-items gate so the caller can keep
// its existing handling.
function formatSettleGateError(err: {
  message?: string | null;
  details?: string | null;
}): string | null {
  if (err.message !== "settle_table:unserved_items") return null;
  let preparing = 0;
  let ready = 0;
  try {
    const detail = JSON.parse(err.details ?? "{}") as {
      preparing?: number;
      ready?: number;
    };
    preparing = Number(detail.preparing ?? 0);
    ready = Number(detail.ready ?? 0);
  } catch {
    // detail malformed — fall through; the generic suffix below still reads OK.
  }
  const parts: string[] = [];
  if (ready > 0) {
    parts.push(`${ready} ${ready === 1 ? "articol" : "articole"} de ridicat`);
  }
  if (preparing > 0) {
    parts.push(
      `${preparing} ${preparing === 1 ? "articol" : "articole"} în pregătire`
    );
  }
  const suffix =
    parts.length > 0
      ? `: ${parts.join(" și ")}`
      : " — mai sunt produse de servit";
  return `Nu poți închide masa${suffix}. Marchează-le „servit" înainte.`;
}

// ---------- DINER ----------------------------------------------------------

export async function requestCheck(formData: FormData) {
  const slug = String(formData.get("slug") ?? "").trim();
  const tableCode = String(formData.get("tableCode") ?? "").trim();
  if (!slug || !tableCode) {
    return { ok: false as const, error: "Date lipsă." };
  }

  // Display-only fields. NEVER read total/payment from the client — bill
  // total comes from the DB via loadSessionBillBySlug.
  const paymentMethod = String(formData.get("payment_method") ?? "")
    .trim()
    .slice(0, 16);
  const noteRaw = String(formData.get("note") ?? "")
    .trim()
    .slice(0, 200);

  const admin = createAdminClient();

  const { data: rest } = await admin
    .from("public_restaurants")
    .select("id, name")
    .eq("slug", slug)
    .maybeSingle();
  if (!rest?.id) {
    return { ok: false as const, error: "Restaurant inexistent." };
  }

  const { data: tbl } = await admin
    .from("tables")
    .select("id, code, label, is_active")
    .eq("restaurant_id", rest.id)
    .eq("code", tableCode)
    .maybeSingle();
  if (!tbl || !tbl.is_active) {
    return { ok: false as const, error: "Masa nu există." };
  }

  // Authoritative bill — from the DB, not from formData.
  const bill = await loadSessionBillBySlug(slug, tableCode);
  if (!bill || bill.orderCount === 0) {
    return {
      ok: false as const,
      error: "Plasează o comandă mai întâi.",
    };
  }

  const { data: existing } = await admin
    .from("notifications")
    .select("id")
    .eq("table_id", tbl.id)
    .eq("type", "check_requested")
    .eq("status", "pending")
    .maybeSingle();
  if (existing) {
    return {
      ok: true as const,
      duplicate: true,
      message: "Chelnerul a fost deja anunțat. Vine imediat.",
    };
  }

  const payload: Record<string, string | number> = {
    total_bani: bill.totalBani,
    item_count: bill.itemCount,
    order_count: bill.orderCount,
  };
  if (paymentMethod) payload.payment_method = paymentMethod;
  if (noteRaw) payload.note = noteRaw;

  const { error: insErr } = await admin.from("notifications").insert({
    restaurant_id: rest.id,
    table_id: tbl.id,
    table_session_id: bill.sessionId,
    type: "check_requested",
    status: "pending",
    payload: payload as Record<string, string | number> & {
      [key: string]: string | number;
    },
  });
  if (insErr) {
    if (insErr.code === "23505") {
      return {
        ok: true as const,
        duplicate: true,
        message: "Chelnerul a fost deja anunțat.",
      };
    }
    return { ok: false as const, error: "Eroare. Încearcă din nou." };
  }

  // Per-locale title/body resolved per subscription so a chelner who
  // set their floor view to EN gets the English alert, even though we
  // don't know their language at the moment the diner taps the button.
  // Session-aware routing: by the time a diner taps "cere nota", the
  // session almost always has an owner (the chelner who took the first
  // order). Push only to them — every other chelner on the floor would
  // otherwise get a buzz for a table they can't act on.
  void sendPushForSession(rest.id, bill.sessionId, (recipientLocale) => {
    const t = staffTranslator(recipientLocale ?? "ro-RO");
    const totalLei = (bill.totalBani / 100).toLocaleString(
      (recipientLocale ?? "ro-RO") === "en-US" ? "en-US" : "ro-RO",
      { minimumFractionDigits: 2, maximumFractionDigits: 2 }
    );
    const parts: string[] = [
      t("push_items_total", { n: bill.itemCount, m: totalLei }),
      t("push_order_count", { n: bill.orderCount }),
    ];
    if (paymentMethod) {
      parts.push(paymentMethod === "card" ? t("payment_card") : t("payment_cash"));
    }
    let body = parts.join(" · ");
    if (noteRaw) body += ` · „${noteRaw}"`;
    return {
      title: t("push_check_title", { m: tbl.code }),
      body,
      url: "/dashboard/floor",
      tag: `check-requested:${tbl.id}`,
      data: { tableId: tbl.id, type: "check_requested" },
    };
  });

  return {
    ok: true as const,
    message: "Chelnerul a fost anunțat. Vine imediat.",
  };
}

// ---------- STAFF ----------------------------------------------------------

export type ClaimNotificationResult =
  | { ok: true; code: "OK" | "ALREADY_MINE" }
  | {
      ok: false;
      code: "NOT_FOUND" | "NOT_PENDING" | "SESSION_TAKEN" | "INTERNAL";
      error: string;
    };

export async function claimNotification(
  formData: FormData
): Promise<ClaimNotificationResult> {
  const active = await requireFloorStaff();
  const supabase = createClient();

  const id = String(formData.get("id") ?? "");
  if (!id) throw new Error("ID lipsă");

  const userId = (await supabase.auth.getUser()).data.user?.id;
  if (!userId) throw new Error("Neautentificat");

  // Atomic claim. The RPC (migration 0027) locks the notification AND
  // its session with FOR UPDATE inside a single transaction, so two
  // waiters racing the button on the same notification — or even on
  // two DIFFERENT notifications of the same session — can never end
  // up in an inconsistent state. The previous two-statement CAS
  // (notification THEN session) had a microsecond window where the
  // session check could miss while the notification update still went
  // through, leaving a "ghost" claim on someone else's table.
  //
  // Outcome codes mirror the RPC's return values; see the migration
  // header for the canonical meaning of each.
  const { data, error } = await supabase.rpc("claim_notification_atomic", {
    p_notification_id: id,
    p_user_id: userId,
    p_restaurant_id: active.restaurant_id,
  });

  if (error) {
    // eslint-disable-next-line no-console
    console.error("[claimNotification] RPC failed", { id, error });
    return {
      ok: false,
      code: "INTERNAL",
      error: "Eroare la preluare. Încearcă din nou.",
    };
  }

  // Supabase returns the scalar text directly for a non-table-returning
  // function; we accept both forms (string or array-of-string) so a
  // future supabase-js change in RPC unwrapping doesn't break us.
  const outcome: string = Array.isArray(data)
    ? String(data[0] ?? "")
    : String(data ?? "");

  revalidatePath("/dashboard/floor");

  switch (outcome) {
    case "OK":
      return { ok: true, code: "OK" };
    case "ALREADY_MINE":
      // Idempotent re-tap (double-click, multi-device). Same outcome
      // as OK from the caller's perspective — they own the claim now.
      return { ok: true, code: "ALREADY_MINE" };
    case "NOT_FOUND":
      return {
        ok: false,
        code: "NOT_FOUND",
        error: "Notificarea nu mai există.",
      };
    case "NOT_PENDING":
      return {
        ok: false,
        code: "NOT_PENDING",
        error: "Preluată chiar acum de alt chelner.",
      };
    case "SESSION_TAKEN":
      return {
        ok: false,
        code: "SESSION_TAKEN",
        error: "Masa e gestionată deja de alt chelner.",
      };
    default:
      // Defensive: if the RPC ever adds a new code we don't recognize,
      // surface it instead of silently dropping the claim.
      // eslint-disable-next-line no-console
      console.warn("[claimNotification] unknown RPC outcome", outcome);
      return {
        ok: false,
        code: "INTERNAL",
        error: "Rezultat neașteptat. Reîmprospătează lista.",
      };
  }
}

export async function resolveNotification(formData: FormData) {
  const active = await requireFloorStaff();
  const supabase = createClient();

  const id = String(formData.get("id") ?? "");
  if (!id) throw new Error("ID lipsă");

  const userId = (await supabase.auth.getUser()).data.user?.id;
  if (!userId) throw new Error("Neautentificat");

  // Fetch the notification first to learn its type + session. Resolving a
  // check_requested notification triggers full settlement (orders→paid,
  // session→closed); resolving an order_placed just marks the alert handled.
  const { data: notif } = await supabase
    .from("notifications")
    .select("id, type, table_session_id, status, claimed_by")
    .eq("id", id)
    .eq("restaurant_id", active.restaurant_id)
    .maybeSingle();
  if (!notif) {
    return { ok: false as const, error: "Notificarea nu există." };
  }

  // Claim ownership gate for waiters. A second waiter clicking "Plată
  // finalizată" on someone else's claimed "Cere nota" would otherwise
  // close the table from under them and trigger settlement attribution
  // to the wrong person. Owner / manager bypass for supervisory override.
  if (active.role === "waiter") {
    if (notif.status === "pending") {
      return { ok: false as const, error: "Preia notificarea întâi." };
    }
    if (notif.claimed_by && notif.claimed_by !== userId) {
      return {
        ok: false as const,
        error: "Notificarea e preluată de alt chelner.",
      };
    }
  }

  if (notif.type === "check_requested" && notif.table_session_id) {
    // Atomic: marks every pending_payment order for the session as paid,
    // closes the session, resolves every pending/claimed notification on it
    // (including this one). See migration 0014.
    //
    // The function will RAISE `settle_table:unserved_items` (migration 0023)
    // if any order_items are still pending/preparing/ready — protects the
    // diner-initiated "Cere nota" path from closing a session with food
    // still on the pass.
    const { error } = await supabase.rpc("settle_table", {
      p_session_id: notif.table_session_id,
      p_actor_user_id: userId,
    });
    if (error) {
      const gateMsg = formatSettleGateError(error);
      if (gateMsg) return { ok: false as const, error: gateMsg };
      throw error;
    }
  } else {
    // order_placed (or any future type): single-row update.
    const now = new Date().toISOString();
    const { error } = await supabase
      .from("notifications")
      .update({
        status: "resolved",
        claimed_by: userId,
        claimed_at: now,
        resolved_by: userId,
        resolved_at: now,
      })
      .eq("id", id)
      .eq("restaurant_id", active.restaurant_id)
      .in("status", ["pending", "claimed"]);
    if (error) throw error;
  }

  revalidatePath("/dashboard/floor");
  return { ok: true as const };
}

// ---------- TABLE SETTLE / ABANDON (waiter-initiated) ---------------------
// For the "diner paid the waiter verbally" or "group left" flows. The diner
// never tapped a button — the waiter operates directly on the table tile.

export async function settleTableDirect(formData: FormData) {
  const active = await requireFloorStaff();
  const supabase = createClient();
  const sessionId = String(formData.get("session_id") ?? "");
  if (!sessionId) throw new Error("ID sesiune lipsă");

  const userId = (await supabase.auth.getUser()).data.user?.id;
  if (!userId) throw new Error("Neautentificat");

  // Sanity: confirm the session belongs to this restaurant + enforce
  // session-level claim ownership (migration 0026). The tile is hidden
  // from non-owners in the UI but the server still gates so a stale
  // tap or a DevTools call can't close someone else's table.
  const { data: sess } = await supabase
    .from("table_sessions")
    .select("id, claimed_by")
    .eq("id", sessionId)
    .eq("restaurant_id", active.restaurant_id)
    .maybeSingle();
  if (!sess) return { ok: false as const, error: "Sesiune inexistentă." };
  if (sess.claimed_by && sess.claimed_by !== userId) {
    return {
      ok: false as const,
      error: "Masa e gestionată de alt chelner.",
    };
  }

  // Gate: refuse to close the table while the kitchen/bar still owes the
  // diner food. `order_items.status in (pending, preparing, ready)` means
  // either still cooking or sitting on the pass — closing now would lose
  // the work. We use the admin client because the membership check above
  // already authorized this staff member for this restaurant.
  //
  // Abandon is intentionally NOT gated — it's the escape hatch when the
  // group leaves or the kitchen is stuck. See `abandonTable` below.
  const admin = createAdminClient();
  const { data: openOrders } = await admin
    .from("orders")
    .select("id")
    .eq("table_session_id", sessionId)
    .in("status", ["pending_payment", "paid", "preparing", "ready"]);
  const openOrderIds = (openOrders ?? []).map((o) => o.id);
  if (openOrderIds.length > 0) {
    const { data: unserved } = await admin
      .from("order_items")
      .select("status, quantity")
      .in("order_id", openOrderIds)
      .in("status", ["pending", "preparing", "ready"]);
    if (unserved && unserved.length > 0) {
      let preparing = 0;
      let ready = 0;
      for (const row of unserved) {
        const q = row.quantity ?? 1;
        if (row.status === "ready") ready += q;
        else preparing += q;
      }
      const parts: string[] = [];
      if (ready > 0) {
        parts.push(
          `${ready} ${ready === 1 ? "articol" : "articole"} de ridicat`
        );
      }
      if (preparing > 0) {
        parts.push(
          `${preparing} ${preparing === 1 ? "articol" : "articole"} în pregătire`
        );
      }
      return {
        ok: false as const,
        error: `Nu poți închide masa: ${parts.join(" și ")}. Marchează-le „servit" înainte.`,
      };
    }
  }

  const { error } = await supabase.rpc("settle_table", {
    p_session_id: sessionId,
    p_actor_user_id: userId,
  });
  if (error) {
    // Defense in depth: the JS preflight above should catch unserved
    // items, but an item could flip back to a non-served status in the
    // micro-window between the preflight and the RPC. The SQL gate
    // (migration 0023) still trips and surfaces the same error code.
    const gateMsg = formatSettleGateError(error);
    if (gateMsg) return { ok: false as const, error: gateMsg };
    throw error;
  }

  revalidatePath("/dashboard/floor");
  return { ok: true as const };
}

export async function abandonTable(formData: FormData) {
  const active = await requireFloorStaff();
  const supabase = createClient();
  const sessionId = String(formData.get("session_id") ?? "");
  if (!sessionId) throw new Error("ID sesiune lipsă");

  const userId = (await supabase.auth.getUser()).data.user?.id;
  if (!userId) throw new Error("Neautentificat");

  const { data: sess } = await supabase
    .from("table_sessions")
    .select("id, claimed_by")
    .eq("id", sessionId)
    .eq("restaurant_id", active.restaurant_id)
    .maybeSingle();
  if (!sess) return { ok: false as const, error: "Sesiune inexistentă." };
  if (sess.claimed_by && sess.claimed_by !== userId) {
    return {
      ok: false as const,
      error: "Masa e gestionată de alt chelner.",
    };
  }

  const { error } = await supabase.rpc("abandon_table", {
    p_session_id: sessionId,
    p_actor_user_id: userId,
  });
  if (error) throw error;

  revalidatePath("/dashboard/floor");
  return { ok: true as const };
}

// ---------- READ: TABLE BILL (waiter inspects details) -------------------

// Fetches the full bill for a single table — every order, every line,
// every selection — so the floor view's table action sheet can show the
// waiter the complete picture before they settle or abandon.
//
// Uses `loadSessionBill` under the hood (admin client) but only AFTER
// verifying the table belongs to the caller's active restaurant. The
// admin escalation is gated by the membership check; RLS would also block
// cross-tenant access at the DB level (defense in depth).
export async function getTableBillForStaff(
  tableId: string,
  // Caller (FloorLive) passes its current locale so the bill rendering
  // matches the rest of the EN-toggled UI. Falls back to RO when
  // omitted, which keeps the existing dashboard pages safe.
  locale?: string
): Promise<{ ok: true; bill: SessionBill | null } | { ok: false; error: string }> {
  if (!tableId) return { ok: false, error: "ID masă lipsă." };
  const active = await requireFloorStaff();
  const supabase = createClient();

  const { data: tbl, error } = await supabase
    .from("tables")
    .select("id, restaurant_id")
    .eq("id", tableId)
    .maybeSingle();
  if (error) return { ok: false, error: "Eroare la căutarea mesei." };
  if (!tbl || tbl.restaurant_id !== active.restaurant_id) {
    return { ok: false, error: "Masă invalidă." };
  }

  // Session-ownership gate (migration 0026). The tile is hidden from
  // non-owners in the UI but a stale tap or a DevTools call shouldn't
  // leak bill details either. We resolve the active session for the
  // table and refuse to load its bill for anyone other than the
  // claimer. Unowned + closed sessions stay open to all callers.
  const userId = (await supabase.auth.getUser()).data.user?.id;
  if (!userId) return { ok: false, error: "Neautentificat." };
  const { data: sess } = await supabase
    .from("table_sessions")
    .select("id, claimed_by")
    .eq("table_id", tableId)
    .eq("restaurant_id", active.restaurant_id)
    .eq("status", "active")
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();
  if (sess?.claimed_by && sess.claimed_by !== userId) {
    return { ok: false, error: "Masa e gestionată de alt chelner." };
  }

  const bill = await loadSessionBill(active.restaurant_id, tableId, locale);
  return { ok: true, bill };
}

// ---------- PUSH SUBSCRIPTIONS --------------------------------------------

export async function savePushSubscription(formData: FormData) {
  const active = await requireFloorStaff();
  const supabase = createClient();

  const endpoint = String(formData.get("endpoint") ?? "");
  const p256dh = String(formData.get("p256dh") ?? "");
  const auth = String(formData.get("auth") ?? "");
  const userAgent = String(formData.get("user_agent") ?? "").slice(0, 400);

  if (!endpoint || !p256dh || !auth) {
    return { ok: false as const, error: "Date push incomplete." };
  }

  const userId = (await supabase.auth.getUser()).data.user?.id;
  if (!userId) return { ok: false as const, error: "Neautentificat." };

  // Upsert by endpoint — the unique constraint guards duplicates if the
  // same browser registers twice. We use the admin client for the upsert
  // path because Supabase's `upsert` over a unique constraint requires the
  // row to be visible to RLS, and authenticated SELECT on push_subscriptions
  // is scoped to `user_id = auth.uid()` (so a stale row from another user
  // would error). Re-binding the endpoint to the current user is the
  // correct behavior when a phone is shared between shifts.
  // Always perform the original (legacy-shaped) upsert first so push
  // never breaks because of the new column — same query that worked
  // before the i18n work landed.
  const admin = createAdminClient();
  const { error } = await admin
    .from("push_subscriptions")
    .upsert(
      {
        user_id: userId,
        restaurant_id: active.restaurant_id,
        endpoint,
        p256dh,
        auth,
        user_agent: userAgent || null,
        last_used_at: new Date().toISOString(),
      },
      { onConflict: "endpoint" }
    );

  if (error) {
    // eslint-disable-next-line no-console
    console.error("[push] save subscription failed", error);
    return { ok: false as const, error: "Salvarea a eșuat." };
  }

  // Tolerant locale stamp: stamp the chelner's current floor-view
  // language onto the subscription so the next push picks the right
  // copy. Wrapped in try/catch + a tolerant Postgres error log because
  // the `locale` column lands in migration 0036 — until that migration
  // is applied to the remote project, this update silently no-ops and
  // pushes fall back to Romanian (the legacy behaviour).
  try {
    const locale = getStaffLocale();
    const { error: localeErr } = await admin
      .from("push_subscriptions")
      .update({ locale })
      .eq("endpoint", endpoint);
    if (localeErr && process.env.NODE_ENV !== "production") {
      // eslint-disable-next-line no-console
      console.warn(
        "[push] locale stamp skipped (apply migration 0036 to enable EN copy):",
        localeErr.message
      );
    }
  } catch {
    // Defensive — never let locale persistence block the subscribe path.
  }

  return { ok: true as const };
}

// Server-only helper used by the floor page render path. Keeps the
// user's push subscription rows in sync with their currently active
// `staff_locale` cookie WITHOUT requiring them to touch the toggle —
// covers the "subscription pre-dates the locale column" case where
// the row's locale is still NULL.
//
// Safe to call on every render: a single keyed UPDATE, and the
// query degrades to a no-op when the column doesn't exist
// (pre-migration-0036 deployments). Errors are swallowed so the
// floor view never breaks because of this side-effect.
export async function syncStaffPushLocaleForCurrentUser(
  userId: string,
  locale: string
): Promise<void> {
  try {
    const admin = createAdminClient();
    await admin
      .from("push_subscriptions")
      .update({ locale })
      .eq("user_id", userId);
  } catch {
    // Never let locale persistence break a page render.
  }
}

// Called by `StaffLanguageToggle` after the user flips RO ⇄ EN so the
// next push lands in their current language. Fire-and-forget from the
// client's perspective: any failure here just means the next push uses
// the previously-stored locale (or RO if the migration hasn't been
// applied yet), which is acceptable.
export async function updateStaffPushLocale(formData: FormData) {
  const supabase = createClient();
  const userId = (await supabase.auth.getUser()).data.user?.id;
  if (!userId) return { ok: false as const, error: "Neautentificat." };

  const raw = String(formData.get("locale") ?? "").toLowerCase();
  const locale = raw.startsWith("en") ? "en-US" : "ro-RO";

  // Admin client because RLS scopes the table to `auth.uid()` and we
  // want a deterministic update path that doesn't drift on the auth
  // context. The `eq("user_id", userId)` guard keeps us strictly within
  // the calling user's rows — same gate RLS would have applied.
  const admin = createAdminClient();
  const { error } = await admin
    .from("push_subscriptions")
    .update({ locale })
    .eq("user_id", userId);

  if (error) {
    // Tolerant: pre-migration the `locale` column doesn't exist on the
    // remote project and the UPDATE errors. Treat as a no-op so the
    // toggle flip stays instant; pushes will keep arriving in RO until
    // migration 0036 is applied, then EN starts working automatically.
    if (process.env.NODE_ENV !== "production") {
      // eslint-disable-next-line no-console
      console.warn(
        "[push] locale update skipped (apply migration 0036 to enable EN copy):",
        error.message
      );
    }
    return { ok: true as const };
  }
  return { ok: true as const };
}

export async function removePushSubscription(formData: FormData) {
  const supabase = createClient();
  const endpoint = String(formData.get("endpoint") ?? "");
  if (!endpoint) return { ok: false as const, error: "Endpoint lipsă." };

  const userId = (await supabase.auth.getUser()).data.user?.id;
  if (!userId) return { ok: false as const, error: "Neautentificat." };

  const { error } = await supabase
    .from("push_subscriptions")
    .delete()
    .eq("endpoint", endpoint)
    .eq("user_id", userId);

  if (error) return { ok: false as const, error: error.message };
  return { ok: true as const };
}
