// Per-day SVG bar chart for the dashboard's sales window. No charting
// library — keeps the dependency footprint zero and the component
// server-renderable.
//
// Why bars instead of a line: the old line chart with first/mid/last
// labels left owners squinting to figure out which dot was "today" or
// "Friday last week". Bars give a clear "what happened on which day"
// read, plus per-day labels, weekday hints under each label (for ≤30
// day ranges), a dashed average line, and per-bar SVG tooltips with the
// exact figures.
//
// Scales to container width through `preserveAspectRatio="none"`; a
// dynamic min-width keeps each bar at least ~6px wide on phones so the
// 90-day view doesn't compress into a smear (horizontal scroll on
// mobile is the trade-off).

import { formatBani } from "@/lib/menu/format";
import type { DailyPoint, RangeDays } from "@/lib/dashboard/analytics";
import { DaysRangeSelector } from "./DaysRangeSelector";

type Props = {
  points: DailyPoint[];
  currency?: string;
  locale?: string;
  // Current range — used both for the heading and to highlight the selector.
  days: RangeDays;
};

const W = 800;
const H = 240;
const PAD_X = 24;
const PAD_TOP = 18;
const PAD_BOT = 48;

export function SalesChart({
  points,
  currency = "ron",
  locale = "ro-RO",
  days,
}: Props) {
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
  const innerW = W - PAD_X * 2;
  const innerH = H - PAD_TOP - PAD_BOT;
  const slot = innerW / N;
  // Slightly narrower bars on dense ranges so neighbouring days don't
  // look glued together.
  const barWidthRatio = N <= 14 ? 0.68 : N <= 30 ? 0.58 : 0.52;
  const barW = slot * barWidthRatio;
  const barOffset = (slot - barW) / 2;

  const max = Math.max(...points.map((p) => p.revenueBani), 1);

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

  // YYYY-MM-DD → Date. UTC anchor + UTC formatting keeps weekdays
  // deterministic regardless of the server's wall clock timezone.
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

  // Label cadence kept loose enough to avoid overlap on the densest
  // (90-day) range while still showing every day on the short ones.
  const labelEvery = N <= 14 ? 1 : N <= 30 ? 2 : N <= 60 ? 5 : 7;
  const showWeekday = N <= 30;
  const useShortDate = N <= 14;

  // Bar minimum so individual bars stay visible on phones. 8px per day
  // means 14 days = 112px (comfortable), 90 days = 720px (horizontal
  // scroll on small phones, acceptable trade for clarity).
  const minWidthPx = Math.max(600, N * 8);

  const avgY =
    isEmpty ? 0 : PAD_TOP + innerH - (avgPerDay / max) * innerH;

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
            {isEmpty ? " — încă nimic plătit." : ""}
          </p>
        </div>
        <DaysRangeSelector current={days} />
      </header>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          role="img"
          aria-label="Grafic vânzări zilnice"
          className="w-full h-[240px] block"
          style={{ minWidth: `${minWidthPx}px` }}
        >
          {/* Baseline */}
          <line
            x1={PAD_X}
            x2={W - PAD_X}
            y1={PAD_TOP + innerH}
            y2={PAD_TOP + innerH}
            stroke="#e0e0e0"
            strokeWidth={1}
          />

          {/* Average line — dashed, subtle. The footer Stats already
              spell out the numeric value, so we don't label it on-chart. */}
          {!isEmpty && avgPerDay > 0 ? (
            <line
              x1={PAD_X}
              x2={W - PAD_X}
              y1={avgY}
              y2={avgY}
              stroke="#0066cc"
              strokeWidth={1}
              strokeDasharray="3 5"
              opacity={0.4}
            />
          ) : null}

          {/* Bars */}
          {points.map((p, i) => {
            const x = PAD_X + i * slot + barOffset;
            const isToday = p.day === todayYmd;
            const isBest = bestDay !== null && p.day === bestDay.day;
            const empty = p.revenueBani === 0;

            // Empty days get a 2px stub at the baseline so the day still
            // registers visually instead of vanishing — same intent as
            // the hourly chart's empty-hour ticks.
            if (empty) {
              return (
                <g key={p.day}>
                  <rect
                    x={x}
                    y={PAD_TOP + innerH - 2}
                    width={barW}
                    height={2}
                    fill="#e6e6e6"
                  />
                  <title>{`${dateFull(p.day)}: nicio comandă`}</title>
                </g>
              );
            }

            const h = (p.revenueBani / max) * innerH;
            const y = PAD_TOP + innerH - h;
            // Today gets the solid action colour; best day gets a
            // medium shade so the owner can spot it at a glance even
            // when today isn't best; other days a soft fill.
            const fill = isToday
              ? "#0066cc"
              : isBest
                ? "rgba(0,102,204,0.55)"
                : "rgba(0,102,204,0.25)";

            const tooltip = `${dateFull(p.day)} · ${formatBani(p.revenueBani, currency, locale)} · ${p.orderCount} ${p.orderCount === 1 ? "comandă" : "comenzi"}${isToday ? " (azi)" : ""}`;

            return (
              <g key={p.day}>
                <rect
                  x={x}
                  y={y}
                  width={barW}
                  height={h}
                  fill={fill}
                  rx={2}
                />
                <title>{tooltip}</title>
              </g>
            );
          })}

          {/* Date axis — first, last, today, and every Nth always shown. */}
          {points.map((p, i) => {
            const isToday = p.day === todayYmd;
            const show =
              isToday || i === 0 || i === N - 1 || i % labelEvery === 0;
            if (!show) return null;

            const cx = PAD_X + i * slot + slot / 2;
            const label = useShortDate ? dateShort(p.day) : dateNumeric(p.day);
            return (
              <g key={`l-${p.day}`}>
                <text
                  x={cx}
                  y={PAD_TOP + innerH + 16}
                  textAnchor="middle"
                  className={isToday ? "fill-ink" : "fill-ink-muted"}
                  fontSize={N <= 14 ? "11" : "10"}
                  fontWeight={isToday ? 600 : 400}
                  fontFamily="system-ui"
                >
                  {label}
                </text>
                {showWeekday ? (
                  <text
                    x={cx}
                    y={PAD_TOP + innerH + 30}
                    textAnchor="middle"
                    className="fill-ink-muted"
                    fontSize="9"
                    fontFamily="system-ui"
                    opacity={0.75}
                  >
                    {weekdayNarrow(p.day)}
                  </text>
                ) : null}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Compact legend — calls out the colour coding so the owner
          doesn't have to guess what the dark bar means. */}
      {!isEmpty ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-fine text-ink-muted">
          <LegendSwatch fill="#0066cc" label="azi" />
          {bestDay && bestDay.day !== todayYmd ? (
            <LegendSwatch fill="rgba(0,102,204,0.55)" label="cea mai bună zi" />
          ) : null}
          <LegendSwatch fill="rgba(0,102,204,0.25)" label="celelalte zile" />
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden
              className="inline-block w-4 border-t border-dashed border-action/60"
            />
            medie
          </span>
        </div>
      ) : null}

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

function LegendSwatch({ fill, label }: { fill: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        aria-hidden
        className="inline-block w-2.5 h-2.5 rounded-sm"
        style={{ backgroundColor: fill }}
      />
      {label}
    </span>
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
