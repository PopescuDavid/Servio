// Server-only reads for the staff floor view.
//
// Two flat queries (notifications + tables), composed in JS, so we don't
// rely on the typegen's nested-select inference (which is flaky when an
// FK relationship has multiple referenced targets).

import "server-only";

import { createClient } from "@/lib/supabase/server";
import {
  loadOptionEnOverlay,
  parseSnapshotSelections,
} from "@/lib/staff/option-en-overlay";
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
  // Canonical (Romanian) name snapshot. Server-rendered values that
  // pre-date the EN toggle still need a string here; clients that
  // honour the locale should read `nameEn` first and fall back.
  name: string;
  // Optional English translation pulled live from `items.name_en`
  // when the chelner has the EN toggle on. Null when the item has
  // no translation yet OR the chelner is viewing in RO (cheaper
  // than always loading and then filtering client-side).
  nameEn: string | null;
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
  restaurantId: string,
  currentUserId: string,
  // When 'en-*' the helper looks up English item names and stitches
  // them onto each `StaffOrderLine.nameEn`. The RO `name` snapshot is
  // always populated so renderers that haven't been EN-aware-ified yet
  // keep working.
  locale?: string
): Promise<StaffNotification[]> {
  const supabase = createClient();
  const useEn =
    typeof locale === "string" && locale.toLowerCase().startsWith("en");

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

  // Session-ownership visibility filter. Once a chelner claims a session
  // (via claimNotification), every notification on that session belongs
  // to them and stays invisible to everyone else — even owners and
  // managers. The actual claim is enforced at three layers:
  //   1. notifications.claimed_by  (set by claimNotification + auto-claim
  //      trigger from migration 0026)
  //   2. table_sessions.claimed_by (set by claimNotification once per
  //      session — the "owns the whole table" stamp)
  //   3. server-side gates on settle / abandon / serve actions
  //
  // We filter by session-level claim here because the trigger guarantees
  // it's always in sync with the notification-level claim, and the
  // session anchor is what the user reasons about ("masa T1 e a mea").
  // Pending notifications (status='pending') still go to everyone with
  // visibility — the auto-claim only applies AFTER the session is owned.
  const sessionIds = Array.from(
    new Set(
      notifs
        .map((n) => n.table_session_id)
        .filter((id): id is string => !!id)
    )
  );
  const claimedByBySession = new Map<string, string | null>();
  if (sessionIds.length > 0) {
    const { data: sessRows } = await supabase
      .from("table_sessions")
      .select("id, claimed_by")
      .in("id", sessionIds);
    for (const s of sessRows ?? []) {
      claimedByBySession.set(s.id, s.claimed_by ?? null);
    }
  }
  const filtered = notifs.filter((n) => {
    if (!n.table_session_id) return true; // legacy / orphan — keep visible
    const sessClaimer = claimedByBySession.get(n.table_session_id) ?? null;
    if (sessClaimer === null) return true; // unclaimed session — open to all
    return sessClaimer === currentUserId;
  });

  if (filtered.length === 0) return [];

  const tableIds = Array.from(new Set(filtered.map((n) => n.table_id)));
  const { data: tables } = await supabase
    .from("tables")
    .select("id, code, label")
    .in("id", tableIds);
  const tableById = new Map((tables ?? []).map((t) => [t.id, t]));

  // Pull line items for every order_placed / order_ready notification in
  // one round-trip so the floor view can expand details without a
  // per-card fetch.
  const orderIds: string[] = [];
  for (const n of filtered) {
    if (n.type !== "order_placed" && n.type !== "order_ready") continue;
    const oid = (n.payload as Record<string, unknown> | null)?.order_id;
    if (typeof oid === "string" && oid) orderIds.push(oid);
  }
  const linesByOrder = new Map<string, StaffOrderLine[]>();
  if (orderIds.length > 0) {
    const { data: items } = await supabase
      .from("order_items")
      .select(
        "id, order_id, item_id, name_snapshot, quantity, station, options_snapshot, line_total_bani, created_at"
      )
      .in("order_id", orderIds)
      .order("created_at", { ascending: true });

    // EN overlay for item names — one extra select against `items`
    // for the distinct item ids touched by this set of orders. Items
    // that were deleted (item_id null) or have no translation fall
    // through cleanly to the RO snapshot.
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
        const { data: enRows } = await supabase
          .from("items")
          .select("id, name_en")
          .in("id", itemIds);
        for (const row of enRows ?? []) {
          const trimmed = row.name_en?.trim();
          if (trimmed) nameEnByItem.set(row.id, trimmed);
        }
      }
      // Option group / choice EN labels for the same batch.
      const gids: string[] = [];
      const cids: string[] = [];
      for (const row of items) {
        for (const sel of parseSnapshotSelections(row.options_snapshot)) {
          if (sel.group_id) gids.push(sel.group_id);
          if (sel.choice_id) cids.push(sel.choice_id);
        }
      }
      optionOverlay = await loadOptionEnOverlay(gids, cids);
    }

    for (const row of items ?? []) {
      const list = linesByOrder.get(row.order_id) ?? [];
      const enName = row.item_id ? nameEnByItem.get(row.item_id) ?? null : null;
      const selections = useEn
        ? parseSnapshotSelections(row.options_snapshot).map((s) => {
            const enGroup = s.group_id
              ? optionOverlay.groupNameById.get(s.group_id)
              : undefined;
            const enChoice = s.choice_id
              ? optionOverlay.choiceLabelById.get(s.choice_id)
              : undefined;
            return {
              groupName: enGroup || s.group_name || "",
              choiceLabel: enChoice || s.choice_label || "",
            };
          })
        : parseSelections(row.options_snapshot);
      list.push({
        id: row.id,
        name: row.name_snapshot,
        nameEn: useEn ? enName : null,
        quantity: row.quantity,
        station: row.station,
        selections,
        lineTotalBani: row.line_total_bani,
      });
      linesByOrder.set(row.order_id, list);
    }
  }

  // Resolve claimed_by emails for display. Auth.users is not directly
  // selectable from the authenticated client, so we fall back to a
  // best-effort lookup through restaurant_members joined upstream — but
  // we don't have that join in v1. For now we surface a short id slice.
  return filtered.map((n) => {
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
  restaurantId: string,
  currentUserId: string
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
      .select("id, table_id, claimed_by")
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

  // Session-ownership filter for tiles:
  //   * No active session     → tile visible to everyone (the table is
  //                             open for a fresh diner to scan into).
  //   * Active, unclaimed     → tile visible to everyone (anyone can
  //                             still tap "Preiau" on the first alert
  //                             from this diner and own the session).
  //   * Active, mine          → tile visible to me (the bill builds up
  //                             on my floor view as the diner orders).
  //   * Active, someone else  → tile HIDDEN from me entirely. The other
  //                             chelner is responsible; once they
  //                             settle / abandon, the next session
  //                             (different row) will reset visibility.
  //
  // We deliberately drop the table row from the list rather than render
  // a greyed-out tile — the user explicitly asked for a clean floor
  // ("ascundem acea masă"), and a half-visible tile would only invite
  // accidental taps that hit a server gate.
  type SessionRow = { id: string; table_id: string; claimed_by: string | null };
  const sessionByTable = new Map<string, SessionRow>();
  const sessionIds: string[] = [];
  for (const s of (sessionsRes.data as SessionRow[] | null) ?? []) {
    sessionByTable.set(s.table_id, s);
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

  const tiles: StaffTable[] = [];
  for (const t of tablesRes.data ?? []) {
    const sess = sessionByTable.get(t.id);
    // Hide tables whose active session is owned by someone else.
    if (sess && sess.claimed_by && sess.claimed_by !== currentUserId) {
      continue;
    }
    const bill = sess ? billBySession.get(sess.id) : undefined;
    tiles.push({
      id: t.id,
      code: t.code,
      label: t.label ?? null,
      seats: t.seats,
      isActive: t.is_active,
      pendingNotificationCount: pendingByTable.get(t.id) ?? 0,
      activeSessionId: sess?.id ?? null,
      currentBillBani: bill?.total ?? 0,
      orderCount: bill?.count ?? 0,
    });
  }
  return tiles;
}
