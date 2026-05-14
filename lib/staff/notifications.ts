// Server-only reads for the staff floor view.
//
// Two flat queries (notifications + tables), composed in JS, so we don't
// rely on the typegen's nested-select inference (which is flaky when an
// FK relationship has multiple referenced targets).

import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/database.types";

type NotificationType = Database["public"]["Enums"]["notification_type"];
type NotificationStatus = Database["public"]["Enums"]["notification_status"];
type Station = Database["public"]["Enums"]["station"];

export type OrderLineSelection = {
  groupName: string;
  choiceLabel: string;
};

export type StaffOrderLine = {
  id: string;
  name: string;
  quantity: number;
  station: Station;
  selections: OrderLineSelection[];
  lineTotalBani: number;
};

export type StaffNotification = {
  id: string;
  type: NotificationType;
  status: NotificationStatus;
  tableId: string;
  tableCode: string;
  tableLabel: string | null;
  tableSessionId: string | null;
  payload: Record<string, unknown>;
  claimedBy: string | null;
  claimedByEmail: string | null;
  claimedAt: string | null;
  resolvedAt: string | null;
  createdAt: string;
  // Populated for `order_placed` AND `order_ready` notifications — the
  // actual lines the waiter needs to deliver. Bar items must reach the
  // table before kitchen items, so the UI surfaces this split prominently.
  orderLines: StaffOrderLine[] | null;
};

export type StaffTable = {
  id: string;
  code: string;
  label: string | null;
  seats: number;
  isActive: boolean;
  pendingNotificationCount: number;
  // Active-session state so the tile can show running bill + settle/abandon
  // even when the diner never tapped "Cere nota" (verbal-bill flow).
  activeSessionId: string | null;
  currentBillBani: number;
  orderCount: number;
};

export async function listActiveNotifications(
  restaurantId: string
): Promise<StaffNotification[]> {
  const supabase = createClient();

  const { data: notifs, error: notifErr } = await supabase
    .from("notifications")
    .select(
      "id, type, status, table_id, table_session_id, payload, claimed_by, claimed_at, resolved_at, created_at"
    )
    .eq("restaurant_id", restaurantId)
    .in("status", ["pending", "claimed"])
    .order("created_at", { ascending: false })
    .limit(50);

  if (notifErr) throw notifErr;
  if (!notifs || notifs.length === 0) return [];

  const tableIds = Array.from(new Set(notifs.map((n) => n.table_id)));
  const { data: tables } = await supabase
    .from("tables")
    .select("id, code, label")
    .in("id", tableIds);
  const tableById = new Map((tables ?? []).map((t) => [t.id, t]));

  // Pull line items for every order_placed / order_ready notification in
  // one round-trip so the floor view can expand details without a
  // per-card fetch.
  const orderIds: string[] = [];
  for (const n of notifs) {
    if (n.type !== "order_placed" && n.type !== "order_ready") continue;
    const oid = (n.payload as Record<string, unknown> | null)?.order_id;
    if (typeof oid === "string" && oid) orderIds.push(oid);
  }
  const linesByOrder = new Map<string, StaffOrderLine[]>();
  if (orderIds.length > 0) {
    const { data: items } = await supabase
      .from("order_items")
      .select(
        "id, order_id, name_snapshot, quantity, station, options_snapshot, line_total_bani, created_at"
      )
      .in("order_id", orderIds)
      .order("created_at", { ascending: true });
    for (const row of items ?? []) {
      const list = linesByOrder.get(row.order_id) ?? [];
      list.push({
        id: row.id,
        name: row.name_snapshot,
        quantity: row.quantity,
        station: row.station,
        selections: parseSelections(row.options_snapshot),
        lineTotalBani: row.line_total_bani,
      });
      linesByOrder.set(row.order_id, list);
    }
  }

  // Resolve claimed_by emails for display. Auth.users is not directly
  // selectable from the authenticated client, so we fall back to a
  // best-effort lookup through restaurant_members joined upstream — but
  // we don't have that join in v1. For now we surface a short id slice.
  return notifs.map((n) => {
    const tbl = tableById.get(n.table_id);
    const payload = (n.payload ?? {}) as Record<string, unknown>;
    let orderLines: StaffOrderLine[] | null = null;
    if (n.type === "order_placed" || n.type === "order_ready") {
      const oid = typeof payload.order_id === "string" ? payload.order_id : null;
      orderLines = oid ? linesByOrder.get(oid) ?? [] : [];
    }
    return {
      id: n.id,
      type: n.type,
      status: n.status,
      tableId: n.table_id,
      tableCode: tbl?.code ?? "?",
      tableLabel: tbl?.label ?? null,
      tableSessionId: n.table_session_id,
      payload,
      claimedBy: n.claimed_by,
      claimedByEmail: n.claimed_by ? shortId(n.claimed_by) : null,
      claimedAt: n.claimed_at,
      resolvedAt: n.resolved_at,
      createdAt: n.created_at,
      orderLines,
    };
  });
}

function parseSelections(raw: unknown): OrderLineSelection[] {
  if (!Array.isArray(raw)) return [];
  const out: OrderLineSelection[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const e = entry as Record<string, unknown>;
    const groupName = typeof e.group_name === "string" ? e.group_name : "";
    const choiceLabel = typeof e.choice_label === "string" ? e.choice_label : "";
    if (!choiceLabel) continue;
    out.push({ groupName, choiceLabel });
  }
  return out;
}

function shortId(uuid: string): string {
  // Display "Andrei (a1b2)" style fallback when we can't resolve a full name.
  return uuid.slice(0, 4);
}

export async function listTablesWithPending(
  restaurantId: string
): Promise<StaffTable[]> {
  const supabase = createClient();

  const [tablesRes, notifsRes, sessionsRes] = await Promise.all([
    supabase
      .from("tables")
      .select("id, code, label, seats, is_active")
      .eq("restaurant_id", restaurantId)
      .order("code", { ascending: true }),
    supabase
      .from("notifications")
      .select("table_id")
      .eq("restaurant_id", restaurantId)
      .eq("status", "pending"),
    supabase
      .from("table_sessions")
      .select("id, table_id")
      .eq("restaurant_id", restaurantId)
      .eq("status", "active")
      .gt("expires_at", new Date().toISOString()),
  ]);

  if (tablesRes.error) throw tablesRes.error;
  if (notifsRes.error) throw notifsRes.error;
  if (sessionsRes.error) throw sessionsRes.error;

  const pendingByTable = new Map<string, number>();
  for (const row of notifsRes.data ?? []) {
    pendingByTable.set(
      row.table_id,
      (pendingByTable.get(row.table_id) ?? 0) + 1
    );
  }

  const sessionByTable = new Map<string, string>();
  const sessionIds: string[] = [];
  for (const s of sessionsRes.data ?? []) {
    sessionByTable.set(s.table_id, s.id);
    sessionIds.push(s.id);
  }

  // Aggregate bill per active session (one extra query — only when sessions exist).
  const billBySession = new Map<string, { total: number; count: number }>();
  if (sessionIds.length > 0) {
    const { data: orders } = await supabase
      .from("orders")
      .select("table_session_id, total_bani")
      .in("table_session_id", sessionIds)
      .in("status", ["pending_payment", "paid", "preparing", "ready", "served"]);
    for (const o of orders ?? []) {
      if (!o.table_session_id) continue;
      const cur = billBySession.get(o.table_session_id) ?? { total: 0, count: 0 };
      cur.total += o.total_bani ?? 0;
      cur.count += 1;
      billBySession.set(o.table_session_id, cur);
    }
  }

  return (tablesRes.data ?? []).map((t) => {
    const sessionId = sessionByTable.get(t.id) ?? null;
    const bill = sessionId ? billBySession.get(sessionId) : undefined;
    return {
      id: t.id,
      code: t.code,
      label: t.label ?? null,
      seats: t.seats,
      isActive: t.is_active,
      pendingNotificationCount: pendingByTable.get(t.id) ?? 0,
      activeSessionId: sessionId,
      currentBillBani: bill?.total ?? 0,
      orderCount: bill?.count ?? 0,
    };
  });
}
