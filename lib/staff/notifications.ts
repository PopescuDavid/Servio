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
};

export type StaffTable = {
  id: string;
  code: string;
  label: string | null;
  seats: number;
  isActive: boolean;
  pendingNotificationCount: number;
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

  // Resolve claimed_by emails for display. Auth.users is not directly
  // selectable from the authenticated client, so we fall back to a
  // best-effort lookup through restaurant_members joined upstream — but
  // we don't have that join in v1. For now we surface a short id slice.
  return notifs.map((n) => {
    const tbl = tableById.get(n.table_id);
    return {
      id: n.id,
      type: n.type,
      status: n.status,
      tableId: n.table_id,
      tableCode: tbl?.code ?? "?",
      tableLabel: tbl?.label ?? null,
      tableSessionId: n.table_session_id,
      payload: (n.payload ?? {}) as Record<string, unknown>,
      claimedBy: n.claimed_by,
      claimedByEmail: n.claimed_by ? shortId(n.claimed_by) : null,
      claimedAt: n.claimed_at,
      resolvedAt: n.resolved_at,
      createdAt: n.created_at,
    };
  });
}

function shortId(uuid: string): string {
  // Display "Andrei (a1b2)" style fallback when we can't resolve a full name.
  return uuid.slice(0, 4);
}

export async function listTablesWithPending(
  restaurantId: string
): Promise<StaffTable[]> {
  const supabase = createClient();

  const [tablesRes, notifsRes] = await Promise.all([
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
  ]);

  if (tablesRes.error) throw tablesRes.error;
  if (notifsRes.error) throw notifsRes.error;

  const pendingByTable = new Map<string, number>();
  for (const row of notifsRes.data ?? []) {
    pendingByTable.set(
      row.table_id,
      (pendingByTable.get(row.table_id) ?? 0) + 1
    );
  }

  return (tablesRes.data ?? []).map((t) => ({
    id: t.id,
    code: t.code,
    label: t.label ?? null,
    seats: t.seats,
    isActive: t.is_active,
    pendingNotificationCount: pendingByTable.get(t.id) ?? 0,
  }));
}
