"use client";

// Live floor view for the waiter.
//
// Listens to Supabase Realtime for changes on the `notifications` table
// (scoped to the current restaurant) and refreshes the server-rendered
// data via `router.refresh()` when something arrives. Optimistically
// renders the new alert into local state too so the user sees it
// instantly (before the round-trip back from the server).
//
// First-claim wins: tapping "Preiau" calls the server action; if another
// waiter beat us to it, the server returns ok:false and we surface that.

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  BellRing,
  Check,
  ChefHat,
  ChevronDown,
  ChevronUp,
  CircleCheck,
  Clock,
  GlassWater,
  Hand,
  Martini,
  Receipt,
  UtensilsCrossed,
  Users,
  X,
} from "lucide-react";

import { createClient } from "@/lib/supabase/browser";
import { markOrderReadyAtStation } from "@/lib/orders/kitchen-actions";
import { markStationServed } from "@/lib/orders/serve-actions";
import {
  claimNotification,
  resolveNotification,
  settleTableDirect,
  abandonTable,
  getTableBillForStaff,
} from "@/lib/staff/actions";
import type {
  StaffNotification,
  StaffOrderLine,
  StaffTable,
} from "@/lib/staff/notifications";
import type { SessionBill } from "@/lib/orders/session-bill";
import type { Database } from "@/lib/database.types";
import {
  staffTranslator,
  isStaffEnLocale,
  type StaffTranslator,
} from "@/lib/staff/i18n";

type MemberRole = Database["public"]["Enums"]["member_role"];

// Render the line's English name when available + EN is selected,
// otherwise fall back to the Romanian snapshot. Keeps every list
// rendering in FloorLive on a single helper so a future change
// (e.g. always-bilingual labels) only touches one place.
function displayLineName(line: StaffOrderLine, isEn: boolean): string {
  if (isEn && line.nameEn) return line.nameEn;
  return line.name;
}

function localeFormatNumber(value: number, locale: string): string {
  return value.toLocaleString(locale === "en-US" ? "en-US" : "ro-RO", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

type Props = {
  restaurantId: string;
  initialNotifications: StaffNotification[];
  initialTables: StaffTable[];
  // When false, this restaurant has no bartender — the waiter closes the
  // bar leg of each order from this view. The cards expose a "Bar gata"
  // tap target so the workflow stays in one screen.
  hasBarStaff: boolean;
  // Identity of the person looking at the floor. Used to enforce
  // claim ownership in the UI — a card claimed by waiter A must not
  // expose its serve / resolve actions to waiter B. Owner and manager
  // are privileged supervisory roles and bypass the gate so they can
  // step in if a waiter is unavailable.
  currentUserId: string;
  currentUserRole: MemberRole;
  // Locale resolved server-side from the `staff_locale` cookie. Drives
  // every UI string in the floor view + the English overlay on order
  // line names. Always one of "ro-RO" or "en-US" today, but typed as
  // `string` so adding more locales later doesn't ripple through props.
  locale: string;
};

// Module-scope singleton so we don't churn AudioContexts on every chime.
// Mirrors the pattern in KitchenLive — each AudioContext allocation is
// non-trivial (graph node setup) and browsers cap how many can live at
// once, so reusing the same context across every chime keeps the floor
// view snappy even when alerts arrive back-to-back.
let audioCtx: AudioContext | null = null;
function getAudioCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (audioCtx) return audioCtx;
  const AudioCtxCtor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtxCtor) return null;
  try {
    audioCtx = new AudioCtxCtor();
  } catch {
    return null;
  }
  return audioCtx;
}

// Pleasant chime synthesized on the fly — no asset bundle, no 404s.
function playChime() {
  const ctx = getAudioCtx();
  if (!ctx) return;
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(660, ctx.currentTime + 0.18);
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.start();
    osc.stop(ctx.currentTime + 0.4);
  } catch {
    // Audio can fail before any user interaction (autoplay policy). Silent.
  }
}

function vibrate() {
  if (typeof navigator !== "undefined" && navigator.vibrate) {
    try {
      navigator.vibrate([180, 80, 180]);
    } catch {
      // Vibration API throws in some Safari builds; not critical.
    }
  }
}

// Per-station readiness derived from the notification payload.
//
// Each station GATA press patches the order_placed payload with
// kitchen_ready / bar_ready (and a timestamp). The order is "fully
// ready" when every station that has lines on it is ready — i.e. one
// station of items means a single GATA suffices, mixed orders need
// both stations to close before the green "deliver now" state kicks in.
//
// `order_ready` rows (the rare fallback path when order_placed was
// already resolved) collapse straight to fully-ready.
export type ReadyState = {
  kitchen: boolean;
  bar: boolean;
  kitchenServed: boolean;
  barServed: boolean;
  kitchenInOrder: boolean;
  barInOrder: boolean;
  any: boolean;
  full: boolean;
};

function getReadyState(n: StaffNotification): ReadyState {
  const p = (n.payload as Record<string, unknown> | null) ?? {};
  const isLegacyReady = p.ready === true || n.type === "order_ready";
  const kitchen = p.kitchen_ready === true || isLegacyReady;
  const bar = p.bar_ready === true || isLegacyReady;
  const kitchenServed = p.kitchen_served === true;
  const barServed = p.bar_served === true;

  // Counts from place.ts let us tell which stations the order *needs*.
  // Fallback when missing: rely on whichever station has activity.
  const kitchenCount =
    typeof p.kitchen_count === "number" ? p.kitchen_count : NaN;
  const barCount = typeof p.bar_count === "number" ? p.bar_count : NaN;
  const kitchenInOrder = Number.isFinite(kitchenCount)
    ? kitchenCount > 0
    : kitchen || kitchenServed;
  const barInOrder = Number.isFinite(barCount)
    ? barCount > 0
    : bar || barServed;

  const requirementsMet =
    (!kitchenInOrder || kitchen) && (!barInOrder || bar);
  const hasAnyStation = kitchenInOrder || barInOrder;
  const full = isLegacyReady || (hasAnyStation && requirementsMet);

  return {
    kitchen,
    bar,
    kitchenServed,
    barServed,
    kitchenInOrder,
    barInOrder,
    any: kitchen || bar,
    full,
  };
}

// Keys used to dedupe chime + vibrate across refreshes. We ping once on
// every state change worth alerting on: new notification, bar transition,
// kitchen transition, full-ready transition. We don't ping on served
// transitions — that's the waiter's own action.
function readyKeys(n: StaffNotification): string[] {
  const r = getReadyState(n);
  const keys = [n.id];
  if (r.kitchen) keys.push(`${n.id}:kitchen`);
  if (r.bar) keys.push(`${n.id}:bar`);
  if (r.full) keys.push(`${n.id}:full`);
  return keys;
}

export function FloorLive({
  restaurantId,
  initialNotifications,
  initialTables,
  hasBarStaff,
  currentUserId,
  currentUserRole,
  locale,
}: Props) {
  const router = useRouter();
  const t = useMemo(() => staffTranslator(locale), [locale]);
  const isEn = isStaffEnLocale(locale);
  const [notifications, setNotifications] = useState(initialNotifications);
  const [tables, setTables] = useState(initialTables);
  // Sync tables when the server-rendered prop changes (e.g. after settle /
  // abandon / new session creation triggers router.refresh()). Without
  // this, tile state stays frozen at the initial server render and the
  // waiter would have to F5 to see a settled table return to "empty".
  useEffect(() => {
    setTables(initialTables);
  }, [initialTables]);
  // `null` during SSR + initial hydration so the elapsed-time labels on
  // notification cards don't produce different text server vs client
  // (server renders `0:31`, client hydrates a second later with `0:32` →
  // hydration error). The useEffect below sets it on mount + ticks every
  // second.
  const [now, setNow] = useState<number | null>(null);

  // Keys we've already chimed on. Each refresh, we compute the current
  // keys via readyKeys(n) and ping once if any new key shows up. This
  // covers: new notification arrival, bar-ready transition, kitchen-
  // ready transition, full-ready transition — every state change the
  // waiter cares about, deduped across realtime echoes.
  const seenKeys = useRef(
    new Set(initialNotifications.flatMap(readyKeys))
  );

  useEffect(() => {
    setNotifications(initialNotifications);

    let pinged = false;
    const ping = () => {
      if (pinged) return;
      pinged = true;
      playChime();
      vibrate();
    };

    const nextKeys = new Set<string>();
    for (const n of initialNotifications) {
      for (const k of readyKeys(n)) {
        nextKeys.add(k);
        if (!seenKeys.current.has(k)) ping();
      }
    }

    seenKeys.current = nextKeys;
  }, [initialNotifications]);

  // Tick once a second so the relative-time labels stay fresh. First call
  // is in useEffect (client-only) so SSR renders nowMs=null and we don't
  // get a hydration mismatch.
  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  // Realtime subscription.
  //
  // Important: with @supabase/ssr the session lives in cookies, NOT in the
  // browser supabase-js auth client's in-memory storage. If we subscribe
  // before loading the session, the realtime WebSocket attaches as anon →
  // RLS on `notifications` denies SELECT for anon → zero events arrive,
  // and the floor view appears frozen until a manual refresh. We fetch the
  // session first, push the JWT into the realtime transport, then subscribe.
  useEffect(() => {
    const supabase = createClient();
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let cancelled = false;
    // Same visibility-aware poll fallback we use on KitchenLive — see note
    // there. Floor view has THREE separate event sources (notifications,
    // orders, table_sessions); if any one of them silently drops the
    // websocket we still see updates within 10s.
    let realtimeOk = false;
    const pollId = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      if (!realtimeOk) router.refresh();
    }, 10000);

    // iOS PWA in background suspends JS entirely — the realtime websocket
    // can be in a stale state when the chelner pulls the app back from
    // their pocket. We saw a waiter miss a fresh order until they
    // force-quit and reopened the app. Force a refresh on every visibility
    // → visible transition so the feed catches up instantly without
    // waiting on the 10s poll. The router.refresh is cheap (server-side
    // re-render of one page) and de-duped by React.
    const onVisibility = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    document.addEventListener("visibilitychange", onVisibility);

    (async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (cancelled) return;
      if (session?.access_token) {
        // setAuth attaches the JWT to all subsequent realtime channels for
        // this client, so RLS-respecting subscriptions see the user.
        supabase.realtime.setAuth(session.access_token);
      }

      channel = supabase
        .channel(`floor:${restaurantId}`)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "notifications",
            filter: `restaurant_id=eq.${restaurantId}`,
          },
          () => {
            // Authoritative state comes from the server re-fetch. The
            // useEffect on initialNotifications above handles chime +
            // vibrate exactly once per new-or-newly-ready card.
            router.refresh();
          }
        )
        .on(
          "postgres_changes",
          {
            // Order INSERT/UPDATE: a new order arriving (place) or status
            // transitioning (settle → paid, abandon → cancelled). Refresh
            // so the table tiles + bill totals stay current across all
            // open floor-view tabs (multiple waiters in the same shift).
            event: "*",
            schema: "public",
            table: "orders",
            filter: `restaurant_id=eq.${restaurantId}`,
          },
          () => router.refresh()
        )
        .on(
          "postgres_changes",
          {
            // table_sessions status changes (active → closed/expired/abandoned)
            // are what drives a tile back to the "empty" state. Without this
            // subscription a second waiter sitting next to the bar would
            // keep seeing a settled table as active.
            event: "*",
            schema: "public",
            table: "table_sessions",
            filter: `restaurant_id=eq.${restaurantId}`,
          },
          () => router.refresh()
        )
        .subscribe((status) => {
          realtimeOk = status === "SUBSCRIBED";
          if (process.env.NODE_ENV !== "production") {
            // eslint-disable-next-line no-console
            console.log("[floor realtime]", status);
          }
        });
    })();

    return () => {
      cancelled = true;
      window.clearInterval(pollId);
      document.removeEventListener("visibilitychange", onVisibility);
      if (channel) supabase.removeChannel(channel);
    };
  }, [restaurantId, router]);

  const pendingTables = useMemo(
    () =>
      new Map(
        notifications
          .filter((n) => n.status === "pending")
          .map((n) => [n.tableId, n] as const)
      ),
    [notifications]
  );

  // Store only the id of the table the waiter tapped — the actual row is
  // derived from `tables` on every render so realtime updates (new order,
  // settle/abandon by another waiter, session expiry) flow into the open
  // sheet instead of leaving it frozen on the tap-time snapshot.
  const [actionTableId, setActionTableId] = useState<string | null>(null);
  const actionTable = useMemo(
    () =>
      actionTableId
        ? tables.find((t) => t.id === actionTableId) ?? null
        : null,
    [tables, actionTableId]
  );

  return (
    <div
      className="flex-1 flex flex-col gap-6 px-4 sm:px-6 pt-5"
      style={{ paddingBottom: "calc(1.25rem + env(safe-area-inset-bottom))" }}
    >
      <NotificationFeed
        notifications={notifications}
        nowMs={now}
        hasBarStaff={hasBarStaff}
        currentUserId={currentUserId}
        currentUserRole={currentUserRole}
        onChanged={() => router.refresh()}
        t={t}
        locale={locale}
        isEn={isEn}
      />

      <section>
        <h3 className="text-fine uppercase tracking-wider text-white/50 mb-3">
          {t("floor_plan")}
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {tables.length === 0 ? (
            <p className="text-caption text-white/50 col-span-full">
              {t("no_tables_configured")}
            </p>
          ) : null}
          {tables.map((tbl) => {
            const alert = pendingTables.get(tbl.id);
            return (
              <TableTile
                key={tbl.id}
                table={tbl}
                alerting={!!alert}
                onOpen={(table) => setActionTableId(table.id)}
                t={t}
                locale={locale}
              />
            );
          })}
        </div>
      </section>

      {actionTable ? (
        <TableActionSheet
          table={actionTable}
          onClose={() => setActionTableId(null)}
          onResolved={() => {
            setActionTableId(null);
            router.refresh();
          }}
          t={t}
          locale={locale}
        />
      ) : null}
    </div>
  );
}

// -----------------------------------------------------------------

function NotificationFeed({
  notifications,
  nowMs,
  hasBarStaff,
  currentUserId,
  currentUserRole,
  onChanged,
  t,
  locale,
  isEn,
}: {
  notifications: StaffNotification[];
  nowMs: number | null;
  hasBarStaff: boolean;
  currentUserId: string;
  currentUserRole: MemberRole;
  onChanged: () => void;
  t: StaffTranslator;
  locale: string;
  isEn: boolean;
}) {
  // Universal visibility rule: a card claimed by anyone other than me
  // disappears from MY feed. No role-based bypass — owners/managers
  // who want to monitor a table use the table tile (red dot for
  // pending alerts) and TableActionSheet for settle/abandon. A floor
  // cluttered with other people's claims was the reported regression
  // even for owners; this keeps "Cereri active" strictly about the
  // things THIS user needs to act on.
  //
  // Reference to currentUserRole intentionally retained as a no-op
  // dependency so a future audit landing role-aware behaviour (e.g.
  // owner-only override toggle) has the prop ready and we don't have
  // to re-thread the data path.
  void currentUserRole;
  const visible = useMemo(
    () =>
      notifications.filter((n) => {
        if (n.status === "pending") return true;
        return n.claimedBy === currentUserId;
      }),
    [notifications, currentUserId]
  );
  const hiddenClaimedCount = notifications.length - visible.length;

  if (visible.length === 0) {
    return (
      <section className="bg-white/5 border border-white/10 rounded-lg p-8 text-center">
        <p className="text-body text-white/70">{t("none_active_title")}</p>
        <p className="text-fine text-white/40 mt-1">
          {hiddenClaimedCount > 0
            ? t("none_active_with_claimed", { n: hiddenClaimedCount })
            : t("none_active_hint")}
        </p>
      </section>
    );
  }

  // Fully-ready cards (food / drinks waiting to be picked up) jump to
  // the very top — most time-sensitive. Partially-ready (one station
  // done, the other still cooking) come next so the waiter can grab
  // what's available without waiting. Plain alerts after that.
  // Within each tier: pending before claimed, oldest first.
  //
  // Memoised on `visible` so the per-second `nowMs` tick that re-renders
  // this whole feed (for elapsed-time labels) doesn't re-sort the array.
  const sorted = useMemo(
    () =>
      [...visible].sort((a, b) => {
        const ra = getReadyState(a);
        const rb = getReadyState(b);
        const tierA = ra.full ? 0 : ra.any ? 1 : 2;
        const tierB = rb.full ? 0 : rb.any ? 1 : 2;
        if (tierA !== tierB) return tierA - tierB;
        if (a.status === b.status) {
          return a.createdAt < b.createdAt ? -1 : 1;
        }
        return a.status === "pending" ? -1 : 1;
      }),
    [visible]
  );

  return (
    <section>
      <h3 className="text-fine uppercase tracking-wider text-white/50 mb-3">
        {t("requests_active")} ({visible.length})
        {hiddenClaimedCount > 0 ? (
          <span className="ml-2 text-white/35 normal-case tracking-normal font-normal">
            · {hiddenClaimedCount}{" "}
            {t("claimed_by_others_suffix", { n: hiddenClaimedCount })}
          </span>
        ) : null}
      </h3>
      <div className="flex flex-col gap-3">
        {sorted.map((n) => (
          <NotificationCard
            key={n.id}
            notification={n}
            nowMs={nowMs}
            hasBarStaff={hasBarStaff}
            currentUserId={currentUserId}
            currentUserRole={currentUserRole}
            onChanged={onChanged}
            t={t}
            locale={locale}
            isEn={isEn}
          />
        ))}
      </div>
    </section>
  );
}

function NotificationCard({
  notification: n,
  nowMs,
  hasBarStaff,
  currentUserId,
  currentUserRole,
  onChanged,
  t,
  locale,
  isEn,
}: {
  notification: StaffNotification;
  // null during SSR + first hydration paint; see comment on FloorLive's
  // `now` state. Elapsed-time label is hidden until the client takes over.
  nowMs: number | null;
  hasBarStaff: boolean;
  currentUserId: string;
  currentUserRole: MemberRole;
  onChanged: () => void;
  t: StaffTranslator;
  locale: string;
  isEn: boolean;
}) {
  const [busy, startTransition] = useTransition();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  // Optimistic local flags so a tapped pill updates instantly; the
  // realtime refresh confirms the canonical state within ~1s.
  const [barClosedLocal, setBarClosedLocal] = useState(false);
  const [kitchenServedLocal, setKitchenServedLocal] = useState(false);
  const [barServedLocal, setBarServedLocal] = useState(false);

  const elapsed =
    nowMs === null
      ? 0
      : Math.max(
          0,
          Math.floor((nowMs - new Date(n.createdAt).getTime()) / 1000)
        );
  const minutes = Math.floor(elapsed / 60);
  const seconds = elapsed % 60;
  const elapsedLabel = `${minutes}:${seconds.toString().padStart(2, "0")}`;

  // Per-station readiness lives in the notification payload now —
  // each card transitions through: new → bar-or-kitchen-ready → full.
  // We render one row per physical order and never spawn a duplicate.
  const isPlaced = n.type === "order_placed";
  const ready = getReadyState(n);
  const isReady = ready.full;
  // "Fresh order" = nothing closed yet AND this is an order_placed row.
  const isOrder = isPlaced && !ready.any;
  // Partial ready = exactly one station has closed, and the order
  // actually needs both. (Single-station orders skip this state and
  // go straight to full.)
  const isPartialReady =
    !ready.full &&
    ready.any &&
    ((ready.kitchen && ready.barInOrder && !ready.bar) ||
      (ready.bar && ready.kitchenInOrder && !ready.kitchen));
  const isPending = n.status === "pending";
  const isUrgent = isPending && elapsed > 120 && !isReady;
  const hasLines =
    (isPlaced || n.type === "order_ready") && (n.orderLines?.length ?? 0) > 0;

  const total = (n.payload.total_bani as number | undefined) ?? null;
  const paymentMethod = n.payload.payment_method as string | undefined;
  const note = n.payload.note as string | undefined;
  const itemCount = (n.payload.item_count as number | undefined) ?? null;
  const kitchenCount = (n.payload.kitchen_count as number | undefined) ?? null;
  const barCount = (n.payload.bar_count as number | undefined) ?? null;

  const claim = () => {
    setErrorMsg(null);
    const fd = new FormData();
    fd.append("id", n.id);
    startTransition(async () => {
      try {
        const r = await claimNotification(fd);
        if (!r.ok) setErrorMsg(r.error ?? t("error_generic"));
        onChanged();
      } catch {
        setErrorMsg(t("error_generic"));
      }
    });
  };

  const resolve = () => {
    setErrorMsg(null);
    const fd = new FormData();
    fd.append("id", n.id);
    startTransition(async () => {
      try {
        await resolveNotification(fd);
        onChanged();
      } catch {
        setErrorMsg(t("error_generic"));
      }
    });
  };

  // "No-bartender" workflow: the waiter taps "Bar gata" after grabbing
  // the drinks themselves. This patches the order_placed card to mark
  // bar lines ready. We keep the button live until bar is actually
  // ready (per-station flag) — the card may already have kitchen
  // marked, in which case `isOrder` is false but the bar leg still
  // needs the waiter's tap.
  const orderId =
    typeof n.payload.order_id === "string" ? n.payload.order_id : null;
  const orderBarLines = isPlaced && hasLines
    ? (n.orderLines ?? []).filter((l) => l.station === "bar")
    : [];
  const showBarGataButton =
    !hasBarStaff &&
    isPlaced &&
    isPending &&
    !ready.bar &&
    !barClosedLocal &&
    orderBarLines.length > 0 &&
    !!orderId;

  const closeBarLeg = () => {
    if (!orderId) return;
    setErrorMsg(null);
    const fd = new FormData();
    fd.append("orderId", orderId);
    fd.append("station", "bar");
    startTransition(async () => {
      try {
        const r = await markOrderReadyAtStation(fd);
        if (!r.ok) {
          setErrorMsg(r.error);
          return;
        }
        setBarClosedLocal(true);
        onChanged();
      } catch {
        setErrorMsg(t("error_generic"));
      }
    });
  };

  // Per-station serve. Tapping a green pill (kitchen or bar) marks just
  // that station as served — the pill disappears, the other one stays.
  // When the last in-order station gets served, the server resolves
  // the notification and the whole card leaves the feed.
  const serveStation = (station: "kitchen" | "bar") => {
    if (!orderId) return;
    setErrorMsg(null);
    const fd = new FormData();
    fd.append("orderId", orderId);
    fd.append("station", station);
    // Optimistic: hide the pill immediately.
    if (station === "kitchen") setKitchenServedLocal(true);
    else setBarServedLocal(true);
    startTransition(async () => {
      try {
        const r = await markStationServed(fd);
        if (!r.ok) {
          // Roll back the optimistic flag on failure.
          if (station === "kitchen") setKitchenServedLocal(false);
          else setBarServedLocal(false);
          setErrorMsg(r.error);
          return;
        }
        onChanged();
      } catch {
        if (station === "kitchen") setKitchenServedLocal(false);
        else setBarServedLocal(false);
        setErrorMsg(t("error_generic"));
      }
    });
  };

  // Effective served state for rendering (server truth | optimistic).
  const kitchenServedEff = ready.kitchenServed || kitchenServedLocal;
  const barServedEff = ready.barServed || barServedLocal;

  // Strict claim ownership: only the person who tapped Preiau may act on
  // the card's serve / resolve actions. Defense-in-depth — the parent
  // already hides claimed-by-others from the feed, but if a stale UI
  // ever shows them (a render between the realtime claim event and the
  // refresh), the action paths still no-op. Owner / manager do not
  // bypass at the card level either; they have settle/abandon via the
  // TableActionSheet and station controls on /dashboard/kitchen and
  // /dashboard/bar.
  //
  // currentUserRole stays a referenced prop so future role-aware
  // behaviour doesn't have to re-thread the data path.
  void currentUserRole;
  const isClaimed = !!n.claimedBy;
  const isClaimer = isClaimed && n.claimedBy === currentUserId;
  const canActOnClaim = isClaimer;
  const serveAllowed = isClaimed && canActOnClaim;

  return (
    <article
      className={`rounded-lg p-4 border transition-colors ${
        isUrgent
          ? "bg-[#3a1a14] border-[#b8331d]/60 animate-pulse-soft"
          : isReady && isPending
            ? "bg-[#103a1a] border-[#1f7a3a]/70"
            : isPartialReady && isPending
              ? "bg-[#0d2a3a] border-[#7dd3fc]/40"
              : isPending
                ? "bg-white/[0.06] border-white/15"
                : "bg-white/[0.03] border-white/10"
      }`}
    >
      <div className="flex items-start gap-3">
        <div
          className={`shrink-0 size-11 rounded-md flex items-center justify-center ${
            isPending
              ? isReady
                ? "bg-[#1f7a3a]/30 text-[#7ed99a]"
                : isPartialReady
                  ? "bg-[#7dd3fc]/20 text-[#7dd3fc]"
                  : isOrder
                    ? "bg-[#f6c453]/25 text-[#f6c453]"
                    : "bg-action/20 text-action-on-dark"
              : "bg-white/10 text-white/60"
          }`}
        >
          {isReady ? (
            <BellRing size={20} strokeWidth={1.75} />
          ) : isPartialReady ? (
            <BellRing size={20} strokeWidth={1.75} />
          ) : isOrder ? (
            <UtensilsCrossed size={20} strokeWidth={1.75} />
          ) : (
            <Receipt size={20} strokeWidth={1.75} />
          )}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-baseline gap-2 flex-wrap min-w-0">
            <h4 className="text-body font-semibold min-w-0 break-words">
              {t("table")} {n.tableCode}
              {n.tableLabel ? (
                <span className="text-white/50 font-normal ml-2">
                  · {n.tableLabel}
                </span>
              ) : null}
            </h4>
            <span
              className={`text-fine tabular-nums shrink-0 ${
                isUrgent ? "text-[#ff8a72]" : "text-white/50"
              }`}
            >
              {elapsedLabel}
            </span>
          </div>

          {/* For check_requested / "Cere nota": keep the existing one-
              line summary. For order_placed / order_ready: drop the
              verbose status text and let the pills below speak. */}
          {!isPlaced && n.type !== "order_ready" ? (
            <p className="text-caption text-white/70 mt-0.5">
              {total != null ? (
                <>
                  {localeFormatNumber(total / 100, locale)} lei
                  {paymentMethod
                    ? ` · ${paymentMethod === "card" ? t("payment_card") : t("payment_cash")}`
                    : ""}
                </>
              ) : (
                <>{t("request_check")}</>
              )}
              {note ? (
                <span className="text-white/50"> · „{note}"</span>
              ) : null}
            </p>
          ) : null}

          {/* Brief one-liner for fresh orders before any station closes
              — gives the waiter the price/item count at a glance. */}
          {isOrder ? (
            <p className="text-caption text-white/70 mt-0.5">
              <span className="font-medium text-white">{t("new_order")}</span>
              {total != null ? (
                <>
                  {" · "}
                  {localeFormatNumber(total / 100, locale)} lei
                </>
              ) : null}
              {itemCount != null ? (
                <>
                  {" · "}
                  {t("item_count", { n: itemCount })}
                </>
              ) : null}
              {note ? (
                <span className="text-white/50"> · „{note}"</span>
              ) : null}
            </p>
          ) : null}

          {/* Once any station has closed (or both have), pills replace
              the text status. Tiny info row keeps total + items handy. */}
          {(isPlaced || n.type === "order_ready") && ready.any ? (
            <p className="text-caption text-white/60 mt-0.5">
              {itemCount != null ? t("item_count", { n: itemCount }) : null}
              {itemCount != null && total != null ? " · " : ""}
              {total != null ? (
                <>{localeFormatNumber(total / 100, locale)} lei</>
              ) : null}
              {note ? (
                <span className="text-white/50"> · „{note}"</span>
              ) : null}
            </p>
          ) : null}

          {n.status === "claimed" ? (
            <p
              className={`text-fine mt-1 truncate ${
                isClaimer ? "text-action-on-dark" : "text-white/55"
              }`}
            >
              {isClaimer
                ? t("claimed_by_me")
                : t("claimed_by_short", { m: n.claimedByEmail ?? "" })}
            </p>
          ) : null}

          {errorMsg ? (
            <p className="text-fine text-[#ff8a72] mt-1 break-words">{errorMsg}</p>
          ) : null}
        </div>
      </div>

      {/* Big primary "Preiau" CTA — appears first on any pending card the
          waiter hasn't claimed yet. Until they tap it, the station pills
          below stay hidden so the workflow is unambiguous: claim, then
          serve. */}
      {isPending && !n.claimedBy ? (
        <button
          type="button"
          disabled={busy}
          onClick={claim}
          className="mt-3 inline-flex items-center justify-center gap-2 h-14 w-full rounded-lg bg-action text-white text-body font-semibold disabled:opacity-60"
        >
          <Hand size={22} strokeWidth={2} />
          {t("take_action")}
        </button>
      ) : null}

      {/* Station pills — the live status AND the action target.
          - gray pending  : informational, not tappable
          - yellow (no-bartender bar pending) : tap → bar marked ready
          - green ready   : tap → mark this station served. Pill then
                            disappears; if it was the last station, the
                            whole card resolves and leaves the feed.
          A pill that's been served is hidden entirely so the waiter
          sees only what's left to do.

          Single-station orders show one full-width pill; mixed orders
          show two side-by-side, with served sides collapsing.

          Pills are gated on `isClaimed` — the waiter must Preiau first. */}
      {(() => {
        const showKitchen = ready.kitchenInOrder && !kitchenServedEff;
        const showBar = ready.barInOrder && !barServedEff;
        if (!isPlaced && n.type !== "order_ready") return null;
        if (!isClaimed) return null;
        if (!showKitchen && !showBar) return null;
        const barIsReady = ready.bar || barClosedLocal;
        const barNeedsWaiterTap =
          !hasBarStaff && !ready.bar && !barClosedLocal && ready.barInOrder;
        return (
          <div className="mt-3 grid grid-cols-1 gap-2">
            {showBar ? (
              <StationPill
                station="bar"
                ready={barIsReady}
                onServe={
                  barIsReady && serveAllowed
                    ? () => serveStation("bar")
                    : null
                }
                needsBarTap={barNeedsWaiterTap}
                tapToReady={
                  barNeedsWaiterTap && serveAllowed && !!orderId
                    ? closeBarLeg
                    : null
                }
                busy={busy}
                t={t}
              />
            ) : null}
            {showKitchen ? (
              <StationPill
                station="kitchen"
                ready={ready.kitchen}
                onServe={
                  ready.kitchen && serveAllowed
                    ? () => serveStation("kitchen")
                    : null
                }
                busy={busy}
                t={t}
              />
            ) : null}
          </div>
        );
      })()}

      {hasLines && expanded ? (
        <OrderLinesPanel
          lines={n.orderLines ?? []}
          t={t}
          isEn={isEn}
        />
      ) : null}

      <div className="flex flex-wrap gap-2 mt-3">
        {hasLines ? (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            className="inline-flex items-center gap-1.5 h-10 px-4 rounded-pill bg-white/10 text-white text-caption font-medium hover:bg-white/15"
          >
            {expanded ? (
              <ChevronUp size={15} strokeWidth={1.75} />
            ) : (
              <ChevronDown size={15} strokeWidth={1.75} />
            )}
            {expanded ? t("hide_details") : t("see_order")}
          </button>
        ) : null}
        {/* Resolve action only for non-order notifications (the bill
            request "Cere nota"). Order cards close via the green
            banner-button above, which is gated on full readiness — no
            chance of accidentally dismissing food that isn't ready.

            Same claim-ownership gate as the station pills: if another
            waiter has the claim, this button is hidden so they don't
            close the bill under the claimer's nose. Owner / manager
            still see it (canActOnClaim true via the privileged path). */}
        {!isPlaced &&
        n.type !== "order_ready" &&
        (!isClaimed || canActOnClaim) ? (
          <button
            type="button"
            disabled={busy}
            onClick={resolve}
            className="inline-flex items-center gap-1.5 h-10 px-4 rounded-pill bg-white/10 text-white text-caption font-medium hover:bg-white/15 disabled:opacity-60"
          >
            <CircleCheck size={15} strokeWidth={1.75} />
            {t("payment_settled")}
          </button>
        ) : null}
      </div>
    </article>
  );
}

// -----------------------------------------------------------------
// Order-lines panel — bar first, kitchen second.
//
// Most table-service flows expect drinks to arrive before food. When the
// waiter doubles as the bartender (small restaurants, no dedicated bar
// staff), they need to know at a glance: "grab these from the fridge,
// then come back for the plates". Hence the explicit Bar/Bucătărie
// grouping with bar on top and a hint banner.
// -----------------------------------------------------------------

function OrderLinesPanel({
  lines,
  t,
  isEn,
}: {
  lines: StaffOrderLine[];
  t: StaffTranslator;
  isEn: boolean;
}) {
  const bar = lines.filter((l) => l.station === "bar");
  const kitchen = lines.filter((l) => l.station === "kitchen");

  return (
    <div className="mt-3 rounded-md border border-white/10 bg-black/20 overflow-hidden">
      {bar.length > 0 && kitchen.length > 0 ? (
        <p className="text-caption font-medium text-[#f6c453] bg-[#f6c453]/10 px-3 py-2 border-b border-white/10">
          {t("drinks_first_food_after")}
        </p>
      ) : null}

      {bar.length > 0 ? (
        <StationGroup
          title={t("station_bar")}
          icon={<GlassWater size={14} strokeWidth={1.75} />}
          accent="text-[#7dd3fc]"
          lines={bar}
          isEn={isEn}
        />
      ) : null}

      {kitchen.length > 0 ? (
        <StationGroup
          title={t("station_kitchen")}
          icon={<UtensilsCrossed size={14} strokeWidth={1.75} />}
          accent="text-[#f6c453]"
          lines={kitchen}
          divider={bar.length > 0}
          isEn={isEn}
        />
      ) : null}
    </div>
  );
}

function StationGroup({
  title,
  icon,
  accent,
  lines,
  divider = false,
  isEn,
}: {
  title: string;
  icon: React.ReactNode;
  accent: string;
  lines: StaffOrderLine[];
  divider?: boolean;
  isEn: boolean;
}) {
  return (
    <div className={divider ? "border-t border-white/10" : ""}>
      <div
        className={`flex items-center gap-1.5 px-3 pt-2.5 pb-1.5 text-caption font-semibold uppercase tracking-wider ${accent}`}
      >
        {icon}
        {title} ({lines.reduce((acc, l) => acc + l.quantity, 0)})
      </div>
      <ul className="px-3 pb-3 flex flex-col gap-1.5">
        {lines.map((l) => (
          <li key={l.id} className="text-body text-white">
            <span className="tabular-nums text-white/70 mr-2">{l.quantity}×</span>
            <span className="font-medium">{displayLineName(l, isEn)}</span>
            {l.selections.length > 0 ? (
              <span className="text-white/65">
                {" "}
                · {l.selections.map((s) => s.choiceLabel).join(", ")}
              </span>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

// -----------------------------------------------------------------
// StationPill — the heart of the floor card. Status AND action in one:
//
//   pending (informational)  — gray clock, "Bar pregătește". Inert.
//   tap-to-mark-ready        — yellow, only used by the no-bartender bar
//                              flow. Tap = "I took the drinks from the
//                              fridge". Pill then flips to green ready.
//   ready (tap to serve)     — solid green, big check, "BAR GATA" with
//                              "servește" hint. The entire pill is a
//                              tap target. Tap = "I delivered it" →
//                              parent hides the pill.
//
// Served pills are hidden by the parent — they don't render at all. The
// waiter sees only what's still pending or waiting to be delivered.
// -----------------------------------------------------------------
function StationPill({
  station,
  ready,
  onServe,
  needsBarTap,
  tapToReady,
  busy,
  t,
}: {
  station: "kitchen" | "bar";
  ready: boolean;
  onServe?: (() => void) | null;
  needsBarTap?: boolean;
  tapToReady?: (() => void) | null;
  busy?: boolean;
  t: StaffTranslator;
}) {
  const isBar = station === "bar";
  const StationIcon = isBar ? Martini : ChefHat;
  const label = isBar ? t("station_bar") : t("station_kitchen");
  const readyLabel = t("station_ready_label", { m: label });

  // Ready + tap-to-serve: the dominant interactive state.
  if (ready && onServe) {
    return (
      <button
        type="button"
        disabled={busy}
        onClick={onServe}
        className="flex flex-col items-center justify-center gap-1 h-20 rounded-md bg-[#1f7a3a] hover:bg-[#1a6831] disabled:opacity-60 text-white active:scale-[0.98] transition-transform"
        title={t("station_ready_hint")}
      >
        <span className="font-display font-semibold uppercase tracking-wider text-body flex items-center gap-2 leading-none">
          <Check size={22} strokeWidth={2.75} />
          {readyLabel}
        </span>
        <span className="text-caption text-white/85 uppercase tracking-wider leading-none">
          {t("station_ready_hint")}
        </span>
      </button>
    );
  }

  if (ready) {
    return (
      <div className="flex items-center justify-center gap-2 h-20 rounded-md bg-[#1f7a3a]/25 border-2 border-[#1f7a3a]/60 text-[#9ce0b3]">
        <Check size={24} strokeWidth={2.75} />
        <span className="font-display font-semibold uppercase tracking-wider text-body">
          {readyLabel}
        </span>
      </div>
    );
  }

  if (needsBarTap && tapToReady) {
    return (
      <button
        type="button"
        disabled={busy}
        onClick={tapToReady}
        className="flex flex-col items-center justify-center gap-1 h-20 rounded-md bg-[#f6c453]/15 border-2 border-[#f6c453]/55 text-[#f6c453] disabled:opacity-60 hover:bg-[#f6c453]/25 active:scale-[0.98] transition-transform"
        title={t("station_take_drinks_hint")}
      >
        <span className="font-display font-semibold uppercase tracking-wider text-body flex items-center gap-2 leading-none">
          <StationIcon size={22} strokeWidth={1.75} />
          {t("station_take_drinks_label", { m: label })}
        </span>
        <span className="text-caption text-[#f6c453]/85 uppercase tracking-wider leading-none">
          {t("station_take_drinks_hint")}
        </span>
      </button>
    );
  }

  if (needsBarTap) {
    return (
      <div className="flex items-center justify-center gap-2 h-20 rounded-md bg-[#f6c453]/10 border-2 border-[#f6c453]/40 text-[#f6c453]/85">
        <StationIcon size={24} strokeWidth={1.75} />
        <span className="font-display font-semibold uppercase tracking-wider text-body">
          {label}
        </span>
        <span className="text-caption text-[#f6c453]/70 normal-case tracking-normal font-normal">
          {t("station_pickup_hint")}
        </span>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-center gap-2 h-20 rounded-md bg-white/[0.04] border-2 border-white/10 text-white/55">
      <Clock size={24} strokeWidth={1.75} />
      <span className="font-display font-semibold uppercase tracking-wider text-body">
        {label}
      </span>
      <span className="text-caption text-white/45 normal-case tracking-normal font-normal">
        {t("station_preparing_hint")}
      </span>
    </div>
  );
}

// -----------------------------------------------------------------

function TableTile({
  table,
  alerting,
  onOpen,
  t,
  locale,
}: {
  table: StaffTable;
  alerting: boolean;
  onOpen: (table: StaffTable) => void;
  t: StaffTranslator;
  locale: string;
}) {
  const hasSession = table.activeSessionId !== null;
  const hasBill = table.orderCount > 0;
  return (
    <button
      type="button"
      onClick={() => onOpen(table)}
      className={`text-left rounded-md p-3 min-h-[88px] flex flex-col justify-between border transition-colors ${
        alerting
          ? "bg-[#3a1a14] border-[#b8331d]/70"
          : hasSession
            ? "bg-action/15 border-action/40 hover:bg-action/20"
            : "bg-white/[0.04] border-white/10 hover:bg-white/[0.07]"
      }`}
    >
      <div className="flex items-start justify-between gap-1 min-w-0">
        <span className="text-tagline font-display font-semibold tracking-tight truncate max-w-full">
          {table.code}
        </span>
        {alerting ? (
          <span className="shrink-0 inline-block size-2 rounded-full bg-[#ff8a72] animate-ping-slow" />
        ) : null}
      </div>
      {hasBill ? (
        <div className="text-fine text-white min-w-0">
          <div className="font-semibold tabular-nums truncate">
            {localeFormatNumber(table.currentBillBani / 100, locale)} lei
          </div>
          <div className="text-white/60 truncate">
            {t("order_count", { n: table.orderCount })}
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-1.5 text-fine text-white/50">
          <Users size={12} strokeWidth={1.75} />
          {table.seats}
        </div>
      )}
    </button>
  );
}

// -----------------------------------------------------------------
// Action sheet shown when the waiter taps a table tile. Lets them settle
// (paid in person, no app-side check_requested) or abandon (group left
// without paying). Works regardless of whether a notification exists.
// -----------------------------------------------------------------

function TableActionSheet({
  table,
  onClose,
  onResolved,
  t,
  locale,
}: {
  table: StaffTable;
  onClose: () => void;
  onResolved: () => void;
  t: StaffTranslator;
  locale: string;
}) {
  const [busy, startTransition] = useTransition();
  const [confirm, setConfirm] = useState<"settle" | "abandon" | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Detailed bill (orders + lines + selections) loaded lazily after the
  // sheet opens. The settle/abandon code paths below DON'T depend on this
  // for the action itself — they still operate off `table.activeSessionId`
  // and `table.currentBillBani`. The bill data drives the unserved-items
  // gate + the informational bill panel.
  const [bill, setBill] = useState<SessionBill | null>(null);
  const [billState, setBillState] = useState<"idle" | "loading" | "error">(
    "idle"
  );

  // Re-fetch the detailed bill whenever the parent's realtime-driven
  // aggregates change (new order placed, settle/abandon by another
  // waiter, session swap). Keyed on session + count + total so the panel
  // tracks reality. We KEEP the previous bill on screen while the fresh
  // one loads — only the very first fetch flips state to "loading", so
  // the panel doesn't flash on every diner order.
  useEffect(() => {
    if (!table.id) return;
    let cancelled = false;
    setBillState((s) => (bill ? s : "loading"));
    (async () => {
      try {
        const r = await getTableBillForStaff(table.id, locale);
        if (cancelled) return;
        if (!r.ok) {
          setBillState("error");
          return;
        }
        setBill(r.bill);
        setBillState("idle");
      } catch {
        if (!cancelled) setBillState("error");
      }
    })();
    return () => {
      cancelled = true;
    };
    // `bill` is intentionally omitted — including it would loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    table.id,
    table.activeSessionId,
    table.orderCount,
    table.currentBillBani,
    locale,
  ]);

  const hasSession = table.activeSessionId !== null;
  const hasBill = table.orderCount > 0;
  const billLei = localeFormatNumber(table.currentBillBani / 100, locale);

  // Settle gate: matches the server-side check in `settleTableDirect`.
  // Fail closed — until we have a confirmed bill snapshot we don't know
  // whether items are still cooking, so the button stays disabled. The
  // server gate is authoritative, but the UI must not flash as enabled
  // during the load window or the waiter can race it with a fast tap.
  const billReady = bill !== null && billState === "idle";
  const preparingItems = bill?.preparingItemCount ?? 0;
  const readyItems = bill?.readyItemCount ?? 0;
  const unservedItems = bill?.unservedItemCount ?? 0;
  const hasUnservedItems = unservedItems > 0;
  const settleBlocked = !billReady || hasUnservedItems;
  const unservedReason = (() => {
    if (!hasUnservedItems) return null;
    const parts: string[] = [];
    if (readyItems > 0) {
      parts.push(t("unserved_ready", { n: readyItems }));
    }
    if (preparingItems > 0) {
      parts.push(t("unserved_preparing", { n: preparingItems }));
    }
    return parts.join(" · ");
  })();

  const doSettle = () => {
    if (!table.activeSessionId) return;
    setErrorMsg(null);
    const fd = new FormData();
    fd.append("session_id", table.activeSessionId);
    startTransition(async () => {
      try {
        const r = await settleTableDirect(fd);
        if (!r.ok) {
          setErrorMsg(r.error ?? t("error_generic"));
          return;
        }
        onResolved();
      } catch {
        setErrorMsg(t("error_generic"));
      }
    });
  };

  const doAbandon = () => {
    if (!table.activeSessionId) return;
    setErrorMsg(null);
    const fd = new FormData();
    fd.append("session_id", table.activeSessionId);
    startTransition(async () => {
      try {
        const r = await abandonTable(fd);
        if (!r.ok) {
          setErrorMsg(r.error ?? t("error_generic"));
          return;
        }
        onResolved();
      } catch {
        setErrorMsg(t("error_generic"));
      }
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[2500] flex items-end sm:items-center justify-center"
    >
      <button
        type="button"
        aria-label={t("close_aria")}
        onClick={onClose}
        className="absolute inset-0 bg-black/50"
      />
      <div
        className="relative bg-[#1d1d1f] text-white w-full sm:max-w-[520px] rounded-t-lg sm:rounded-lg p-5 sm:p-6 shadow-product max-h-[92vh] overflow-y-auto"
        style={{ paddingBottom: "calc(1.25rem + env(safe-area-inset-bottom))" }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            {/* Rendered as <div> instead of <h3> so it doesn't inherit the
                global heading color (#1d1d1f) and disappear on the dark
                sheet background. */}
            <div className="text-tagline font-display font-semibold text-white break-words">
              {t("table")} {table.code}
              {table.label ? (
                <span className="text-white/55 font-normal ml-2">
                  · {table.label}
                </span>
              ) : null}
            </div>
            <p className="text-caption text-white/65 mt-1 tabular-nums">
              {hasBill
                ? `${billLei} lei · ${t("order_count", { n: table.orderCount })}`
                : hasSession
                  ? t("session_no_orders")
                  : t("table_empty")}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("close_aria")}
            className="shrink-0 w-11 h-11 rounded-full flex items-center justify-center text-white/60 hover:bg-white/10"
          >
            <X size={18} strokeWidth={1.75} />
          </button>
        </div>

        {errorMsg ? (
          <p className="mt-3 text-caption text-[#ff8a72]">{errorMsg}</p>
        ) : null}

        {hasSession && hasBill ? (
          <TableBillPanel
            state={billState}
            bill={bill}
            t={t}
            locale={locale}
          />
        ) : null}

        {!hasSession ? (
          <p className="mt-5 text-caption text-white/60">
            {t("no_active_session")}
          </p>
        ) : confirm === null ? (
          <div className="mt-5 flex flex-col gap-2">
            <button
              type="button"
              disabled={!hasBill || busy || settleBlocked}
              onClick={() => setConfirm("settle")}
              className="h-12 rounded-pill bg-action text-white text-body font-medium disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {t("confirm_payment")}
              {hasBill ? ` · ${billLei} lei` : ""}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirm("abandon")}
              className="h-12 rounded-pill border border-white/20 text-white text-body hover:bg-white/5"
            >
              {t("release_table")}
            </button>
            {!hasBill ? (
              <p className="mt-1 text-fine text-white/50 text-center">
                {t("payment_after_first_order")}
              </p>
            ) : hasUnservedItems ? (
              <p className="mt-1 text-fine text-[#f6c453] text-center">
                {t("cannot_close_unserved_prefix")} {unservedReason}
                {t("cannot_close_unserved_suffix")}
              </p>
            ) : billState === "loading" ? (
              <p className="mt-1 text-fine text-white/50 text-center">
                {t("checking_orders")}
              </p>
            ) : billState === "error" ? (
              <p className="mt-1 text-fine text-[#f6c453] text-center">
                {t("check_orders_failed")}
              </p>
            ) : null}
          </div>
        ) : (
          <div className="mt-5">
            <p className="text-body text-white/80 mb-4">
              {confirm === "settle"
                ? t("confirm_settle_question", { m: billLei })
                : t("confirm_abandon_question")}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirm(null)}
                className="flex-1 h-11 rounded-pill border border-white/20 text-white text-caption hover:bg-white/5"
              >
                {t("back")}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={confirm === "settle" ? doSettle : doAbandon}
                className={`flex-1 h-11 rounded-pill text-white text-caption font-medium disabled:opacity-60 ${
                  confirm === "settle"
                    ? "bg-action"
                    : "bg-[#b8331d]"
                }`}
              >
                {busy ? t("processing") : t("confirm")}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// -----------------------------------------------------------------
// TableBillPanel — read-only inspector embedded in TableActionSheet.
//
// Groups every order placed during the active session with quantity,
// line totals, option selections, and per-line + per-order status pills.
// Totals at the bottom mirror the diner's "Cere nota" sheet so what the
// waiter sees and what the diner saw match.
//
// Mutations stay in TableActionSheet — this component is purely
// informational; do not add server-action handlers here.
// -----------------------------------------------------------------
function TableBillPanel({
  state,
  bill,
  t,
  locale,
}: {
  state: "idle" | "loading" | "error";
  bill: SessionBill | null;
  t: StaffTranslator;
  locale: string;
}) {
  if (state === "loading") {
    return (
      <div className="mt-4 rounded-md border border-white/10 bg-white/[0.03] p-4 text-fine text-white/60">
        {t("bill_loading")}
      </div>
    );
  }
  if (state === "error") {
    return (
      <div className="mt-4 rounded-md border border-[#b8331d]/40 bg-[#3a1a14] p-3 text-fine text-[#ff8a72]">
        {t("bill_error")}
      </div>
    );
  }
  if (!bill || bill.orders.length === 0) return null;

  const totalLei = (n: number) => localeFormatNumber(n / 100, locale);

  return (
    <div className="mt-4 rounded-md border border-white/10 bg-white/[0.03] overflow-hidden">
      <header className="px-4 py-3 border-b border-white/10 flex items-baseline justify-between gap-3">
        <span className="text-caption uppercase tracking-wider text-white/65 font-semibold">
          {t("bill_section_title")}
        </span>
        <span className="text-caption text-white/65 tabular-nums">
          {t("bill_orders", { n: bill.orderCount })} ·{" "}
          {t("bill_items", { n: bill.itemCount })}
        </span>
      </header>

      <ul className="divide-y divide-white/10">
        {bill.orders.map((order, idx) => (
          <li key={order.id} className="px-4 py-3.5">
            <div className="flex items-baseline justify-between gap-3 mb-2.5">
              <div className="flex items-baseline gap-2 flex-wrap">
                <span className="text-body font-semibold text-white">
                  {t("order_label")} #{idx + 1}
                </span>
                <span className="text-caption text-white/55 tabular-nums">
                  {formatOrderTime(order.createdAt, locale)}
                </span>
                <OrderStatusPill status={order.status} t={t} />
              </div>
              <span className="text-body font-semibold tabular-nums text-white">
                {totalLei(order.totalBani)} lei
              </span>
            </div>

            <ul className="flex flex-col gap-2">
              {order.lines.map((line) => (
                <li
                  key={line.id}
                  className="flex items-baseline gap-3 text-body"
                >
                  <span className="shrink-0 tabular-nums font-semibold text-white/70 min-w-[2ch] text-right">
                    {line.quantity}×
                  </span>
                  <div className="flex-1 min-w-0">
                    <span className="text-white">{line.name}</span>
                    <ItemStatusBadge status={line.status} t={t} />
                    {line.selections.length > 0 ? (
                      <span className="block text-caption text-white/60 mt-0.5">
                        {line.selections.map((s) => s.label).join(" · ")}
                      </span>
                    ) : null}
                  </div>
                  <span className="shrink-0 tabular-nums text-white/85">
                    {totalLei(line.lineTotalBani)} lei
                  </span>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>

      <footer className="px-4 py-3.5 border-t border-white/10 flex flex-col gap-1.5 text-caption">
        <BillRow
          label={t("bill_subtotal")}
          value={`${totalLei(bill.subtotalBani)} lei`}
        />
        <BillRow
          label={t("bill_vat")}
          value={`${totalLei(bill.taxBani)} lei`}
        />
        {bill.serviceChargeBani > 0 ? (
          <BillRow
            label={t("bill_service")}
            value={`${totalLei(bill.serviceChargeBani)} lei`}
          />
        ) : null}
        <div className="flex items-baseline justify-between pt-2.5 mt-1.5 border-t border-white/10">
          <span className="text-body font-semibold text-white">
            {t("bill_total")}
          </span>
          <span className="text-body font-semibold tabular-nums text-white">
            {totalLei(bill.totalBani)} lei
          </span>
        </div>
      </footer>
    </div>
  );
}

function BillRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between text-white/70 tabular-nums">
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}

// Per-line lifecycle badge in the bill detail panel. Served items get no
// badge so the common case stays visually clean — the presence of a
// badge is the "still owed to the table" signal that pairs with the
// disabled settle button.
function ItemStatusBadge({
  status,
  t,
}: {
  status: string;
  t: StaffTranslator;
}) {
  if (status === "served" || status === "cancelled") return null;
  const map: Record<string, { label: string; cls: string }> = {
    pending: {
      label: t("item_status_preparing"),
      cls: "bg-[#f6c453]/15 text-[#f6c453]",
    },
    preparing: {
      label: t("item_status_preparing"),
      cls: "bg-[#f6c453]/15 text-[#f6c453]",
    },
    ready: {
      label: t("item_status_ready"),
      cls: "bg-[#7dd3fc]/15 text-[#7dd3fc]",
    },
  };
  const entry = map[status];
  if (!entry) return null;
  return (
    <span
      className={`ml-2 align-middle text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded-sm ${entry.cls}`}
    >
      {entry.label}
    </span>
  );
}

function OrderStatusPill({
  status,
  t,
}: {
  status: string;
  t: StaffTranslator;
}) {
  // Unknown statuses fall through to a neutral grey pill so the panel
  // never crashes if a new enum value lands.
  const map: Record<string, { label: string; cls: string }> = {
    pending_payment: {
      label: t("order_status_pending_payment"),
      cls: "bg-white/10 text-white/70",
    },
    paid: {
      label: t("order_status_paid"),
      cls: "bg-[#1f7a3a]/25 text-[#9ce0b3]",
    },
    preparing: {
      label: t("order_status_preparing"),
      cls: "bg-[#f6c453]/15 text-[#f6c453]",
    },
    ready: {
      label: t("order_status_ready"),
      cls: "bg-[#7dd3fc]/15 text-[#7dd3fc]",
    },
    served: {
      label: t("order_status_served"),
      cls: "bg-[#1f7a3a]/25 text-[#9ce0b3]",
    },
  };
  const entry = map[status] ?? {
    label: status,
    cls: "bg-white/10 text-white/60",
  };
  return (
    <span
      className={`text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded-sm ${entry.cls}`}
    >
      {entry.label}
    </span>
  );
}

function formatOrderTime(iso: string, locale: string): string {
  try {
    return new Intl.DateTimeFormat(locale === "en-US" ? "en-US" : "ro-RO", {
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return "";
  }
}
