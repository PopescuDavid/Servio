// Hour-of-day distribution for the selected sales window. Shows the
// owner WHEN orders land — the highest-impact operational signal we
// can derive from existing data. The peak hour is highlighted, and a
// peak/lull copy line gives a one-glance read.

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

export function HourlyChart({
  points,
  days,
  currency = "ron",
  locale = "ro-RO",
}: Props) {
  const totalRevenue = points.reduce((s, p) => s + p.revenueBani, 0);
  const totalOrders = points.reduce((s, p) => s + p.orderCount, 0);
  const isEmpty = totalRevenue === 0;
  const max = Math.max(...points.map((p) => p.revenueBani), 1);
  const peak = points.reduce(
    (best, p) => (p.revenueBani > best.revenueBani ? p : best),
    points[0]
  );

  return (
    <div className="bg-canvas border border-hairline rounded-md p-5 flex flex-col gap-4">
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

      {/* items-stretch (the default) is critical: it forces each column to
          fill the container's 7rem height. If we used items-end here, the
          columns would size to their content (the bar), and `height: X%`
          on the bar would resolve against its own height → all bars
          collapse to the 2px min. justify-end inside each column then
          pins the bar to the bottom of its full-height track. */}
      <div className="flex items-stretch gap-[3px] h-28">
        {points.map((p) => {
          const h = isEmpty ? 0 : (p.revenueBani / max) * 100;
          const isPeak = !isEmpty && p.hour === peak.hour;
          return (
            <div
              key={p.hour}
              className="flex-1 flex flex-col justify-end"
              title={`${hourLabel(p.hour)} — ${formatBani(p.revenueBani, currency, locale)} · ${p.orderCount} ${p.orderCount === 1 ? "comandă" : "comenzi"}`}
            >
              <div
                className={
                  "w-full rounded-t-sm transition-colors " +
                  (isPeak ? "bg-action" : "bg-action/25 hover:bg-action/40")
                }
                style={{
                  // min height of 2px so empty hours still register as a
                  // baseline tick instead of vanishing entirely.
                  height: `max(${h.toFixed(1)}%, 2px)`,
                }}
              />
            </div>
          );
        })}
      </div>

      {/* Hour axis labels — every 3 hours keeps it readable on phones. */}
      <div className="flex items-center gap-[3px] text-fine text-ink-muted">
        {points.map((p) => (
          <div
            key={p.hour}
            className="flex-1 text-center tabular-nums leading-none"
          >
            {p.hour % 3 === 0 ? String(p.hour).padStart(2, "0") : ""}
          </div>
        ))}
      </div>
    </div>
  );
}
