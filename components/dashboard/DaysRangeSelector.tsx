// Pill-group selector for the dashboard's sales window. Tapping a pill
// navigates to /dashboard?days=N — the page is `force-dynamic`, so the
// server-rendered SalesChart + HourlyChart re-render with the new range.
// Using <Link> keeps everything in the server-component tree; no client
// state needed.

import Link from "next/link";
import { RANGE_OPTIONS, type RangeDays } from "@/lib/dashboard/analytics";

const LABELS: Record<RangeDays, string> = {
  7: "7 zile",
  14: "14 zile",
  30: "30 zile",
  90: "90 zile",
};

export function DaysRangeSelector({ current }: { current: RangeDays }) {
  return (
    <div
      role="tablist"
      aria-label="Interval de timp"
      className="inline-flex items-center bg-parchment rounded-pill p-0.5 ring-1 ring-inset ring-black/[0.04]"
    >
      {RANGE_OPTIONS.map((value) => {
        const isActive = current === value;
        return (
          <Link
            key={value}
            role="tab"
            aria-selected={isActive}
            scroll={false}
            href={{ pathname: "/dashboard", query: { days: value } }}
            className={
              "px-3 py-1.5 text-fine rounded-pill transition-colors tabular-nums " +
              (isActive
                ? "bg-canvas text-ink font-semibold shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                : "text-ink-muted hover:text-ink")
            }
          >
            {LABELS[value]}
          </Link>
        );
      })}
    </div>
  );
}
