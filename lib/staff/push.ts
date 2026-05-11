// Server-only Web Push fan-out helper.
//
// Loads all push_subscriptions for a restaurant, sends a VAPID-signed push
// to each one, and prunes endpoints the browser tells us are gone (410/404
// from the push provider).
//
// `web-push` does the heavy lifting — we just stage payloads and handle
// the per-endpoint cleanup. Sends are fire-and-forget from the caller's
// perspective: a failed push must never block the in-app notification.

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
  if (!subs || subs.length === 0) return { sent: 0, pruned: 0 };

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
