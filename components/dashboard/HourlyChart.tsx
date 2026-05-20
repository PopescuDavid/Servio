"use client";

// Hour-of-day distribution for the selected sales window. Shows the
// owner WHEN orders land — the highest-impact operational signal we
// can derive from existing data. The peak hour is highlighted, gets
// its exact revenue printed above the bar, and hovering any other hour
// pops a styled tooltip with the exact figures.

import { useState } from "react";

import { formatBani } from "@/lib/menu/format";
import type { HourlyPoint } from "@/lib/dashboard/analytics";

type Props = {
  points: HourlyPoint[];
  days: number;
  currency?: string;
  locale?: string;
};

function hourLabel(h: number): string {
  return `${String(h).padStart(2, "0")}:00`;
}

const PLOT_HEIGHT_PX = 112;

export function HourlyChart({
  points,
  days,
  currency = "ron",
  locale = "ro-RO",
}: Props) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const totalRevenue = points.reduce((s, p) => s + p.revenueBani, 0);
  const totalOrders = points.reduce((s, p) => s + p.orderCount, 0);
  const isEmpty = totalRevenue === 0;
  const max = Math.max(...points.map((p) => p.revenueBani), 1);
  const peak = points.reduce(
    (best, p) => (p.revenueBani > best.revenueBani ? p : best),
    points[0]
  );

  return (
    <div className="bg-canvas border border-hairline rounded-md p-5 flex flex-col gap-3">
      <header className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <div>
          <h3 className="text-tagline font-display font-semibold">
            Ore de vârf
          </h3>
          <p className="text-fine text-ink-muted">
            {isEmpty
              ? `Distribuție pe ora zilei, ultimele ${days} zile.`
              : `Vârf la ${hourLabel(peak.hour)} — ${formatBani(peak.revenueBani, currency, locale)} (${peak.orderCount} ${peak.orderCount === 1 ? "comandă" : "comenzi"}).`}
          </p>
        </div>
        {isEmpty ? (
          <span className="text-fine text-ink-muted">
            Încă nu există comenzi în intervalul ales.
          </span>
        ) : (
          <span className="text-fine text-ink-muted tabular-nums">
            {totalOrders} comenzi · {formatBani(totalRevenue, currency, locale)}
          </span>
        )}
      </header>

      {/* Plot area + tooltip. items-stretch + a fixed height forces every
          column to claim the full track, so `height: X%` on the bar
          resolves against the track (not the bar's intrinsic height). */}
      <div
        className="relative"
        style={{ height: `${PLOT_HEIGHT_PX}px` }}
        onMouseLeave={() => setHoverIdx(null)}
      >
        <div className="flex items-stretch gap-[3px] h-full">
          {points.map((p, i) => {
            const h = isEmpty ? 0 : (p.revenueBani / max) * 100;
            const isPeak = !isEmpty && p.hour === peak.hour;
            const empty = p.revenueBani === 0;
            return (
              <button
                type="button"
                key={p.hour}
                onMouseEnter={() => setHoverIdx(i)}
                onFocus={() => setHoverIdx(i)}
                onBlur={() =>
                  setHoverIdx((cur) => (cur === i ? null : cur))
                }
                aria-label={`${hourLabel(p.hour)}: ${formatBani(p.revenueBani, currency, locale)}, ${p.orderCount} ${p.orderCount === 1 ? "comandă" : "comenzi"}`}
                className="flex-1 flex flex-col justify-end group focus-visible:outline-none cursor-default relative"
              >
                {/* Inline value label for the peak bar only — 24
                    simultaneous labels would be illegible. */}
                {isPeak ? (
                  <span
                    className="absolute left-1/2 -translate-x-1/2 text-fine tabular-nums font-semibold text-action whitespace-nowrap leading-none"
                    style={{ bottom: `calc(${h.toFixed(1)}% + 4px)` }}
                  >
                    {formatBani(p.revenueBani, currency, locale)}
                  </span>
                ) : null}
                <span
                  className={
                    "block w-full rounded-t-sm transition-colors " +
                    (empty
                      ? "bg-ink/10"
                      : isPeak
                        ? "bg-action"
                        : "bg-action/25 group-hover:bg-action/45")
                  }
                  style={{
                    height: empty
                      ? "2px"
                      : `max(${h.toFixed(1)}%, 3px)`,
                  }}
                />
              </button>
            );
          })}
        </div>

        {hoverIdx !== null
          ? (() => {
              const p = points[hoverIdx];
              const N = points.length;
              const leftPct = ((hoverIdx + 0.5) / N) * 100;
              const anchorLeft = hoverIdx <= 1;
              const anchorRight = hoverIdx >= N - 2;
              const xTransform = anchorLeft
                ? "translateX(0)"
                : anchorRight
                  ? "translateX(-100%)"
                  : "translateX(-50%)";
              // Anchor just above the bar's top so short bars don't push
              // the tooltip up to the chart title.
              const hPct = isEmpty ? 0 : (p.revenueBani / max) * 100;
              const isPeak = !isEmpty && p.hour === peak.hour;
              const gapPx = isPeak ? 22 : 8;
              return (
                <div
                  role="tooltip"
                  className="pointer-events-none absolute z-10 bg-ink text-canvas text-fine rounded-md px-2.5 py-1.5 whitespace-nowrap shadow-md"
                  style={{
                    left: `${leftPct}%`,
                    bottom: `${hPct}%`,
                    transform: xTransform,
                    marginBottom: `${gapPx}px`,
                  }}
                >
                  <div className="font-semibold">
                    {hourLabel(p.hour)}
                    {isPeak ? " · vârf" : ""}
                  </div>
                  <div className="tabular-nums opacity-90">
                    {formatBani(p.revenueBani, currency, locale)} ·{" "}
                    {p.orderCount}{" "}
                    {p.orderCount === 1 ? "comandă" : "comenzi"}
                  </div>
                </div>
              );
            })()
          : null}
      </div>

      {/* Hour axis — every 2nd hour by default plus always the peak so
          the owner can locate it without counting columns. The peak
          label is rendered in bold ink to mirror the bar's solid fill. */}
      <div className="flex items-start gap-[3px] text-fine text-ink-muted">
        {points.map((p) => {
          const isPeakHour = !isEmpty && p.hour === peak.hour;
          const show = p.hour % 2 === 0 || isPeakHour;
          return (
            <div
              key={`h-${p.hour}`}
              className={
                "flex-1 text-center tabular-nums leading-none " +
                (isPeakHour ? "text-ink font-semibold" : "")
              }
            >
              {show ? String(p.hour).padStart(2, "0") : ""}
            </div>
          );
        })}
      </div>
    </div>
  );
}
