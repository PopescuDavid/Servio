// Server-only Web Push fan-out helpers.
//
// Three exports:
//   * `sendPushToRestaurant(restaurantId, payload)` — broadcast to every
//     subscription registered for the restaurant. Use when the event
//     genuinely concerns every floor user (a brand-new diner scan, an
//     unclaimed alert, etc).
//   * `sendPushToUser(userId, payload)` — target a single user across
//     all their devices. Use when the event has a definitive owner.
//   * `sendPushForSession(restaurantId, sessionId, payload)` — the
//     decision-helper: looks up `table_sessions.claimed_by` and routes
//     to the claimer if owned, falls back to fan-out if not. This is
//     what every order / cere-nota / station-ready push call should
//     use now that we have per-session ownership (migration 0026).
//
// All three rely on `web-push` for VAPID signing and prune endpoints
// the provider tells us are gone (410/404). Sends are fire-and-forget
// from the caller's perspective: a failed push must never block the
// in-app notification.

import "server-only";

import webpush from "web-push";

import { createAdminClient } from "@/lib/supabase/admin";

export type PushPayload = {
  title: string;
  body: string;
  // URL to deep-link to on click. Should be absolute path (`/dashboard/...`).
  url?: string;
  // Tag groups notifications — re-sending with the same tag replaces the
  // previous OS notification instead of stacking.
  tag?: string;
  // Free-form extras for the service worker to use.
  data?: Record<string, unknown>;
};

type Sub = { id: string; endpoint: string; p256dh: string; auth: string };

let configured = false;
function configure(): boolean {
  if (configured) return true;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT;
  if (!pub || !priv || !subject) {
    // Missing keys is a configuration issue, not a code path — log once
    // and silently no-op so the rest of the request succeeds.
    if (process.env.NODE_ENV !== "production") {
      // eslint-disable-next-line no-console
      console.warn(
        "[push] VAPID keys not set — push notifications disabled. " +
          "Run `npx web-push generate-vapid-keys` and populate .env.local."
      );
    }
    return false;
  }
  webpush.setVapidDetails(subject, pub, priv);
  configured = true;
  return true;
}

// Sends to a pre-resolved list of subscriptions and prunes dead ones.
// Centralised so the three public entry points share the send + cleanup
// path verbatim — only the subscription-fetch step differs.
async function sendToSubs(
  subs: Sub[],
  payload: PushPayload
): Promise<{ sent: number; pruned: number }> {
  if (subs.length === 0) return { sent: 0, pruned: 0 };
  const admin = createAdminClient();
  const body = JSON.stringify(payload);
  let sent = 0;
  const gone: string[] = [];

  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: s.endpoint,
            keys: { p256dh: s.p256dh, auth: s.auth },
          },
          body,
          { TTL: 60 }
        );
        sent++;
      } catch (err: unknown) {
        const status =
          typeof err === "object" && err !== null && "statusCode" in err
            ? Number((err as { statusCode?: number }).statusCode)
            : 0;
        // 404 / 410 = the subscription is dead on the provider side
        // (user uninstalled PWA, cleared data, revoked permission, etc).
        // Anything else is a transient failure we shouldn't act on.
        if (status === 404 || status === 410) {
          gone.push(s.id);
        } else if (process.env.NODE_ENV !== "production") {
          // eslint-disable-next-line no-console
          console.warn("[push] send failed", status, err);
        }
      }
    })
  );

  if (gone.length > 0) {
    await admin.from("push_subscriptions").delete().in("id", gone);
  }

  return { sent, pruned: gone.length };
}

export async function sendPushToRestaurant(
  restaurantId: string,
  payload: PushPayload
): Promise<{ sent: number; pruned: number }> {
  if (!configure()) return { sent: 0, pruned: 0 };

  const admin = createAdminClient();
  const { data: subs, error } = await admin
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .eq("restaurant_id", restaurantId);
  if (error) {
    // eslint-disable-next-line no-console
    console.error("[push] failed to load subscriptions", error);
    return { sent: 0, pruned: 0 };
  }
  return sendToSubs(subs ?? [], payload);
}

export async function sendPushToUser(
  userId: string,
  payload: PushPayload
): Promise<{ sent: number; pruned: number }> {
  if (!configure()) return { sent: 0, pruned: 0 };

  const admin = createAdminClient();
  const { data: subs, error } = await admin
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .eq("user_id", userId);
  if (error) {
    // eslint-disable-next-line no-console
    console.error("[push] failed to load user subscriptions", error);
    return { sent: 0, pruned: 0 };
  }
  return sendToSubs(subs ?? [], payload);
}

// Decision-helper: route push by session ownership.
//
//   * No sessionId → fan out to the whole restaurant. Used by legacy
//     paths and when the event isn't bound to a specific session.
//   * Session has a claimer → push ONLY to them. Subsequent orders,
//     "cere nota", station-ready alerts on a claimed session must not
//     ping every other chelner — they can't act on it and the floor
//     reported the noise as a bug.
//   * Session exists but unclaimed → fan out so the first chelner to
//     see the alert can Preiau. This is the only path that broadcasts
//     once the session ownership feature shipped (migration 0026).
//
// Safety: if the session row vanished (rare race vs sweeper), treat
// it as unclaimed and fan out — a missed-but-visible alert beats a
// silently-dropped one.
export async function sendPushForSession(
  restaurantId: string,
  sessionId: string | null,
  payload: PushPayload
): Promise<{ sent: number; pruned: number }> {
  if (!sessionId) return sendPushToRestaurant(restaurantId, payload);
  if (!configure()) return { sent: 0, pruned: 0 };

  const admin = createAdminClient();
  const { data: sess, error } = await admin
    .from("table_sessions")
    .select("claimed_by")
    .eq("id", sessionId)
    .maybeSingle();
  if (error) {
    // eslint-disable-next-line no-console
    console.warn("[push] session lookup failed, falling back to fan-out", error);
    return sendPushToRestaurant(restaurantId, payload);
  }
  if (sess?.claimed_by) {
    return sendPushToUser(sess.claimed_by, payload);
  }
  return sendPushToRestaurant(restaurantId, payload);
}
