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
  CircleCheck,
  Hand,
  Receipt,
  UtensilsCrossed,
  Users,
} from "lucide-react";

import { createClient } from "@/lib/supabase/browser";
import {
  claimNotification,
  resolveNotification,
} from "@/lib/staff/actions";
import type {
  StaffNotification,
  StaffTable,
} from "@/lib/staff/notifications";

type Props = {
  restaurantId: string;
  initialNotifications: StaffNotification[];
  initialTables: StaffTable[];
};

// Pleasant chime synthesized on the fly — no asset bundle, no 404s.
function playChime() {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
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

export function FloorLive({
  restaurantId,
  initialNotifications,
  initialTables,
}: Props) {
  const router = useRouter();
  const [notifications, setNotifications] = useState(initialNotifications);
  const [tables] = useState(initialTables);
  const [now, setNow] = useState(() => Date.now());

  // Keep a ref to the latest known notification IDs so the realtime handler
  // can decide whether an event is genuinely new (vs an echo of our own
  // optimistic insert).
  const knownIds = useRef(new Set(initialNotifications.map((n) => n.id)));

  // Update notifications when the server re-fetches (router.refresh).
  useEffect(() => {
    setNotifications(initialNotifications);
    knownIds.current = new Set(initialNotifications.map((n) => n.id));
  }, [initialNotifications]);

  // Tick once a second so the relative-time labels stay fresh.
  useEffect(() => {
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
          (payload) => {
            if (payload.eventType === "INSERT") {
              const row = payload.new as { id?: string };
              if (!row.id) return;
              if (!knownIds.current.has(row.id)) {
                knownIds.current.add(row.id);
                playChime();
                vibrate();
              }
            }
            // For all event types, let the server re-fetch authoritative state.
            router.refresh();
          }
        )
        .subscribe((status) => {
          if (status !== "SUBSCRIBED" && process.env.NODE_ENV !== "production") {
            // eslint-disable-next-line no-console
            console.warn("[floor realtime] channel status:", status);
          }
        });
    })();

    return () => {
      cancelled = true;
      if (channel) {
        const supabase = createClient();
        supabase.removeChannel(channel);
      }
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

  return (
    <div className="flex-1 flex flex-col gap-6 px-4 sm:px-6 py-5">
      <NotificationFeed
        notifications={notifications}
        nowMs={now}
        onChanged={() => router.refresh()}
      />

      <section>
        <h3 className="text-fine uppercase tracking-wider text-white/50 mb-3">
          Plan de sală
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {tables.length === 0 ? (
            <p className="text-caption text-white/50 col-span-full">
              Nu există încă mese configurate.
            </p>
          ) : null}
          {tables.map((t) => {
            const alert = pendingTables.get(t.id);
            return (
              <TableTile
                key={t.id}
                table={t}
                alerting={!!alert}
              />
            );
          })}
        </div>
      </section>
    </div>
  );
}

// -----------------------------------------------------------------

function NotificationFeed({
  notifications,
  nowMs,
  onChanged,
}: {
  notifications: StaffNotification[];
  nowMs: number;
  onChanged: () => void;
}) {
  if (notifications.length === 0) {
    return (
      <section className="bg-white/5 border border-white/10 rounded-lg p-8 text-center">
        <p className="text-body text-white/70">
          Nicio cerere activă. Totul e sub control.
        </p>
        <p className="text-fine text-white/40 mt-1">
          Vei primi notificare aici și pe telefon când o masă cere ceva.
        </p>
      </section>
    );
  }

  // Pending first, then claimed.
  const sorted = [...notifications].sort((a, b) => {
    if (a.status === b.status) {
      return a.createdAt < b.createdAt ? -1 : 1;
    }
    return a.status === "pending" ? -1 : 1;
  });

  return (
    <section>
      <h3 className="text-fine uppercase tracking-wider text-white/50 mb-3">
        Cereri active ({notifications.length})
      </h3>
      <div className="flex flex-col gap-3">
        {sorted.map((n) => (
          <NotificationCard
            key={n.id}
            notification={n}
            nowMs={nowMs}
            onChanged={onChanged}
          />
        ))}
      </div>
    </section>
  );
}

function NotificationCard({
  notification: n,
  nowMs,
  onChanged,
}: {
  notification: StaffNotification;
  nowMs: number;
  onChanged: () => void;
}) {
  const [busy, startTransition] = useTransition();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const elapsed = Math.max(
    0,
    Math.floor((nowMs - new Date(n.createdAt).getTime()) / 1000)
  );
  const minutes = Math.floor(elapsed / 60);
  const seconds = elapsed % 60;
  const elapsedLabel = `${minutes}:${seconds.toString().padStart(2, "0")}`;

  const isPending = n.status === "pending";
  const isUrgent = isPending && elapsed > 120;
  const isOrder = n.type === "order_placed";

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
        if (!r.ok) setErrorMsg(r.error ?? "Eroare.");
        onChanged();
      } catch {
        setErrorMsg("Eroare. Încearcă din nou.");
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
        setErrorMsg("Eroare. Încearcă din nou.");
      }
    });
  };

  return (
    <article
      className={`rounded-lg p-4 border transition-colors ${
        isUrgent
          ? "bg-[#3a1a14] border-[#b8331d]/60 animate-pulse-soft"
          : isPending
            ? "bg-white/[0.06] border-white/15"
            : "bg-white/[0.03] border-white/10"
      }`}
    >
      <div className="flex items-start gap-3">
        <div
          className={`shrink-0 size-11 rounded-md flex items-center justify-center ${
            isPending
              ? isOrder
                ? "bg-[#f6c453]/25 text-[#f6c453]"
                : "bg-action/20 text-action-on-dark"
              : "bg-white/10 text-white/60"
          }`}
        >
          {isOrder ? (
            <UtensilsCrossed size={20} strokeWidth={1.75} />
          ) : (
            <Receipt size={20} strokeWidth={1.75} />
          )}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-baseline gap-2 flex-wrap">
            <h4 className="text-body font-semibold">
              Masa {n.tableCode}
              {n.tableLabel ? (
                <span className="text-white/50 font-normal ml-2">
                  · {n.tableLabel}
                </span>
              ) : null}
            </h4>
            <span
              className={`text-fine tabular-nums ${
                isUrgent ? "text-[#ff8a72]" : "text-white/50"
              }`}
            >
              {elapsedLabel}
            </span>
          </div>

          <p className="text-caption text-white/70 mt-0.5">
            {isOrder ? (
              <>
                <span className="font-medium text-white">Comandă nouă</span>
                {total != null ? (
                  <>
                    {" · "}
                    {(total / 100).toLocaleString("ro-RO", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}{" "}
                    lei
                  </>
                ) : null}
                {itemCount != null ? (
                  <>
                    {" · "}
                    {itemCount} {itemCount === 1 ? "articol" : "articole"}
                  </>
                ) : null}
                {kitchenCount != null && barCount != null && (kitchenCount > 0 || barCount > 0) ? (
                  <span className="text-white/50">
                    {" "}
                    ({kitchenCount > 0 ? `${kitchenCount} bucătărie` : ""}
                    {kitchenCount > 0 && barCount > 0 ? " · " : ""}
                    {barCount > 0 ? `${barCount} bar` : ""})
                  </span>
                ) : null}
              </>
            ) : total != null ? (
              <>
                {(total / 100).toLocaleString("ro-RO", {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}{" "}
                lei
                {paymentMethod ? ` · ${paymentMethod === "card" ? "card" : "cash"}` : ""}
              </>
            ) : (
              <>Cere nota</>
            )}
            {note ? <span className="text-white/50"> · „{note}"</span> : null}
          </p>

          {n.status === "claimed" ? (
            <p className="text-fine text-action-on-dark mt-1">
              Preluat (#{n.claimedByEmail})
            </p>
          ) : null}

          {errorMsg ? (
            <p className="text-fine text-[#ff8a72] mt-1">{errorMsg}</p>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap gap-2 mt-3">
        {isPending ? (
          <button
            type="button"
            disabled={busy}
            onClick={claim}
            className="inline-flex items-center gap-1.5 h-10 px-4 rounded-pill bg-action text-white text-caption font-medium disabled:opacity-60"
          >
            <Hand size={15} strokeWidth={1.75} />
            Preiau
          </button>
        ) : null}
        <button
          type="button"
          disabled={busy}
          onClick={resolve}
          className="inline-flex items-center gap-1.5 h-10 px-4 rounded-pill bg-white/10 text-white text-caption font-medium hover:bg-white/15 disabled:opacity-60"
        >
          <CircleCheck size={15} strokeWidth={1.75} />
          {isOrder ? "Servit" : "Plată finalizată"}
        </button>
      </div>
    </article>
  );
}

// -----------------------------------------------------------------

function TableTile({
  table,
  alerting,
}: {
  table: StaffTable;
  alerting: boolean;
}) {
  return (
    <div
      className={`rounded-md p-3 min-h-[88px] flex flex-col justify-between border transition-colors ${
        alerting
          ? "bg-[#3a1a14] border-[#b8331d]/70"
          : "bg-white/[0.04] border-white/10"
      }`}
    >
      <div className="flex items-start justify-between gap-1">
        <span className="text-tagline font-display font-semibold tracking-tight">
          {table.code}
        </span>
        {alerting ? (
          <span className="inline-block size-2 rounded-full bg-[#ff8a72] animate-ping-slow" />
        ) : null}
      </div>
      <div className="flex items-center gap-1.5 text-fine text-white/50">
        <Users size={12} strokeWidth={1.75} />
        {table.seats}
      </div>
    </div>
  );
}
