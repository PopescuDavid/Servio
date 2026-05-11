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
import { sendPushToRestaurant } from "@/lib/staff/push";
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

// ---------- DINER ----------------------------------------------------------

export async function requestCheck(formData: FormData) {
  const slug = String(formData.get("slug") ?? "").trim();
  const tableCode = String(formData.get("tableCode") ?? "").trim();
  if (!slug || !tableCode) {
    return { ok: false as const, error: "Date lipsă." };
  }

  // Optional diner-provided context shown in the staff notification.
  const totalRaw = formData.get("total_bani");
  const total =
    typeof totalRaw === "string" && totalRaw !== ""
      ? Math.max(0, Math.min(100_000_00, Math.round(Number(totalRaw))))
      : null;
  const paymentMethod = String(formData.get("payment_method") ?? "")
    .trim()
    .slice(0, 16);
  const noteRaw = String(formData.get("note") ?? "")
    .trim()
    .slice(0, 200);

  const admin = createAdminClient();

  // Resolve the restaurant by slug — via the published view so an
  // unpublished restaurant can't be probed for valid table codes.
  const { data: rest, error: restErr } = await admin
    .from("public_restaurants")
    .select("id, name")
    .eq("slug", slug)
    .maybeSingle();
  if (restErr || !rest || !rest.id) {
    return { ok: false as const, error: "Restaurant inexistent." };
  }

  // Resolve the table by (restaurant_id, code). citext on `code` makes
  // matching case-insensitive.
  const { data: tbl, error: tblErr } = await admin
    .from("tables")
    .select("id, code, label, is_active")
    .eq("restaurant_id", rest.id)
    .eq("code", tableCode)
    .maybeSingle();
  if (tblErr || !tbl || !tbl.is_active) {
    return { ok: false as const, error: "Masa nu există." };
  }

  // Try to attach the active session if one exists. Optional — the notif
  // works without a session row.
  const { data: session } = await admin
    .from("table_sessions")
    .select("id")
    .eq("table_id", tbl.id)
    .eq("status", "active")
    .maybeSingle();

  // Throttle: if a pending check_requested exists for this table, no-op.
  // The unique partial index would reject the insert anyway; surfacing a
  // friendlier "already-requested" is nicer than a 500.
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

  const payload: Record<string, string | number> = {};
  if (total != null) payload.total_bani = total;
  if (paymentMethod) payload.payment_method = paymentMethod;
  if (noteRaw) payload.note = noteRaw;

  const { error: insErr } = await admin.from("notifications").insert({
    restaurant_id: rest.id,
    table_id: tbl.id,
    table_session_id: session?.id ?? null,
    type: "check_requested",
    status: "pending",
    // Cast through JSON.parse(JSON.stringify(...)) would also work; this
    // is cheaper and the runtime shape is already JSON-safe.
    payload: payload as Record<string, string | number> & {
      [key: string]: string | number;
    },
  });
  if (insErr) {
    // Unique-constraint race with another request — treat as success.
    if (insErr.code === "23505") {
      return {
        ok: true as const,
        duplicate: true,
        message: "Chelnerul a fost deja anunțat.",
      };
    }
    return { ok: false as const, error: "Eroare. Încearcă din nou." };
  }

  // Fire push to all subscribed staff. Best-effort — never block the diner.
  const tableLabel = tbl.label || `Masa ${tbl.code}`;
  const subtitle =
    total != null
      ? `${(total / 100).toLocaleString("ro-RO", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })} lei` +
        (paymentMethod ? ` · ${paymentMethod === "card" ? "card" : "cash"}` : "")
      : "Diner solicită nota";

  // Don't await — push is best-effort.
  void sendPushToRestaurant(rest.id, {
    title: `${tableLabel} cere nota`,
    body: subtitle + (noteRaw ? ` · „${noteRaw}"` : ""),
    url: "/dashboard/floor",
    tag: `check-requested:${tbl.id}`,
    data: { tableId: tbl.id, type: "check_requested" },
  });

  return {
    ok: true as const,
    message: "Chelnerul a fost anunțat. Vine imediat.",
  };
}

// ---------- STAFF ----------------------------------------------------------

export async function claimNotification(formData: FormData) {
  const active = await requireFloorStaff();
  const supabase = createClient();

  const id = String(formData.get("id") ?? "");
  if (!id) throw new Error("ID lipsă");

  const userId = (await supabase.auth.getUser()).data.user?.id;
  if (!userId) throw new Error("Neautentificat");

  // First-claim wins: update only if still pending. If two waiters race,
  // the second one's update affects zero rows and we surface that.
  const { data, error } = await supabase
    .from("notifications")
    .update({
      status: "claimed",
      claimed_by: userId,
      claimed_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("restaurant_id", active.restaurant_id)
    .eq("status", "pending")
    .select("id")
    .maybeSingle();

  if (error) throw error;
  revalidatePath("/dashboard/floor");

  return data
    ? { ok: true as const }
    : { ok: false as const, error: "Notificarea a fost deja preluată." };
}

export async function resolveNotification(formData: FormData) {
  const active = await requireFloorStaff();
  const supabase = createClient();

  const id = String(formData.get("id") ?? "");
  if (!id) throw new Error("ID lipsă");

  const userId = (await supabase.auth.getUser()).data.user?.id;
  if (!userId) throw new Error("Neautentificat");

  const now = new Date().toISOString();

  // If not yet claimed, do claim + resolve in one go.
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
  revalidatePath("/dashboard/floor");

  return { ok: true as const };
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
