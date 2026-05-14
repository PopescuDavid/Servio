// Compact SVG sales chart. No charting library — keeps the dependency
// footprint zero and the component server-rendered.
//
// Renders an area chart plus an x-axis with first / mid / last labels.
// Empty data (all zeros) shows a flat baseline and an inline "No data yet"
// hint so the page doesn't read as broken.
//
// The card also hosts the days-range selector (right of the title) and a
// small summary footer with best day + average-per-day — owners glance at
// the chart shape, then check the numbers without scrolling.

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
const H = 220;
const PAD_X = 24;
const PAD_TOP = 16;
const PAD_BOT = 32;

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

  const innerW = W - PAD_X * 2;
  const innerH = H - PAD_TOP - PAD_BOT;
  const stepX = points.length === 1 ? 0 : innerW / (points.length - 1);

  const max = Math.max(...points.map((p) => p.revenueBani), 1);

  const toXY = (p: DailyPoint, i: number) => {
    const x = PAD_X + stepX * i;
    const y = PAD_TOP + innerH - (p.revenueBani / max) * innerH;
    return { x, y };
  };

  const coords = points.map(toXY);
  const linePath = coords
    .map((c, i) => `${i === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(" ");
  const areaPath =
    `M ${PAD_X} ${PAD_TOP + innerH} ` +
    coords
      .map((c) => `L ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(" ") +
    ` L ${PAD_X + stepX * (points.length - 1)} ${PAD_TOP + innerH} Z`;

  const totalRevenue = points.reduce((s, p) => s + p.revenueBani, 0);
  const totalOrders = points.reduce((s, p) => s + p.orderCount, 0);
  const isEmpty = totalRevenue === 0;

  const dayLabel = (ymd: string) => {
    const [y, m, d] = ymd.split("-").map(Number);
    return new Intl.DateTimeFormat(locale, {
      day: "numeric",
      month: "short",
    }).format(new Date(Date.UTC(y, m - 1, d)));
  };

  const labels = (() => {
    if (points.length <= 3) return points.map((_, i) => i);
    const mid = Math.floor(points.length / 2);
    return [0, mid, points.length - 1];
  })();

  // Summary stats shown under the chart so the owner doesn't have to do
  // the math themselves. "Average per day" is computed over the whole
  // window (including zero days) — that's the realistic baseline.
  const bestDay = isEmpty
    ? null
    : points.reduce((best, p) => (p.revenueBani > best.revenueBani ? p : best));
  const avgPerDay = isEmpty ? 0 : Math.round(totalRevenue / points.length);
  const activeDays = points.filter((p) => p.revenueBani > 0).length;

  return (
    <div className="bg-canvas border border-hairline rounded-md p-5 flex flex-col gap-3">
      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div>
          <h3 className="text-tagline font-display font-semibold">
            Vânzări — ultimele {points.length} zile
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
          aria-label="Grafic vânzări"
          className="w-full h-[220px] min-w-[480px]"
        >
          {/* baseline */}
          <line
            x1={PAD_X}
            x2={W - PAD_X}
            y1={PAD_TOP + innerH}
            y2={PAD_TOP + innerH}
            stroke="#e0e0e0"
            strokeWidth={1}
          />
          {/* dashed midline for visual scale */}
          <line
            x1={PAD_X}
            x2={W - PAD_X}
            y1={PAD_TOP + innerH / 2}
            y2={PAD_TOP + innerH / 2}
            stroke="#f0f0f0"
            strokeWidth={1}
            strokeDasharray="4 6"
          />

          {!isEmpty ? (
            <>
              <path d={areaPath} fill="rgba(0,102,204,0.10)" />
              <path
                d={linePath}
                fill="none"
                stroke="#0066cc"
                strokeWidth={2}
              />
              {coords.map((c, i) => (
                <circle
                  key={i}
                  cx={c.x}
                  cy={c.y}
                  r={2.5}
                  fill="#0066cc"
                />
              ))}
            </>
          ) : null}

          {/* x-axis labels */}
          {labels.map((i) => {
            const x = PAD_X + stepX * i;
            return (
              <text
                key={i}
                x={x}
                y={H - 10}
                textAnchor="middle"
                className="fill-ink-muted"
                fontSize="11"
                fontFamily="system-ui"
              >
                {dayLabel(points[i].day)}
              </text>
            );
          })}
        </svg>
      </div>

      {!isEmpty ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-divider">
          <Stat label="Cea mai bună zi">
            {bestDay ? (
              <>
                {dayLabel(bestDay.day)} ·{" "}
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
              {activeDays} / {points.length}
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
