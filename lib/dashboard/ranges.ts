// Client-safe range constants + URL parsers for the dashboard widgets.
//
// Lives outside lib/dashboard/analytics.ts (which is server-only) so that
// client components like SalesChart / WaiterRankList / DaysRangeSelector
// can import the range types and option lists without dragging the
// analytics fetchers (and `import "server-only"`) into the client bundle.

// ---------- sales / hourly chart window ------------------------------------

export const RANGE_OPTIONS = [7, 14, 30, 90] as const;
export type RangeDays = (typeof RANGE_OPTIONS)[number];

export function parseRangeDays(raw: string | undefined): RangeDays {
  const n = Number(raw);
  return (RANGE_OPTIONS as readonly number[]).includes(n)
    ? (n as RangeDays)
    : 14;
}

// ---------- waiter productivity widget -------------------------------------

export const WAITER_RANGE_OPTIONS = [1, 7, 30, 90, 365] as const;
export type WaiterRangeDays = (typeof WAITER_RANGE_OPTIONS)[number];

export function parseWaiterRangeDays(raw: string | undefined): WaiterRangeDays {
  const n = Number(raw);
  return (WAITER_RANGE_OPTIONS as readonly number[]).includes(n)
    ? (n as WaiterRangeDays)
    : 7;
}

export type WaiterSortKey = "tables" | "orders" | "revenue";
export type WaiterSortDir = "asc" | "desc";
export type WaiterSort = `${WaiterSortKey}-${WaiterSortDir}`;

const WAITER_SORT_VALUES: readonly WaiterSort[] = [
  "tables-desc",
  "tables-asc",
  "orders-desc",
  "orders-asc",
  "revenue-desc",
  "revenue-asc",
];

export function parseWaiterSort(raw: string | undefined): WaiterSort {
  return (WAITER_SORT_VALUES as readonly string[]).includes(raw ?? "")
    ? (raw as WaiterSort)
    : "tables-desc";
}
