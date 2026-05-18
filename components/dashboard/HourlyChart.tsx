// Hour-of-day distribution for the selected sales window. Shows the
// owner WHEN orders land — the highest-impact operational signal we
// can derive from existing data. The peak hour is highlighted, gets
// its exact revenue printed above the bar, and a copy line under the
// title spells out the same number for accessibility.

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

      {/* Value labels row matched column-for-column with the bars below.
          Only the peak hour prints its value so the chart stays calm
          (24 simultaneous labels would be illegible at narrow widths).
          Kept as a separate flex row to avoid absolute positioning
          plus to ensure the label can't overflow the card. */}
      <div className="flex items-end gap-[3px] h-4 text-fine text-action font-semibold tabular-nums">
        {points.map((p) => (
          <div
            key={`v-${p.hour}`}
            className="flex-1 text-center leading-none"
          >
            {!isEmpty && p.hour === peak.hour
              ? formatBani(p.revenueBani, currency, locale)
              : ""}
          </div>
        ))}
      </div>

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
