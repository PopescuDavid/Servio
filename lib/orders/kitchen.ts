// Server-only reads for the kitchen / bar display.
//
// Returns "tickets" — one ticket per orders row that has at least one
// active line item (status in 'pending' | 'preparing') at the requested
// station. Each ticket carries enough detail for the prep station to act
// on it without another round-trip: table code/label, age, every line's
// name + quantity + selected options + per-line status.
//
// We do the join in JS over three flat queries (order_items → orders →
// table_sessions → tables) because the typegen's nested-select
// inference is brittle when a foreign key references both a base table
// and a view (the `restaurants` / `public_restaurants` case across the
// schema). Three round-trips bounded by the same restaurant_id stay
// cheap and unambiguous.
//
// RLS already scopes everything to restaurant members; we still pass an
// explicit `restaurant_id = ?` predicate so the index path is used.

import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/database.types";

type Station = Database["public"]["Enums"]["station"];
type OrderItemStatus = Database["public"]["Enums"]["order_item_status"];

export type KitchenTicketLine = {
  id: string;
  name: string;
  quantity: number;
  station: Station;
  status: OrderItemStatus;
  selections: Array<{ groupName: string; choiceLabel: string }>;
};

export type KitchenTicket = {
  orderId: string;
  createdAt: string;
  tableId: string;
  tableCode: string;
  tableLabel: string | null;
  totalBani: number;
  notes: string;
  // Lines belonging to the station we're rendering for. For "all" view
  // (owner/manager), this is every active line for the order.
  lines: KitchenTicketLine[];
};

// Items beyond `ready` are off the active board — they're served / paid
// / cancelled and don't belong on a prep station any more.
const ACTIVE_ITEM_STATUSES: OrderItemStatus[] = ["pending", "preparing"];

export async function listKitchenTickets(
  restaurantId: string,
  // null = both kitchen and bar (used by owner/manager view).
  station: Station | null
): Promise<KitchenTicket[]> {
  const supabase = createClient();

  let itemsQuery = supabase
    .from("order_items")
    .select(
      "id, order_id, name_snapshot, quantity, options_snapshot, station, status, created_at"
    )
    .eq("restaurant_id", restaurantId)
    .in("status", ACTIVE_ITEM_STATUSES)
    .order("created_at", { ascending: true });

  if (station) itemsQuery = itemsQuery.eq("station", station);

  const { data: items, error: itemsErr } = await itemsQuery;
  if (itemsErr) throw itemsErr;
  if (!items || items.length === 0) return [];

  const orderIds = Array.from(new Set(items.map((i) => i.order_id)));
  const { data: orders, error: ordersErr } = await supabase
    .from("orders")
    .select("id, status, table_session_id, total_bani, notes, created_at")
    .in("id", orderIds);
  if (ordersErr) throw ordersErr;
  if (!orders || orders.length === 0) return [];

  // Drop lines belonging to orders that have been globally cancelled /
  // refunded — the line status would normally also be 'cancelled' in that
  // case, but defending against status drift is cheap.
  const allowedOrderStatuses = new Set([
    "pending_payment",
    "paid",
    "preparing",
    "ready",
    "served",
  ]);
  const orderById = new Map(
    orders
      .filter((o) => allowedOrderStatuses.has(o.status))
      .map((o) => [o.id, o] as const)
  );

  const sessionIds = Array.from(
    new Set(
      Array.from(orderById.values())
        .map((o) => o.table_session_id)
        .filter((v): v is string => !!v)
    )
  );
  const { data: sessions } = sessionIds.length
    ? await supabase
        .from("table_sessions")
        .select("id, table_id")
        .in("id", sessionIds)
    : { data: [] as Array<{ id: string; table_id: string }> };
  const sessionById = new Map(
    (sessions ?? []).map((s) => [s.id, s] as const)
  );

  const tableIds = Array.from(
    new Set((sessions ?? []).map((s) => s.table_id))
  );
  const { data: tables } = tableIds.length
    ? await supabase
        .from("tables")
        .select("id, code, label")
        .in("id", tableIds)
    : { data: [] as Array<{ id: string; code: string; label: string | null }> };
  const tableById = new Map((tables ?? []).map((t) => [t.id, t] as const));

  // Bucket lines back to their order, in arrival order.
  const linesByOrder = new Map<string, KitchenTicketLine[]>();
  for (const it of items) {
    if (!orderById.has(it.order_id)) continue;
    const selections = Array.isArray(it.options_snapshot)
      ? (it.options_snapshot as Array<{
          group_name?: string;
          choice_label?: string;
        }>).map((s) => ({
          groupName: s.group_name ?? "",
          choiceLabel: s.choice_label ?? "",
        }))
      : [];
    const list = linesByOrder.get(it.order_id) ?? [];
    list.push({
      id: it.id,
      name: it.name_snapshot,
      quantity: it.quantity,
      station: it.station,
      status: it.status,
      selections,
    });
    linesByOrder.set(it.order_id, list);
  }

  const tickets: KitchenTicket[] = [];
  for (const [orderId, lines] of linesByOrder) {
    const order = orderById.get(orderId);
    if (!order) continue;
    const session = order.table_session_id
      ? sessionById.get(order.table_session_id)
      : null;
    const table = session ? tableById.get(session.table_id) : null;
    tickets.push({
      orderId,
      createdAt: order.created_at,
      tableId: table?.id ?? "",
      tableCode: table?.code ?? "?",
      tableLabel: table?.label ?? null,
      totalBani: order.total_bani,
      notes: order.notes ?? "",
      lines,
    });
  }

  // Oldest first: the line that has waited longest goes to the top of the
  // board so it doesn't get lost behind newer activity.
  tickets.sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
  return tickets;
}
