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

  // 2) Patch the active notification's payload + resolve if last.
  const admin = createAdminClient();
  const { data: existingNotif } = await admin
    .from("notifications")
    .select("id, payload, claimed_by, claimed_at")
    .eq("restaurant_id", active.restaurant_id)
    .in("type", ["order_placed", "order_ready"])
    .in("status", ["pending", "claimed"])
    .filter("payload->>order_id", "eq", orderId)
    .maybeSingle();

  if (!existingNotif?.id) {
    // Notification already gone (e.g., a sibling tap resolved it).
    // The items update above is still valuable for analytics.
    revalidatePath("/dashboard/floor");
    return {
      ok: true,
      affected: itemsUpdated?.length ?? 0,
      orderFullyServed: true,
    };
  }

  const prev = (existingNotif.payload as Record<string, unknown>) ?? {};

  // Compute what "fully served" means for THIS order. We trust the
  // station counts seeded by place.ts. If they're missing (very old
  // payloads), fall back to "all stations the payload reports as
  // existing" — never block resolution on missing metadata.
  const kitchenCount =
    typeof prev.kitchen_count === "number" ? prev.kitchen_count : NaN;
  const barCount = typeof prev.bar_count === "number" ? prev.bar_count : NaN;
  const kitchenInOrder = Number.isFinite(kitchenCount)
    ? kitchenCount > 0
    : prev.kitchen_ready === true || prev.kitchen_served === true;
  const barInOrder = Number.isFinite(barCount)
    ? barCount > 0
    : prev.bar_ready === true || prev.bar_served === true;

  const kitchenServed =
    station === "kitchen" || prev.kitchen_served === true;
  const barServed = station === "bar" || prev.bar_served === true;

  const allServed =
    (!kitchenInOrder || kitchenServed) && (!barInOrder || barServed);

  const merged: Record<string, unknown> = {
    ...prev,
    [`${station}_ready`]: true,
    [`${station}_ready_at`]: prev[`${station}_ready_at`] ?? nowIso,
    [`${station}_served`]: true,
    [`${station}_served_at`]: nowIso,
  };

  const patch: Record<string, unknown> = { payload: merged };
  if (allServed) {
    patch.status = "resolved";
    patch.resolved_at = nowIso;
    patch.resolved_by = userId;
    // The CHECK constraint requires claimed_* to be set on any
    // non-pending row. Fill them in if the waiter served straight from
    // an unclaimed notification (skipped the Preiau step).
    if (!existingNotif.claimed_by) {
      patch.claimed_by = userId;
      patch.claimed_at = nowIso;
    }
  }

  const { error: patchErr } = await admin
    .from("notifications")
    .update(patch as never)
    .eq("id", existingNotif.id);
  if (patchErr) {
    // eslint-disable-next-line no-console
    console.error("[markStationServed] notification patch failed", {
      notificationId: existingNotif.id,
      orderId,
      station,
      error: patchErr,
    });
    return { ok: false, error: patchErr.message };
  }

  revalidatePath("/dashboard/floor");
  return {
    ok: true,
    affected: itemsUpdated?.length ?? 0,
    orderFullyServed: allServed,
  };
}
