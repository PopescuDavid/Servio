"use server";

// Single kitchen / bar action: mark every active line of an order at the
// caller's station as `ready`, all at once. When that completes the
// last outstanding station for the order, we emit an `order_ready`
// notification + push so the waiter knows to pick up the food.
//
// One button per ticket, one tap. No per-line bookkeeping, no
// half-states to reason about under pressure.
//
// Auth model:
//   kitchen role → can only mark station='kitchen' lines.
//   bar role     → can only mark station='bar' lines.
//   owner/manager → either, explicit `station` argument.
//
// The UPDATE goes through the authenticated client (RLS handles the
// station × role check). The notification INSERT uses the admin client
// because kitchen/bar roles are not on the floor-staff insert
// allowlist for `notifications`.

import { revalidatePath } from "next/cache";

import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { getActiveMembership } from "@/lib/auth/current";
import { sendPushToRestaurant } from "@/lib/staff/push";
import type { Database } from "@/lib/database.types";

type Station = Database["public"]["Enums"]["station"];
type MemberRole = Database["public"]["Enums"]["member_role"];

const KDS_ROLES = new Set<MemberRole>([
  "owner",
  "manager",
  "kitchen",
  "bar",
  "waiter",
]);

// Owner/manager: any station.
// kitchen: kitchen only.
// bar: bar only.
// waiter: bar only — covers the "no bartender" workflow, where the
//   waiter grabs drinks themselves and closes the bar leg from the
//   floor view. Waiter is intentionally NOT allowed to close kitchen
//   tickets — that's the cook's job.
function canActOnStation(role: MemberRole, station: Station): boolean {
  if (role === "owner" || role === "manager") return true;
  if (role === "kitchen" && station === "kitchen") return true;
  if (role === "bar" && station === "bar") return true;
  if (role === "waiter" && station === "bar") return true;
  return false;
}

export type MarkOrderReadyResult =
  | {
      ok: true;
      // Number of lines that transitioned (0 = idempotent no-op).
      affected: number;
      // True iff this completed the LAST station for the order and we
      // raised a notification for the waiter.
      orderFullyReady: boolean;
    }
  | { ok: false; error: string };

export async function markOrderReadyAtStation(
  formData: FormData
): Promise<MarkOrderReadyResult> {
  const active = await getActiveMembership();
  if (!active) return { ok: false, error: "Neautentificat." };
  if (!KDS_ROLES.has(active.role)) {
    return { ok: false, error: "Acces interzis." };
  }

  const orderId = String(formData.get("orderId") ?? "").trim();
  const stationRaw = String(formData.get("station") ?? "").trim();
  if (!orderId) return { ok: false, error: "Comandă lipsă." };

  // Kitchen / bar roles infer station from their role (the UI doesn't
  // need to send it). Owner/manager must specify which station they're
  // closing — they see both on the unified board.
  let station: Station;
  if (active.role === "kitchen") station = "kitchen";
  else if (active.role === "bar") station = "bar";
  else {
    if (stationRaw !== "kitchen" && stationRaw !== "bar") {
      return { ok: false, error: "Stație invalidă." };
    }
    station = stationRaw;
  }
  if (!canActOnStation(active.role, station)) {
    return { ok: false, error: "Acces interzis." };
  }

  const supabase = createClient();
  const nowIso = new Date().toISOString();

  // Move every still-active line at this station to `ready`. The double
  // RLS predicate (restaurant_id + station) is enforced server-side; we
  // also include it explicitly so the index is used.
  const { data: updated, error: updErr } = await supabase
    .from("order_items")
    .update({ status: "ready", prepared_at: nowIso })
    .eq("order_id", orderId)
    .eq("restaurant_id", active.restaurant_id)
    .eq("station", station)
    .in("status", ["pending", "preparing"])
    .select("id");
  if (updErr) return { ok: false, error: updErr.message };

  const affected = updated?.length ?? 0;
  if (affected === 0) {
    // Either someone beat us to it or the order has no lines at this
    // station. Either way, don't fire a duplicate notification.
    revalidatePath("/dashboard/kitchen");
    return { ok: true, affected: 0, orderFullyReady: false };
  }

  // Did we just complete the last outstanding station for this order?
  const { data: remaining, error: remErr } = await supabase
    .from("order_items")
    .select("id")
    .eq("order_id", orderId)
    .eq("restaurant_id", active.restaurant_id)
    .in("status", ["pending", "preparing"])
    .limit(1);
  if (remErr) return { ok: false, error: remErr.message };

  const orderFullyReady = (remaining?.length ?? 0) === 0;

  // We notify the floor view on EVERY station GATA press, not only when
  // the order is fully complete. The waiter wants to know "bar e gata —
  // ridici băuturile" the moment that's true, even if the kitchen is
  // still cooking. We patch the existing order_placed notification's
  // payload with a per-station ready flag; the waiter's card transitions
  // visually in place, never spawning a second row.
  const admin = createAdminClient();

  const { data: order } = await admin
    .from("orders")
    .select("table_session_id, total_bani")
    .eq("id", orderId)
    .maybeSingle();
  if (!order?.table_session_id) {
    // Order vanished or has no session. Defensive: don't crash the
    // station action; the update already succeeded.
    revalidatePath("/dashboard/kitchen");
    revalidatePath("/dashboard/bar");
    return { ok: true, affected, orderFullyReady };
  }

  const { data: tblSession } = await admin
    .from("table_sessions")
    .select("table_id")
    .eq("id", order.table_session_id)
    .maybeSingle();
  if (!tblSession?.table_id) {
    revalidatePath("/dashboard/kitchen");
    revalidatePath("/dashboard/bar");
    return { ok: true, affected, orderFullyReady };
  }

  const { data: tbl } = await admin
    .from("tables")
    .select("code, label")
    .eq("id", tblSession.table_id)
    .maybeSingle();

  const { data: lines } = await admin
    .from("order_items")
    .select("quantity")
    .eq("order_id", orderId);
  const itemCount = (lines ?? []).reduce(
    (acc, l) => acc + (l.quantity ?? 0),
    0
  );

  // Try to UPDATE the active `order_placed` notification for this order
  // first, instead of inserting a fresh card. The waiter has likely
  // already tapped "Preiau" on it — piling a second row on their feed
  // for the same physical order is exactly the bug this guards against.
  //
  // Only if no live order_placed notification exists (e.g., the waiter
  // resolved it prematurely) AND the order is fully done do we fall
  // back to inserting an order_ready row so the signal is not lost.
  const stationFlagCol = station === "bar" ? "bar_ready" : "kitchen_ready";
  const stationFlagAtCol =
    station === "bar" ? "bar_ready_at" : "kitchen_ready_at";
  const readyAtIso = new Date().toISOString();

  const { data: existingNotif } = await admin
    .from("notifications")
    .select("id, payload")
    .eq("restaurant_id", active.restaurant_id)
    .eq("type", "order_placed")
    .in("status", ["pending", "claimed"])
    .filter("payload->>order_id", "eq", orderId)
    .maybeSingle();

  if (existingNotif?.id) {
    const prev = (existingNotif.payload as Record<string, unknown>) ?? {};
    const merged: Record<string, unknown> = {
      ...prev,
      [stationFlagCol]: true,
      [stationFlagAtCol]: readyAtIso,
      total_bani: order.total_bani,
      item_count: itemCount,
    };
    // Keep the legacy `ready` flag in sync — old clients that don't yet
    // understand the per-station flags treat it as the all-done signal.
    if (orderFullyReady) {
      merged.ready = true;
      merged.ready_at = readyAtIso;
    }
    // The typegen sees `payload` as the recursive Database `Json` union;
    // a plain Record<string, unknown> isn't assignable. Cast at the
    // call site — the merged shape is well-formed JSON by construction.
    const { error: patchErr } = await admin
      .from("notifications")
      .update({ payload: merged as never })
      .eq("id", existingNotif.id);
    if (patchErr) {
      // eslint-disable-next-line no-console
      console.error("[markOrderReadyAtStation] notification patch failed", {
        notificationId: existingNotif.id,
        orderId,
        station,
        error: patchErr,
      });
    }
  } else if (orderFullyReady) {
    // Fallback only when fully ready — a half-ready order with no
    // order_placed notification is too edge-case to invent a fresh
    // card for; the push notification below still fires.
    const payload: Record<string, unknown> = {
      order_id: orderId,
      total_bani: order.total_bani,
      item_count: itemCount,
      ready: true,
      ready_at: readyAtIso,
      kitchen_ready: true,
      bar_ready: true,
      [stationFlagAtCol]: readyAtIso,
    };
    const { error: notifErr } = await admin.from("notifications").insert({
      restaurant_id: active.restaurant_id,
      table_id: tblSession.table_id,
      table_session_id: order.table_session_id,
      type: "order_ready",
      status: "pending",
      payload: payload as never,
    });
    if (notifErr) {
      // eslint-disable-next-line no-console
      console.error(
        "[markOrderReadyAtStation] order_ready fallback insert failed",
        { orderId, restaurantId: active.restaurant_id, error: notifErr }
      );
    }
  }

  // Per-station push so the waiter's phone pings with useful context.
  const tableLabel = tbl?.label || `Masa ${tbl?.code ?? "?"}`;
  const stationLabel = station === "bar" ? "bar" : "bucătărie";
  const pushTitle = orderFullyReady
    ? `${tableLabel} · comandă gata`
    : `${tableLabel} · ${stationLabel} gata`;
  const pushBody = orderFullyReady
    ? `${itemCount} ${itemCount === 1 ? "articol" : "articole"} · de servit acum`
    : station === "bar"
      ? "Ridici băuturile; bucătăria încă pregătește restul"
      : "Ridici mâncarea; barul încă pregătește restul";
  void sendPushToRestaurant(active.restaurant_id, {
    title: pushTitle,
    body: pushBody,
    url: "/dashboard/floor",
    tag: orderFullyReady
      ? `order-ready:${orderId}`
      : `order-${station}-ready:${orderId}`,
    data: {
      tableId: tblSession.table_id,
      orderId,
      type: orderFullyReady ? "order_ready" : `order_${station}_ready`,
    },
  });

  revalidatePath("/dashboard/kitchen");
  revalidatePath("/dashboard/bar");
  revalidatePath("/dashboard/floor");
  return { ok: true, affected, orderFullyReady };
}
