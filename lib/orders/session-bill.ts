// Server-only fetcher: the authoritative session bill for a given table.
// Reads ORDERS (not the client cart). VAT is extracted from each order's
// gross totals (matches placeOrder's totals model). Used by the diner page
// for the bill view + by the requestCheck server action for the
// authoritative total it pushes to the waiter notification.

import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import {
  loadOptionEnOverlay,
  parseSnapshotSelections,
} from "@/lib/staff/option-en-overlay";

export type SessionBillLine = {
  id: string;
  name: string;
  quantity: number;
  unitPriceBani: number;
  lineTotalBani: number;
  selections: Array<{ label: string; priceDeltaBani: number }>;
  // Per-item lifecycle: pending → preparing → ready → served (or cancelled).
  // Lives on `order_items.status`. The order-level status tracks payment,
  // NOT kitchen progress, so this is the source of truth for "is the food
  // still owed to the table".
  status: string;
};

export type SessionBillOrder = {
  id: string;
  createdAt: string;
  status: string;
  totalBani: number;
  lines: SessionBillLine[];
};

export type SessionBill = {
  sessionId: string;
  expiresAt: string;
  orders: SessionBillOrder[];
  subtotalBani: number;
  taxBani: number;
  serviceChargeBani: number;
  totalBani: number;
  itemCount: number;
  orderCount: number;
  // Aggregate of items still owed to the table (status in pending/
  // preparing/ready). Used by the waiter's settle gate so we never close
  // a table while the kitchen is still cooking or food is sitting on
  // the pass.
  unservedItemCount: number;
  preparingItemCount: number;
  readyItemCount: number;
};

const COUNTED_STATUSES = [
  "pending_payment",
  "paid",
  "preparing",
  "ready",
  "served",
] as const;

export async function loadSessionBill(
  restaurantId: string,
  tableId: string,
  // Optional diner locale. When this is an English-family tag (e.g.
  // 'en-US'), line-item names get overlaid with `items.name_en` from
  // the current menu, so the "My bill" sheet matches the rest of the
  // EN page. The DB still stores RO in `name_snapshot` — kitchen
  // tickets and the requestCheck push to the waiter both keep RO.
  locale?: string
): Promise<SessionBill | null> {
  const admin = createAdminClient();
  const useEn =
    typeof locale === "string" && locale.toLowerCase().startsWith("en");

  const { data: session } = await admin
    .from("table_sessions")
    .select("id, expires_at")
    .eq("table_id", tableId)
    .eq("status", "active")
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();
  if (!session?.id) return null;

  const { data: orders } = await admin
    .from("orders")
    .select("id, status, subtotal_bani, tax_bani, service_charge_bani, total_bani, created_at")
    .eq("table_session_id", session.id)
    .in("status", COUNTED_STATUSES)
    .order("created_at", { ascending: true });

  if (!orders || orders.length === 0) {
    return {
      sessionId: session.id,
      expiresAt: session.expires_at,
      orders: [],
      subtotalBani: 0,
      taxBani: 0,
      serviceChargeBani: 0,
      totalBani: 0,
      itemCount: 0,
      orderCount: 0,
      unservedItemCount: 0,
      preparingItemCount: 0,
      readyItemCount: 0,
    };
  }

  const orderIds = orders.map((o) => o.id);
  const { data: items } = await admin
    .from("order_items")
    .select("id, order_id, item_id, name_snapshot, unit_price_bani_snapshot, quantity, line_total_bani, options_snapshot, status")
    .in("order_id", orderIds)
    .order("created_at", { ascending: true });

  // EN overlay: one extra SELECT against `items` for the (small) set
  // of item_ids touched by this session. Misses (item deleted /
  // never had EN typed) fall back to the canonical RO snapshot.
  const nameEnByItem = new Map<string, string>();
  let optionOverlay: Awaited<ReturnType<typeof loadOptionEnOverlay>> = {
    groupNameById: new Map(),
    choiceLabelById: new Map(),
  };
  if (useEn && items && items.length > 0) {
    const itemIds = Array.from(
      new Set(
        items
          .map((it) => it.item_id)
          .filter((id): id is string => !!id)
      )
    );
    if (itemIds.length > 0) {
      const { data: enRows } = await admin
        .from("items")
        .select("id, name_en")
        .in("id", itemIds);
      for (const row of enRows ?? []) {
        const trimmed = row.name_en?.trim();
        if (trimmed) nameEnByItem.set(row.id, trimmed);
      }
    }
    // Option-label EN overlay — needs the same lookup as the prep
    // board so the diner's "My bill" sheet and the chelner's bill
    // panel match. The helper reuses a server client; `admin`'s
    // service-role escalation only matters for the items SELECT in
    // this function.
    const gids: string[] = [];
    const cids: string[] = [];
    for (const it of items) {
      for (const sel of parseSnapshotSelections(it.options_snapshot)) {
        if (sel.group_id) gids.push(sel.group_id);
        if (sel.choice_id) cids.push(sel.choice_id);
      }
    }
    optionOverlay = await loadOptionEnOverlay(gids, cids);
  }

  const itemsByOrder = new Map<string, SessionBillLine[]>();
  let itemCount = 0;
  let unservedItemCount = 0;
  let preparingItemCount = 0;
  let readyItemCount = 0;
  for (const it of items ?? []) {
    itemCount += it.quantity;
    if (it.status === "pending" || it.status === "preparing") {
      preparingItemCount += it.quantity;
      unservedItemCount += it.quantity;
    } else if (it.status === "ready") {
      readyItemCount += it.quantity;
      unservedItemCount += it.quantity;
    }
    const sel = parseSnapshotSelections(it.options_snapshot).map((s) => {
      const enChoice =
        useEn && s.choice_id
          ? optionOverlay.choiceLabelById.get(s.choice_id)
          : undefined;
      return {
        label: enChoice || s.choice_label || "",
        priceDeltaBani:
          (s as unknown as { price_delta_bani?: number }).price_delta_bani ?? 0,
      };
    });
    const list = itemsByOrder.get(it.order_id) ?? [];
    const enName = it.item_id ? nameEnByItem.get(it.item_id) : undefined;
    list.push({
      id: it.id,
      name: enName ?? it.name_snapshot,
      quantity: it.quantity,
      unitPriceBani: it.unit_price_bani_snapshot,
      lineTotalBani: it.line_total_bani,
      selections: sel,
      status: it.status,
    });
    itemsByOrder.set(it.order_id, list);
  }

  let subtotalBani = 0;
  let taxBani = 0;
  let serviceChargeBani = 0;
  let totalBani = 0;
  const shaped: SessionBillOrder[] = orders.map((o) => {
    subtotalBani += o.subtotal_bani;
    taxBani += o.tax_bani;
    serviceChargeBani += o.service_charge_bani;
    totalBani += o.total_bani;
    return {
      id: o.id,
      createdAt: o.created_at,
      status: o.status,
      totalBani: o.total_bani,
      lines: itemsByOrder.get(o.id) ?? [],
    };
  });

  return {
    sessionId: session.id,
    expiresAt: session.expires_at,
    orders: shaped,
    subtotalBani,
    taxBani,
    serviceChargeBani,
    totalBani,
    itemCount,
    orderCount: orders.length,
    unservedItemCount,
    preparingItemCount,
    readyItemCount,
  };
}

// Thin lookup-only helper used by the public requestCheck action — same
// auth model (anon-callable via admin client) and a single argument shape.
export async function loadSessionBillBySlug(
  slug: string,
  tableCode: string,
  locale?: string
): Promise<SessionBill | null> {
  const admin = createAdminClient();
  const { data: rest } = await admin
    .from("public_restaurants")
    .select("id")
    .eq("slug", slug)
    .maybeSingle();
  if (!rest?.id) return null;
  const { data: tbl } = await admin
    .from("tables")
    .select("id")
    .eq("restaurant_id", rest.id)
    .eq("code", tableCode)
    .maybeSingle();
  if (!tbl?.id) return null;
  return loadSessionBill(rest.id, tbl.id, locale);
}
