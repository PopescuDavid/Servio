// Ranked table of waiters by tables claimed, orders served, and revenue
// in the selected window. Uses a real <table> so the numeric columns
// align cleanly across rows. Leader gets a subtle "lider" badge; waiters
// with zero activity stay visible (dimmed) so idle staff are obvious.
//
// Day-window and column sort are both URL-driven via `?waiterDays=` and
// `?waiterSort=`. Clicking a numeric column header toggles its sort —
// clicking the active column flips asc/desc, clicking a different one
// starts at desc (highest first, which is what "ranking" implies).

import Link from "next/link";

import { formatBani } from "@/lib/menu/format";
import type { WaiterRow } from "@/lib/dashboard/analytics";
import {
  WAITER_RANGE_OPTIONS,
  type WaiterRangeDays,
  type WaiterSort,
  type WaiterSortDir,
  type WaiterSortKey,
} from "@/lib/dashboard/ranges";

type Props = {
  rows: WaiterRow[];
  days: WaiterRangeDays;
  sort: WaiterSort;
  // Current `?days=` on the URL — preserved when switching waiterDays /
  // waiterSort so the sales-chart selector doesn't reset.
  salesDays: number;
  currency?: string;
  locale?: string;
};

const RANGE_LABEL: Record<WaiterRangeDays, string> = {
  1: "azi",
  7: "7 zile",
  30: "30 zile",
  90: "90 zile",
  365: "1 an",
};

function splitSort(s: WaiterSort): [WaiterSortKey, WaiterSortDir] {
  const [key, dir] = s.split("-") as [WaiterSortKey, WaiterSortDir];
  return [key, dir];
}

function getSortValue(r: WaiterRow, key: WaiterSortKey): number {
  if (key === "tables") return r.tablesServed;
  if (key === "orders") return r.ordersServed;
  return r.revenueBani;
}

// Next sort state when this header is clicked. Same column = flip direction;
// different column = start at desc (high-to-low is the intuitive default
// for ranking).
function nextSort(current: WaiterSort, target: WaiterSortKey): WaiterSort {
  const [key, dir] = splitSort(current);
  if (key === target) {
    return `${target}-${dir === "desc" ? "asc" : "desc"}`;
  }
  return `${target}-desc`;
}

function SortHeader({
  label,
  target,
  current,
  salesDays,
  waiterDays,
  className,
}: {
  label: string;
  target: WaiterSortKey;
  current: WaiterSort;
  salesDays: number;
  waiterDays: WaiterRangeDays;
  className?: string;
}) {
  const [activeKey, activeDir] = splitSort(current);
  const isActive = activeKey === target;
  const next = nextSort(current, target);
  // Geometric arrow glyphs (not emojis) — small enough to feel like type.
  const indicator = isActive ? (activeDir === "desc" ? "▼" : "▲") : "";

  return (
    <th className={className} aria-sort={isActive ? (activeDir === "desc" ? "descending" : "ascending") : "none"}>
      <Link
        scroll={false}
        href={{
          pathname: "/dashboard",
          query: {
            days: salesDays,
            waiterDays,
            waiterSort: next,
          },
        }}
        className={
          "inline-flex items-baseline gap-1 hover:text-ink transition-colors " +
          (isActive ? "text-ink font-semibold" : "text-ink-muted")
        }
      >
        <span>{label}</span>
        <span className="text-fine tabular-nums w-2 inline-block">
          {indicator}
        </span>
      </Link>
    </th>
  );
}

export function WaiterRankList({
  rows,
  days,
  sort,
  salesDays,
  currency = "ron",
  locale = "ro-RO",
}: Props) {
  if (rows.length === 0) return null;

  const [sortKey, sortDir] = splitSort(sort);
  const factor = sortDir === "desc" ? -1 : 1;
  const sorted = [...rows].sort((a, b) => {
    const primary = factor * (getSortValue(a, sortKey) - getSortValue(b, sortKey));
    return primary !== 0 ? primary : a.name.localeCompare(b.name);
  });

  // Leader = top of the list IF the active sort meaningfully ranks them
  // (descending by any productivity metric AND that row has activity).
  // Otherwise no badge — applying "lider" to the worst row by tables-asc
  // would be misleading.
  const leaderEligible = sortDir === "desc";
  const leaderIndex =
    leaderEligible && sorted.length > 0 && getSortValue(sorted[0], sortKey) > 0
      ? 0
      : -1;

  return (
    <section className="bg-canvas border border-hairline rounded-md p-5 flex flex-col gap-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="text-tagline font-display font-semibold">
            Productivitate ospătari
          </h3>
          <p className="text-fine text-ink-muted">
            apasă pe un cap de coloană pentru a sorta
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Interval productivitate"
          className="inline-flex items-center bg-parchment rounded-pill p-0.5 ring-1 ring-inset ring-black/[0.04]"
        >
          {WAITER_RANGE_OPTIONS.map((value) => {
            const isActive = days === value;
            return (
              <Link
                key={value}
                role="tab"
                aria-selected={isActive}
                scroll={false}
                href={{
                  pathname: "/dashboard",
                  query: {
                    days: salesDays,
                    waiterDays: value,
                    waiterSort: sort,
                  },
                }}
                className={
                  "px-3 py-1.5 text-fine rounded-pill transition-colors tabular-nums " +
                  (isActive
                    ? "bg-canvas text-ink font-semibold shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                    : "text-ink-muted hover:text-ink")
                }
              >
                {RANGE_LABEL[value]}
              </Link>
            );
          })}
        </div>
      </header>

      <div className="overflow-x-auto -mx-5 px-5">
        <table className="w-full min-w-[28rem] border-collapse">
          <thead>
            <tr className="text-fine">
              <th className="w-8 py-2 text-right font-normal text-ink-muted">
                #
              </th>
              <th className="py-2 pl-3 text-left font-normal text-ink-muted">
                Ospătar
              </th>
              <SortHeader
                label="Mese"
                target="tables"
                current={sort}
                salesDays={salesDays}
                waiterDays={days}
                className="py-2 pl-3 text-right font-normal w-20"
              />
              <SortHeader
                label="Comenzi"
                target="orders"
                current={sort}
                salesDays={salesDays}
                waiterDays={days}
                className="py-2 pl-3 text-right font-normal w-24"
              />
              <SortHeader
                label="Încasări"
                target="revenue"
                current={sort}
                salesDays={salesDays}
                waiterDays={days}
                className="py-2 pl-3 text-right font-normal w-28"
              />
            </tr>
          </thead>
          <tbody>
            {sorted.map((r, i) => {
              const isLeader = i === leaderIndex;
              const isInactive = r.tablesServed === 0;
              return (
                <tr
                  key={r.userId}
                  className={
                    "border-t border-divider " +
                    (isInactive ? "text-ink-muted" : "text-ink")
                  }
                >
                  <td
                    className={
                      "py-3 pr-1 text-right tabular-nums text-fine " +
                      (isLeader
                        ? "text-action font-semibold"
                        : "text-ink-muted")
                    }
                  >
                    {i + 1}
                  </td>
                  <td className="py-3 pl-3 min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-body truncate">{r.name}</span>
                      {isLeader ? (
                        <span className="shrink-0 text-fine font-semibold text-action uppercase tracking-wider">
                          lider
                        </span>
                      ) : null}
                    </div>
                  </td>
                  <td
                    className={
                      "py-3 pl-3 text-right tabular-nums text-caption " +
                      (sortKey === "tables" ? "font-semibold" : "")
                    }
                  >
                    {r.tablesServed}
                  </td>
                  <td
                    className={
                      "py-3 pl-3 text-right tabular-nums text-caption " +
                      (sortKey === "orders" ? "font-semibold" : "")
                    }
                  >
                    {r.ordersServed}
                  </td>
                  <td className="py-3 pl-3 text-right tabular-nums text-caption font-semibold">
                    {formatBani(r.revenueBani, currency, locale)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
