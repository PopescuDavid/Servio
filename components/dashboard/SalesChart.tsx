"use client";

// Per-day bar chart for the dashboard's sales window.
//
// HTML/flex layout (not SVG): bars share the container width equally so
// nothing horizontally scrolls regardless of range. Each bar is an
// interactive button — hovering / focusing opens a styled tooltip with
// exact figures.
//
// Visual budget kept tight on purpose:
//   * Two bar states only (today vs everything else)
//   * Inline value labels only on the two bars an owner cares about
//     (today + best day) — every other bar's value lives in the tooltip.
//   * 3 Y-axis ticks (max, ~half, 0). Two soft gridlines.
//   * Date axis labels at a cadence that prevents overlap on the 90-day
//     view, while still always showing the first / last / today.

import { useState } from "react";

import { formatBani } from "@/lib/menu/format";
import type { DailyPoint } from "@/lib/dashboard/analytics";
import type { RangeDays } from "@/lib/dashboard/ranges";
import { DaysRangeSelector } from "./DaysRangeSelector";

type Props = {
  points: DailyPoint[];
  currency?: string;
  locale?: string;
  // Current range — used both for the heading and to highlight the selector.
  days: RangeDays;
};

// "245 RON" / "1,2k RON" — short enough for axis labels + inline pips.
function formatBaniCompact(bani: number, currency: string): string {
  const lei = bani / 100;
  const suffix = ` ${currency.toUpperCase()}`;
  if (lei >= 1000) {
    const k = lei / 1000;
    const text = k.toLocaleString("ro-RO", {
      maximumFractionDigits: k >= 10 ? 0 : 1,
    });
    return `${text}k${suffix}`;
  }
  return `${Math.round(lei).toLocaleString("ro-RO")}${suffix}`;
}

// "Nice" max so the top of the Y axis lands on a clean number.
function niceCeil(value: number): number {
  if (value <= 0) return 1;
  const exp = Math.floor(Math.log10(value));
  const base = Math.pow(10, exp);
  const norm = value / base;
  let step: number;
  if (norm <= 1) step = 1;
  else if (norm <= 2) step = 2;
  else if (norm <= 2.5) step = 2.5;
  else if (norm <= 5) step = 5;
  else step = 10;
  return step * base;
}

const PLOT_HEIGHT_PX = 220;

export function SalesChart({
  points,
  currency = "ron",
  locale = "ro-RO",
  days,
}: Props) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (points.length === 0) {
    return (
      <div className="bg-canvas border border-hairline rounded-md p-6 flex flex-wrap items-center justify-between gap-3">
        <p className="text-ink-muted text-caption">
          Nu există încă date de vânzări.
        </p>
        <DaysRangeSelector current={days} />
      </div>
    );
  }

  const N = points.length;
  const dataMax = Math.max(...points.map((p) => p.revenueBani), 1);
  const max = niceCeil(dataMax);
  const yMid = Math.round(max / 2);

  // getDailyRevenue seeds one bucket per day in the window sorted ASC, so
  // the last point is always today.
  const todayYmd = points[N - 1].day;

  const totalRevenue = points.reduce((s, p) => s + p.revenueBani, 0);
  const totalOrders = points.reduce((s, p) => s + p.orderCount, 0);
  const isEmpty = totalRevenue === 0;

  const bestDay = isEmpty
    ? null
    : points.reduce((best, p) =>
        p.revenueBani > best.revenueBani ? p : best
      );
  const avgPerDay = isEmpty ? 0 : Math.round(totalRevenue / N);
  const activeDays = points.filter((p) => p.revenueBani > 0).length;

  // YYYY-MM-DD → Date in UTC. Keeps weekday calc deterministic.
  const parseDay = (ymd: string) => {
    const [y, m, d] = ymd.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, d));
  };

  const dateShort = (ymd: string) =>
    new Intl.DateTimeFormat(locale, {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    }).format(parseDay(ymd));

  const dateFull = (ymd: string) =>
    new Intl.DateTimeFormat(locale, {
      day: "numeric",
      month: "long",
      timeZone: "UTC",
    }).format(parseDay(ymd));

  const dateNumeric = (ymd: string) =>
    new Intl.DateTimeFormat(locale, {
      day: "numeric",
      timeZone: "UTC",
    }).format(parseDay(ymd));

  const weekdayNarrow = (ymd: string) =>
    new Intl.DateTimeFormat(locale, {
      weekday: "narrow",
      timeZone: "UTC",
    }).format(parseDay(ymd));

  // Cadence picked so visible labels stay roughly ≥45px apart on a
  // typical 800px container (the dashboard's natural width). The 90-day
  // view ends up showing ~9-10 dated ticks instead of 90 overlapping ones.
  const labelEvery =
    N <= 7
      ? 1
      : N <= 14
        ? 2
        : N <= 30
          ? 3
          : N <= 45
            ? 5
            : N <= 60
              ? 7
              : 10;
  // Weekdays only when there's space — anything beyond 14 bars and the
  // single-letter weekday under each date becomes visual hash.
  const showWeekday = N <= 14;
  const useShortDate = N <= 14;

  // Bar gap shrinks as N grows so neighbouring days don't merge visually
  // even when each slot is only ~10px wide.
  const barGapPx = N <= 14 ? 4 : N <= 30 ? 3 : N <= 60 ? 2 : 1;
  // Bar width relative to its flex slot — narrower on dense ranges so
  // there's visible whitespace between days even when the chart is wide.
  const barWidthPct = N <= 14 ? 70 : N <= 30 ? 65 : N <= 60 ? 60 : 70;

  return (
    <div className="bg-canvas border border-hairline rounded-md p-5 flex flex-col gap-3">
      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div>
          <h3 className="text-tagline font-display font-semibold">
            Vânzări — ultimele {N} zile
          </h3>
          <p className="text-fine text-ink-muted">
            Total: {formatBani(totalRevenue, currency, locale)} ·{" "}
            {totalOrders} comenzi
            {!isEmpty ? (
              <>
                {" "}
                · medie{" "}
                <span className="text-ink">
                  {formatBani(avgPerDay, currency, locale)}
                </span>{" "}
                / zi
              </>
            ) : (
              " — încă nimic plătit."
            )}
          </p>
        </div>
        <DaysRangeSelector current={days} />
      </header>

      <div className="flex items-stretch gap-2">
        {/* Y-axis labels — three ticks (top / mid / 0) keeps the gutter
            uncluttered while still letting the owner estimate bar heights.
            Pinned outside the plot so they never move when bars change. */}
        <div
          className="relative w-12 shrink-0 text-fine text-ink-muted tabular-nums"
          style={{ height: `${PLOT_HEIGHT_PX}px` }}
          aria-hidden
        >
          <span
            className="absolute right-0 leading-none"
            style={{ top: "0%", transform: "translateY(-50%)" }}
          >
            {formatBaniCompact(max, currency)}
          </span>
          <span
            className="absolute right-0 leading-none"
            style={{ top: "50%", transform: "translateY(-50%)" }}
          >
            {formatBaniCompact(yMid, currency)}
          </span>
          <span
            className="absolute right-0 leading-none"
            style={{ top: "100%", transform: "translateY(-50%)" }}
          >
            0
          </span>
        </div>

        {/* Plot column. min-w-0 lets the flex child shrink below its
            content's preferred size so bars share width evenly. */}
        <div className="flex-1 min-w-0">
          <div
            className="relative"
            style={{ height: `${PLOT_HEIGHT_PX}px` }}
            onMouseLeave={() => setHoverIdx(null)}
          >
            {/* Gridlines: midline (light) + baseline (slightly darker). */}
            <div
              aria-hidden
              className="absolute left-0 right-0 border-t border-ink/[0.06]"
              style={{ top: "50%" }}
            />
            <div
              aria-hidden
              className="absolute left-0 right-0 border-t border-ink/15"
              style={{ top: "100%" }}
            />

            {/* Average line. */}
            {!isEmpty && avgPerDay > 0 ? (
              <div
                aria-hidden
                className="absolute left-0 right-0 border-t border-dashed border-action/55"
                style={{
                  bottom: `calc(${(avgPerDay / max) * 100}% - 1px)`,
                }}
              />
            ) : null}

            {/* Bars row. flex-1 on each button shares the row evenly;
                the bar inside takes a percentage of that slot so dense
                ranges still have whitespace between days. */}
            <div
              className="absolute inset-0 flex items-end"
              style={{ gap: `${barGapPx}px` }}
            >
              {points.map((p, i) => {
                const isToday = p.day === todayYmd;
                const isBest = bestDay !== null && p.day === bestDay.day;
                const empty = p.revenueBani === 0;
                const hPct = empty ? 0 : (p.revenueBani / max) * 100;

                const showInlineLabel =
                  (isToday || isBest) && p.revenueBani > 0;

                return (
                  <button
                    type="button"
                    key={p.day}
                    onMouseEnter={() => setHoverIdx(i)}
                    onFocus={() => setHoverIdx(i)}
                    onBlur={() =>
                      setHoverIdx((cur) => (cur === i ? null : cur))
                    }
                    aria-label={`${dateFull(p.day)}: ${formatBani(p.revenueBani, currency, locale)}, ${p.orderCount} ${p.orderCount === 1 ? "comandă" : "comenzi"}`}
                    className="flex-1 h-full flex items-end justify-center group focus-visible:outline-none cursor-default relative"
                  >
                    {showInlineLabel ? (
                      <span
                        className={
                          "absolute left-1/2 -translate-x-1/2 text-fine tabular-nums whitespace-nowrap leading-none " +
                          (isToday
                            ? "text-action font-bold"
                            : "text-ink-80 font-semibold")
                        }
                        style={{
                          bottom: `calc(${hPct}% + 4px)`,
                        }}
                      >
                        {formatBaniCompact(p.revenueBani, currency)}
                      </span>
                    ) : null}
                    <span
                      className={
                        "block rounded-t-sm transition-colors " +
                        (empty
                          ? "bg-ink/10"
                          : isToday
                            ? "bg-action group-hover:bg-action"
                            : "bg-action/30 group-hover:bg-action/55")
                      }
                      style={{
                        width: `${barWidthPct}%`,
                        height: empty
                          ? "2px"
                          : `max(${hPct.toFixed(1)}%, 3px)`,
                      }}
                    />
                  </button>
                );
              })}
            </div>

            {/* Tooltip — anchored just above the hovered bar's top edge
                (not the top of the plot area), so on short bars it sits
                inside the chart instead of floating up by the title. */}
            {hoverIdx !== null
              ? (() => {
                  const p = points[hoverIdx];
                  const leftPct = ((hoverIdx + 0.5) / N) * 100;
                  const anchorLeft = hoverIdx <= 1;
                  const anchorRight = hoverIdx >= N - 2;
                  const xTransform = anchorLeft
                    ? "translateX(0)"
                    : anchorRight
                      ? "translateX(-100%)"
                      : "translateX(-50%)";
                  // hPct in % of plot height (0..100). For empty bars
                  // the value is 0 → tooltip sits at the baseline. The
                  // inline value labels on today/best are above this,
                  // so we lift the tooltip a touch extra when they'd
                  // collide.
                  const hPct = (p.revenueBani / max) * 100;
                  const isToday = p.day === todayYmd;
                  const isBest = bestDay !== null && p.day === bestDay.day;
                  const hasInlineLabel =
                    (isToday || isBest) && p.revenueBani > 0;
                  const gapPx = hasInlineLabel ? 22 : 8;
                  const tag = (() => {
                    if (isToday) return " · azi";
                    if (isBest) return " · cea mai bună zi";
                    return "";
                  })();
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
                        {dateFull(p.day)}
                        {tag}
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

          {/* X-axis. Reuses the same flex layout + gap as the bars so
              ticks line up directly under their columns. */}
          <div
            className="flex items-start mt-2"
            style={{ gap: `${barGapPx}px` }}
          >
            {points.map((p, i) => {
              const isToday = p.day === todayYmd;
              const show =
                isToday || i === 0 || i === N - 1 || i % labelEvery === 0;
              const label = useShortDate
                ? dateShort(p.day)
                : dateNumeric(p.day);
              return (
                <div
                  key={`l-${p.day}`}
                  className="flex-1 min-w-0 text-center leading-tight"
                >
                  {show ? (
                    <>
                      <div
                        className={
                          "text-fine tabular-nums truncate " +
                          (isToday
                            ? "text-ink font-semibold"
                            : "text-ink-muted")
                        }
                      >
                        {label}
                      </div>
                      {showWeekday ? (
                        <div
                          className="text-ink-muted opacity-75 leading-none mt-0.5"
                          style={{ fontSize: "9px" }}
                        >
                          {weekdayNarrow(p.day)}
                        </div>
                      ) : null}
                    </>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Numerical anchors — answer the questions a glance at the chart
          can't ("which day was best in this window?", "how many days had
          sales?"). The chart itself stays sparse on purpose. */}
      {!isEmpty ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-divider">
          <Stat label="Cea mai bună zi">
            {bestDay ? (
              <>
                {dateShort(bestDay.day)} ·{" "}
                <span className="text-ink font-semibold tabular-nums">
                  {formatBani(bestDay.revenueBani, currency, locale)}
                </span>
              </>
            ) : (
              "—"
            )}
          </Stat>
          <Stat label="Medie pe zi">
            <span className="text-ink font-semibold tabular-nums">
              {formatBani(avgPerDay, currency, locale)}
            </span>
          </Stat>
          <Stat label="Zile cu vânzări">
            <span className="text-ink font-semibold tabular-nums">
              {activeDays} / {N}
            </span>
          </Stat>
        </div>
      ) : null}
    </div>
  );
}

function Stat({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-fine uppercase tracking-wider text-ink-muted">
        {label}
      </span>
      <span className="text-caption text-ink-80">{children}</span>
    </div>
  );
}
