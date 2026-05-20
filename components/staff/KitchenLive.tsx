"use client";

// Single-station prep board — used by both /dashboard/kitchen and
// /dashboard/bar. The two stations live behind separate routes so cooks
// never see bar tickets and bartenders never see kitchen tickets (per
// product spec — strict separation).
//
// Design goal: minimum cognitive load. One card per ticket. One big
// GATA button. A clock. A list of what to prepare.
//
// Realtime: subscribes to `order_items` for this restaurant — every
// insert / update / delete triggers a router.refresh() so the
// server-rendered ticket list stays authoritative.
//
// When the cook/bartender taps GATA we call markOrderReadyAtStation,
// which:
//   1. flips every active line at this station to `ready`
//   2. if that closes the LAST station for the order, raises an
//      `order_ready` notification + push so the waiter gets pinged.

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2 } from "lucide-react";

import { createClient } from "@/lib/supabase/browser";
import { markOrderReadyAtStation } from "@/lib/orders/kitchen-actions";
import type { KitchenTicket } from "@/lib/orders/kitchen";
import {
  staffTranslator,
  isStaffEnLocale,
  type StaffTranslator,
} from "@/lib/staff/i18n";

type Station = "kitchen" | "bar";

type Props = {
  restaurantId: string;
  station: Station;
  initialTickets: KitchenTicket[];
  currency: string;
  locale: string;
  // Optional. When provided, renders into the header right beside the
  // active-orders count so cooks / bartenders can flip RO ⇄ EN
  // without having to detour through /dashboard/floor.
  languageToggle?: React.ReactNode;
};

// Module-scope singleton so we don't churn AudioContexts on every chime.
// Browsers force a freshly-created AudioContext into the `suspended` state
// until the page has received a real user gesture. We can't legally
// bypass that — so instead of asking the cook to tap a "Sunet" button,
// we attach a one-shot resume to ANY first interaction with the document
// (pointerdown / touchstart / keydown). After that the chime plays
// automatically on every new order for the rest of the session.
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

// Wire up first-gesture audio unlock. Called once per mount; the gesture
// listeners self-remove the moment any of them fires. Also attempts an
// immediate resume() — that succeeds when the browser has already granted
// autoplay to this origin (e.g. the cook reloaded the page).
function armAudioUnlock(): () => void {
  const ctx = getAudioCtx();
  if (!ctx) return () => {};
  if (ctx.state !== "suspended") return () => {};

  // Best-effort optimistic resume. Browsers that require a gesture will
  // just leave the state as `suspended` and we fall through to the
  // listener-based unlock below.
  ctx.resume().catch(() => {});

  const unlock = () => {
    ctx.resume().catch(() => {});
    cleanup();
  };
  const cleanup = () => {
    document.removeEventListener("pointerdown", unlock);
    document.removeEventListener("touchstart", unlock);
    document.removeEventListener("keydown", unlock);
  };
  // `passive: true` keeps these from blocking scroll/touch behaviour.
  document.addEventListener("pointerdown", unlock, { passive: true });
  document.addEventListener("touchstart", unlock, { passive: true });
  document.addEventListener("keydown", unlock, { passive: true });
  return cleanup;
}

function playChime() {
  const ctx = getAudioCtx();
  if (!ctx) return;
  // If the context is still suspended (audio not yet enabled by user),
  // bail silently — the resume() must come from a user-gesture handler.
  if (ctx.state === "suspended") return;
  try {
    // Two-note ascending pattern — louder and more distinctive than the
    // floor chime, since kitchens have ambient noise from extractors,
    // fridges, talking, etc.
    const t0 = ctx.currentTime;
    const beep = (start: number, freq: number, dur: number, peak: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(peak, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    };
    beep(t0, 880, 0.22, 0.4);
    beep(t0 + 0.26, 1175, 0.28, 0.42);
  } catch {
    // Defensive — AudioContext can throw on rare Safari builds.
  }
}

function vibrate() {
  if (typeof navigator !== "undefined" && navigator.vibrate) {
    try {
      navigator.vibrate([180, 80, 180]);
    } catch {
      // Some Safari builds throw; not critical.
    }
  }
}

export function KitchenLive({
  restaurantId,
  station,
  initialTickets,
  currency,
  locale,
  languageToggle,
}: Props) {
  const router = useRouter();
  const t = useMemo(() => staffTranslator(locale), [locale]);
  const isEn = isStaffEnLocale(locale);
  const [tickets, setTickets] = useState(initialTickets);
  // `null` during SSR + initial hydration so the elapsed-time label doesn't
  // produce different text on server vs client (server renders `0:31`,
  // client hydrates one second later with `0:32` → React hydration error).
  // The useEffect below sets it on mount and ticks every second.
  const [now, setNow] = useState<number | null>(null);

  // Track order IDs we've already chimed on so realtime echoes don't
  // re-ping the prep station on every status update.
  const knownIdsRef = useRef<Set<string>>(
    new Set(initialTickets.map((t) => t.orderId))
  );

  useEffect(() => {
    setTickets(initialTickets);
    const next = new Set(initialTickets.map((t) => t.orderId));
    for (const id of next) {
      if (!knownIdsRef.current.has(id)) {
        playChime();
        vibrate();
        break;
      }
    }
    knownIdsRef.current = next;
  }, [initialTickets]);

  useEffect(() => {
    setNow(Date.now()); // first paint on client only
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  // Arm audio unlock on mount. After the first user interaction anywhere
  // on the document the AudioContext resumes and subsequent chimes play
  // without further intervention.
  useEffect(() => armAudioUnlock(), []);

  useEffect(() => {
    const supabase = createClient();
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let cancelled = false;
    // Realtime sometimes silently stops delivering events in dev (Fast Refresh
    // leaves orphaned websockets) or in prod (transient network blips). A
    // visibility-aware poll guarantees the kitchen board never appears frozen
    // for more than ~10s even when the websocket is dead. When realtime
    // works, the poll is a no-op refresh of already-fresh data.
    let realtimeOk = false;
    const pollId = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      // Only poll when we don't trust realtime — if SUBSCRIBED we don't
      // hammer the server for nothing.
      if (!realtimeOk) router.refresh();
    }, 10000);

    (async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (cancelled) return;
      if (session?.access_token) {
        supabase.realtime.setAuth(session.access_token);
      }

      channel = supabase
        .channel(`kds:${station}:${restaurantId}`)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "order_items",
            filter: `restaurant_id=eq.${restaurantId}`,
          },
          () => router.refresh()
        )
        .subscribe((status) => {
          realtimeOk = status === "SUBSCRIBED";
          if (process.env.NODE_ENV !== "production") {
            // eslint-disable-next-line no-console
            console.log("[kds realtime]", station, status);
          }
        });
    })();

    return () => {
      cancelled = true;
      window.clearInterval(pollId);
      if (channel) supabase.removeChannel(channel);
    };
  }, [restaurantId, station, router]);

  const stationLabel =
    station === "bar" ? t("kds_station_bar") : t("kds_station_kitchen");

  return (
    <div className="flex flex-col gap-6">
      <header className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <p className="text-fine uppercase tracking-wider text-ink-muted">
            {t("kds_prep_eyebrow")}
          </p>
          <h2 className="mt-0.5">{stationLabel}</h2>
        </div>
        <div className="flex items-center gap-3">
          {languageToggle ?? null}
          <span className="text-caption text-ink-muted">
            {t("kds_active_orders", { n: tickets.length })}
          </span>
        </div>
      </header>

      {tickets.length === 0 ? (
        <div className="bg-white border border-hairline rounded-lg p-10 text-center">
          <p className="text-body text-ink-80">{t("kds_none_active_title")}</p>
          <p className="text-fine text-ink-muted mt-1">
            {t("kds_none_active_hint", { m: stationLabel.toLowerCase() })}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {tickets.map((ticket) => (
            <TicketCard
              key={ticket.orderId}
              ticket={ticket}
              station={station}
              nowMs={now}
              currency={currency}
              locale={locale}
              t={t}
              isEn={isEn}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function TicketCard({
  ticket,
  station,
  nowMs,
  currency,
  locale,
  t,
  isEn,
}: {
  ticket: KitchenTicket;
  station: Station;
  // null during SSR + first hydration paint — see comment on KitchenLive's
  // `now` state. We render an empty placeholder until the client kicks in.
  nowMs: number | null;
  currency: string;
  locale: string;
  t: StaffTranslator;
  isEn: boolean;
}) {
  const [busy, startTransition] = useTransition();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Only this station's lines are on the card. The data layer already
  // filtered by station, but defending against an upstream change is
  // cheap and keeps the UI honest.
  const lines = ticket.lines.filter((l) => l.station === station);

  const elapsed =
    nowMs === null
      ? 0
      : Math.max(
          0,
          Math.floor((nowMs - new Date(ticket.createdAt).getTime()) / 1000)
        );
  const mm = Math.floor(elapsed / 60);
  const ss = elapsed % 60;
  // ` ` (non-breaking space) reserves visual width during SSR so the
  // layout doesn't reflow when the real time pops in on hydration.
  const elapsedLabel =
    nowMs === null ? " " : `${mm}:${ss.toString().padStart(2, "0")}`;

  // Urgent threshold mirrors the waiter card: the same animation +
  // tonal red so kitchen and floor read consistently when a ticket goes
  // stale.
  const isUrgent = elapsed >= 12 * 60;
  const tone = isUrgent
    ? "border-[#b8331d] bg-[#fff1ec] animate-pulse-soft"
    : elapsed >= 8 * 60
      ? "border-[#d99100] bg-[#fff7e3]"
      : "border-hairline bg-white";

  const timeColor =
    elapsed >= 12 * 60
      ? "text-[#b8331d]"
      : elapsed >= 8 * 60
        ? "text-[#a06800]"
        : "text-ink";

  const totalQty = lines.reduce((acc, l) => acc + l.quantity, 0);

  const submit = () => {
    setErrorMsg(null);
    const fd = new FormData();
    fd.append("orderId", ticket.orderId);
    // Sent for owner/manager whose role doesn't lock the station.
    // Ignored server-side when the caller's role already forces one.
    fd.append("station", station);
    startTransition(async () => {
      const r = await markOrderReadyAtStation(fd);
      if (!r.ok) setErrorMsg(r.error);
    });
  };

  if (lines.length === 0) return null;

  return (
    <article className={`rounded-lg border-2 flex flex-col ${tone}`}>
      <header className="px-4 pt-4 pb-3 flex items-baseline justify-between gap-3 border-b border-hairline">
        <div className="min-w-0 flex items-baseline gap-2 flex-wrap">
          <h3 className="text-tagline font-display font-semibold leading-none">
            {t("table")} {ticket.tableCode}
          </h3>
          {ticket.tableLabel ? (
            <span className="text-caption text-ink-muted truncate">
              · {ticket.tableLabel}
            </span>
          ) : null}
        </div>
        <span
          className={`text-tagline font-display font-semibold tabular-nums leading-none ${timeColor}`}
        >
          {elapsedLabel}
        </span>
      </header>

      <ul className="px-4 py-3 flex flex-col gap-2.5">
        {lines.map((l) => (
          // items-baseline aligns the "1×" text baseline with the first
          // line of the name. The qty is rendered at text-lead (28px) and
          // the name at text-body (17px); without baseline alignment the
          // qty's taller line-box pushes it above the name. The selections
          // sub-line below the name stays naturally indented under it.
          <li key={l.id} className="flex items-baseline gap-3">
            <span className="shrink-0 text-lead font-display font-semibold tabular-nums text-ink min-w-[2ch] leading-none">
              {l.quantity}×
            </span>
            <div className="flex-1 min-w-0">
              <p className="text-body text-ink leading-tight">
                {isEn && l.nameEn ? l.nameEn : l.name}
              </p>
              {l.selections.length > 0 ? (
                <p className="text-fine text-ink-80 mt-0.5">
                  {l.selections
                    .map((s) => `${s.groupName}: ${s.choiceLabel}`)
                    .join(" · ")}
                </p>
              ) : null}
            </div>
          </li>
        ))}
      </ul>

      {ticket.notes ? (
        <div className="mx-4 mb-3 text-fine text-ink-80 bg-canvas border border-hairline rounded-md p-2">
          <span className="font-medium">{t("kds_note_label")}</span>{" "}
          {ticket.notes}
        </div>
      ) : null}

      <div className="px-4 pb-3 flex items-center justify-between gap-2 text-fine text-ink-muted border-t border-hairline pt-2.5">
        <span>{t("kds_items_count", { n: totalQty })}</span>
        <span className="tabular-nums">
          {(ticket.totalBani / 100).toLocaleString(locale, {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}{" "}
          {currency.toUpperCase()}
        </span>
      </div>

      {errorMsg ? (
        <p className="px-4 pb-2 text-fine text-[#b8331d]">{errorMsg}</p>
      ) : null}

      <button
        type="button"
        disabled={busy}
        onClick={submit}
        className="m-3 mt-0 h-14 rounded-md bg-[#1f7a3a] hover:bg-[#1a6831] text-white text-lead font-display font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60 active:scale-[0.99] transition-transform"
      >
        <CheckCircle2 size={22} strokeWidth={2} />
        {busy ? t("kds_sending") : t("kds_ready_button")}
      </button>
    </article>
  );
}
