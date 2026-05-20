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

// Callers that want per-locale copy supply a factory keyed on the
// recipient's stored locale (read from `push_subscriptions.locale`).
// `null` is treated as legacy RO so subscriptions that pre-date the
// 0036 migration keep receiving Romanian. Static payloads (no
// translation needed) still work — pass a plain object.
export type PushPayloadInput =
  | PushPayload
  | ((locale: string | null) => PushPayload);

function resolvePayload(
  input: PushPayloadInput,
  locale: string | null
): PushPayload {
  return typeof input === "function" ? input(locale) : input;
}

type Sub = {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  locale: string | null;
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

// Sends to a pre-resolved list of subscriptions and prunes dead ones.
// Centralised so the three public entry points share the send + cleanup
// path verbatim — only the subscription-fetch step differs.
async function sendToSubs(
  subs: Sub[],
  payload: PushPayloadInput
): Promise<{ sent: number; pruned: number }> {
  if (subs.length === 0) return { sent: 0, pruned: 0 };
  const admin = createAdminClient();
  let sent = 0;
  const gone: string[] = [];

  // Cache resolved/serialized bodies per locale so we don't re-stringify
  // the same payload for ten devices on the same chelner's account.
  const bodyByLocale = new Map<string, string>();
  const bodyFor = (locale: string | null): string => {
    const key = locale ?? "__null__";
    const cached = bodyByLocale.get(key);
    if (cached) return cached;
    const resolved = resolvePayload(payload, locale);
    const json = JSON.stringify(resolved);
    bodyByLocale.set(key, json);
    return json;
  };

  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: s.endpoint,
            keys: { p256dh: s.p256dh, auth: s.auth },
          },
          bodyFor(s.locale),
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

// Tolerant locale enrichment.
//
// The `locale` column lands in migration 0036. Until that migration
// is applied to the remote project, selecting `locale` straight away
// returns a Postgres "column does not exist" error (42703) and the
// whole push send aborts — silently breaking the floor notifications.
// We avoid that by ALWAYS loading the bare push columns first, then
// attempting a second, tolerant SELECT to layer locale on top. A
// failure on the second query just means every recipient is treated
// as RO, which is the same behaviour the app had before any of the
// i18n work — push still fires, just in Romanian.
type BareSub = Omit<Sub, "locale">;

async function enrichWithLocale(
  admin: ReturnType<typeof createAdminClient>,
  bare: BareSub[]
): Promise<Sub[]> {
  if (bare.length === 0) return [];
  const { data, error } = await admin
    .from("push_subscriptions")
    .select("id, locale")
    .in(
      "id",
      bare.map((s) => s.id)
    );
  if (error) {
    if (process.env.NODE_ENV !== "production") {
      // eslint-disable-next-line no-console
      console.warn(
        "[push] locale enrichment skipped (apply migration 0036 to enable EN copy):",
        error.message
      );
    }
    return bare.map((s) => ({ ...s, locale: null }));
  }
  const byId = new Map<string, string | null>();
  for (const row of (data ?? []) as Array<{ id: string; locale: string | null }>) {
    byId.set(row.id, row.locale ?? null);
  }
  return bare.map((s) => ({ ...s, locale: byId.get(s.id) ?? null }));
}

export async function sendPushToRestaurant(
  restaurantId: string,
  payload: PushPayloadInput
): Promise<{ sent: number; pruned: number }> {
  if (!configure()) return { sent: 0, pruned: 0 };

  const admin = createAdminClient();
  const { data: bare, error } = await admin
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .eq("restaurant_id", restaurantId);
  if (error) {
    // eslint-disable-next-line no-console
    console.error("[push] failed to load subscriptions", error);
    return { sent: 0, pruned: 0 };
  }
  const subs = await enrichWithLocale(admin, (bare ?? []) as BareSub[]);
  return sendToSubs(subs, payload);
}

export async function sendPushToUser(
  userId: string,
  payload: PushPayloadInput
): Promise<{ sent: number; pruned: number }> {
  if (!configure()) return { sent: 0, pruned: 0 };

  const admin = createAdminClient();
  const { data: bare, error } = await admin
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .eq("user_id", userId);
  if (error) {
    // eslint-disable-next-line no-console
    console.error("[push] failed to load user subscriptions", error);
    return { sent: 0, pruned: 0 };
  }
  const subs = await enrichWithLocale(admin, (bare ?? []) as BareSub[]);
  return sendToSubs(subs, payload);
}

// Decision-helper: route push by session ownership.
//
//   * No sessionId → fan out to the whole restaurant. Used by legacy
//     paths and when the event isn't bound to a specific session.
//   * Session has a claimer → push ONLY to them. Subsequent orders,
//     "cere nota", station-ready alerts on a claimed session must not
//     ping every other chelner — they can't act on it and the floor
//     reported the noise as a bug.
//   * Session exists but unclaimed → no push. The chelner only gets
//     pinged AFTER he's preluat the masă; before that, discovery
//     happens through the live floor view (every chelner on shift
//     watches it on a tablet). Fan-out to every device produced too
//     many false pings for tables they couldn't act on.
//
// Safety: if the session row vanished (rare race vs sweeper), treat
// it as unclaimed and stay silent — the in-app floor view still
// shows the alert; a phantom push to every device would be worse.
export async function sendPushForSession(
  restaurantId: string,
  sessionId: string | null,
  payload: PushPayloadInput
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
    console.warn("[push] session lookup failed, suppressing push", error);
    return { sent: 0, pruned: 0 };
  }
  if (sess?.claimed_by) {
    return sendPushToUser(sess.claimed_by, payload);
  }
  return { sent: 0, pruned: 0 };
}
