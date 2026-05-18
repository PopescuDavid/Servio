"use server";

// Waiter-side "serve" actions for the floor view.
//
// Each station of an order can be served independently. When the bar is
// ready, the waiter walks the drinks to the table and taps the green
// bar pill; the pill disappears, the kitchen pill stays. When kitchen
// later closes, the waiter taps that pill too; once every station of
// the order has been served, the notification is auto-resolved and the
// card leaves the feed.
//
// Auth: owner / manager / waiter (floor staff). Kitchen / bar roles do
// not deliver; they only prep.
//
// Data effects per call:
//   * order_items at this station: status -> 'served', served_at = now.
//   * notification.payload: merge { ${station}_ready, ${station}_ready_at,
//     ${station}_served, ${station}_served_at }. The ready flags are
//     written defensively so a "serve a station that wasn't marked
//     ready" path (rare; admin override or stuck cook) still leaves the
//     payload coherent.
//   * If every in-order station is now served, the notification is
//     resolved (status, claimed_*, resolved_* set).

import { revalidatePath } from "next/cache";

import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { getActiveMembership } from "@/lib/auth/current";
import type { Database } from "@/lib/database.types";

type Station = Database["public"]["Enums"]["station"];
type MemberRole = Database["public"]["Enums"]["member_role"];

const FLOOR_ROLES = new Set<MemberRole>(["owner", "manager", "waiter"]);

export type MarkStationServedResult =
  | {
      ok: true;
      affected: number;
      // True iff this call closed the LAST outstanding station and the
      // notification was auto-resolved.
      orderFullyServed: boolean;
    }
  | { ok: false; error: string };

export async function markStationServed(
  formData: FormData
): Promise<MarkStationServedResult> {
  const active = await getActiveMembership();
  if (!active) return { ok: false, error: "Neautentificat." };
  if (!FLOOR_ROLES.has(active.role)) {
    return { ok: false, error: "Acces interzis." };
  }

  const orderId = String(formData.get("orderId") ?? "").trim();
  const stationRaw = String(formData.get("station") ?? "").trim();
  if (!orderId) return { ok: false, error: "Comandă lipsă." };
  if (stationRaw !== "kitchen" && stationRaw !== "bar") {
    return { ok: false, error: "Stație invalidă." };
  }
  const station: Station = stationRaw;

  const supabase = createClient();
  const userId = (await supabase.auth.getUser()).data.user?.id;
  if (!userId) return { ok: false, error: "Neautentificat." };

  const nowIso = new Date().toISOString();

  // 1) Order items: mark every still-active line at this station as
  //    served. We tolerate items that skipped the 'ready' state (the
  //    no-bartender flow can jump pending → served in one waiter tap).
  const { data: itemsUpdated, error: itemsErr } = await supabase
    .from("order_items")
    .update({ status: "served", served_at: nowIso })
    .eq("order_id", orderId)
    .eq("restaurant_id", active.restaurant_id)
    .eq("station", station)
    .in("status", ["pending", "preparing", "ready"])
    .select("id");
  if (itemsErr) return { ok: false, error: itemsErr.message };

  // 2) Race-safe atomic patch + resolve-if-last via Postgres-side jsonb
  //    merge (migration 0024). The old read-merge-write pattern lost a
  //    station flag when kitchen and bar served within the same RTT.
  //    The "all stations served?" decision is now computed inside the
  //    RPC from the post-merge payload so we don't re-introduce a
  //    read-then-write race for the resolve transition.
  const admin = createAdminClient();
  const { data: rows, error: mergeErr } = await admin.rpc(
    "merge_notification_served",
    {
      p_restaurant_id: active.restaurant_id,
      p_order_id: orderId,
      p_station: station,
      p_served_at: nowIso,
      p_user_id: userId,
    }
  );
  if (mergeErr) {
    // eslint-disable-next-line no-console
    console.error("[markStationServed] merge_notification_served failed", {
      orderId,
      station,
      error: mergeErr,
    });
    return { ok: false, error: mergeErr.message };
  }

  const result = rows?.[0];
  // null notification_id = the sibling tap resolved it first; report
  // fully-served so the JS path returns cleanly. The items update above
  // is still valuable for analytics.
  const orderFullyServed = result?.fully_served ?? true;

  revalidatePath("/dashboard/floor");
  return {
    ok: true,
    affected: itemsUpdated?.length ?? 0,
    orderFullyServed,
  };
}
