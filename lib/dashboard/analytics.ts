// Server-only analytics for the owner dashboard.
//
// All queries are scoped to a single restaurant_id (resolved upstream from
// the active-membership cookie). RLS enforces tenant isolation on top.
//
// Revenue-counting orders: anything with paid_at IS NOT NULL and status NOT IN
// ('cancelled','refunded'). The pre-payment 'pending_payment' state is
// excluded — those orders haven't actually generated money yet.
//
// Grouping by day is done in JS rather than via a Postgres RPC: data volume
// at the per-restaurant level is small (<1000 orders / day worst case), and
// keeping it in TS avoids another migration just for analytics.

import "server-only";

import { createClient } from "@/lib/supabase/server";
import { getUsersByIds } from "@/lib/dashboard/team";

// Re-export client-safe range types/constants so existing server callers
// (e.g. app/dashboard/page.tsx) can keep importing from `analytics`.
export {
  RANGE_OPTIONS,
  parseRangeDays,
  WAITER_RANGE_OPTIONS,
  parseWaiterRangeDays,
  parseWaiterSort,
  type RangeDays,
  type WaiterRangeDays,
  type WaiterSort,
  type WaiterSortKey,
  type WaiterSortDir,
} from "@/lib/dashboard/ranges";

const COUNTED_STATUSES = ["paid", "preparing", "ready", "served"] as const;

export type Kpis = {
  today: { revenueBani: number; orderCount: number; aovBani: number };
  yesterday: { revenueBani: number; orderCount: number; aovBani: number };
  // Pct change today vs yesterday. Null when yesterday was zero (no base).
  revenueDeltaPct: number | null;
  orderDeltaPct: number | null;
};

export type DailyPoint = {
  // YYYY-MM-DD in the restaurant's timezone.
  day: string;
  revenueBani: number;
  orderCount: number;
};

export type HourlyPoint = {
  // 0..23 hour-of-day in the restaurant's timezone.
  hour: number;
  revenueBani: number;
  orderCount: number;
};

export type ItemRow = {
  itemId: string | null;
  name: string;
  unitsSold: number;
  revenueBani: number;
  // null when at least one sold unit had unknown cost. Better to render `—`
  // than a fake-precise number.
  profitBani: number | null;
  // Convenience for sorting/filtering when shown together with `top`.
  isAvailable: boolean | null;
};

export type TopBottom = {
  top: ItemRow[];
  bottom: ItemRow[];
  // Items that exist in the menu but were never sold in the window — these
  // matter to an owner trying to cull dead weight. Always derived from
  // active menu, not from sales.
  neverSold: ItemRow[];
};

// ---------- helpers --------------------------------------------------------

// Format a Date as YYYY-MM-DD in a given IANA timezone. Uses `en-CA` because
// it formats ISO-style by default (2026-05-11). Locale-stable.
function ymd(date: Date, tz: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

// Returns the UTC instant corresponding to local-midnight (00:00) at the
// given YYYY-MM-DD in the supplied IANA timezone. Used to build the
// `paid_at >= ?` lower bound for "today" / "yesterday" queries.
function localMidnightUtc(ymdString: string, tz: string): Date {
  // We work backwards: pick noon-UTC of the target date, ask what local time
  // that is in `tz`, then offset back so local time hits 00:00. Two passes
  // are enough — DST shifts are at most one hour.
  const [y, m, d] = ymdString.split("-").map(Number);
  let guess = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  for (let i = 0; i < 2; i++) {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).formatToParts(guess);
    const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
    const localMs =
      Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
    const diff = localMs - guess.getTime();
    guess = new Date(guess.getTime() - diff);
  }
  return guess;
}

function pctChange(curr: number, prev: number): number | null {
  if (prev === 0) return null;
  return ((curr - prev) / prev) * 100;
}

// ---------- queries --------------------------------------------------------

export async function getKpis(
  restaurantId: string,
  tz: string,
  now: Date = new Date()
): Promise<Kpis> {
  const supabase = createClient();

  const todayYmd = ymd(now, tz);
  const todayStart = localMidnightUtc(todayYmd, tz);
  const yesterdayStart = new Date(todayStart.getTime() - 24 * 60 * 60 * 1000);
  // Tomorrow boundary excludes future paid_at rows (shouldn't exist, but
  // defensive against clock skew).
  const tomorrowStart = new Date(todayStart.getTime() + 24 * 60 * 60 * 1000);

  const { data, error } = await supabase
    .from("orders")
    .select("total_bani, paid_at, status")
    .eq("restaurant_id", restaurantId)
    .in("status", [...COUNTED_STATUSES])
    .not("paid_at", "is", null)
    .gte("paid_at", yesterdayStart.toISOString())
    .lt("paid_at", tomorrowStart.toISOString());

  if (error) throw error;

  let todayRev = 0;
  let todayCount = 0;
  let yRev = 0;
  let yCount = 0;
  for (const row of data ?? []) {
    if (!row.paid_at) continue;
    const t = new Date(row.paid_at).getTime();
    if (t >= todayStart.getTime()) {
      todayRev += row.total_bani ?? 0;
      todayCount += 1;
    } else {
      yRev += row.total_bani ?? 0;
      yCount += 1;
    }
  }

  return {
    today: {
      revenueBani: todayRev,
      orderCount: todayCount,
      aovBani: todayCount === 0 ? 0 : Math.round(todayRev / todayCount),
    },
    yesterday: {
      revenueBani: yRev,
      orderCount: yCount,
      aovBani: yCount === 0 ? 0 : Math.round(yRev / yCount),
    },
    revenueDeltaPct: pctChange(todayRev, yRev),
    orderDeltaPct: pctChange(todayCount, yCount),
  };
}

export async function getDailyRevenue(
  restaurantId: string,
  tz: string,
  days = 14,
  now: Date = new Date()
): Promise<DailyPoint[]> {
  const supabase = createClient();

  const todayYmd = ymd(now, tz);
  const todayStart = localMidnightUtc(todayYmd, tz);
  const tomorrowStart = new Date(todayStart.getTime() + 24 * 60 * 60 * 1000);
  const windowStart = new Date(
    todayStart.getTime() - (days - 1) * 24 * 60 * 60 * 1000
  );

  const { data, error } = await supabase
    .from("orders")
    .select("total_bani, paid_at, status")
    .eq("restaurant_id", restaurantId)
    .in("status", [...COUNTED_STATUSES])
    .not("paid_at", "is", null)
    .gte("paid_at", windowStart.toISOString())
    .lt("paid_at", tomorrowStart.toISOString());

  if (error) throw error;

  // Seed every day in the window so a zero-revenue day still renders as a
  // point on the chart (instead of compressing the x-axis).
  const buckets = new Map<string, DailyPoint>();
  for (let i = 0; i < days; i++) {
    const d = new Date(windowStart.getTime() + i * 24 * 60 * 60 * 1000);
    const key = ymd(d, tz);
    buckets.set(key, { day: key, revenueBani: 0, orderCount: 0 });
  }

  for (const row of data ?? []) {
    if (!row.paid_at) continue;
    const key = ymd(new Date(row.paid_at), tz);
    const b = buckets.get(key);
    if (!b) continue;
    b.revenueBani += row.total_bani ?? 0;
    b.orderCount += 1;
  }

  return Array.from(buckets.values()).sort((a, b) =>
    a.day < b.day ? -1 : 1
  );
}

// Group paid orders into 24 hour-of-day buckets across the same window
// used by getDailyRevenue. Lets the dashboard surface peak hours so the
// owner can staff/prep accordingly — the highest-leverage operational
// signal we can derive from existing data without new instrumentation.
export async function getHourlyDistribution(
  restaurantId: string,
  tz: string,
  days = 14,
  now: Date = new Date()
): Promise<HourlyPoint[]> {
  const supabase = createClient();

  const todayYmd = ymd(now, tz);
  const todayStart = localMidnightUtc(todayYmd, tz);
  const tomorrowStart = new Date(todayStart.getTime() + 24 * 60 * 60 * 1000);
  const windowStart = new Date(
    todayStart.getTime() - (days - 1) * 24 * 60 * 60 * 1000
  );

  const { data, error } = await supabase
    .from("orders")
    .select("total_bani, paid_at, status")
    .eq("restaurant_id", restaurantId)
    .in("status", [...COUNTED_STATUSES])
    .not("paid_at", "is", null)
    .gte("paid_at", windowStart.toISOString())
    .lt("paid_at", tomorrowStart.toISOString());

  if (error) throw error;

  const buckets: HourlyPoint[] = Array.from({ length: 24 }, (_, i) => ({
    hour: i,
    revenueBani: 0,
    orderCount: 0,
  }));

  // Format the paid-at instant in the restaurant's timezone and extract
  // the hour part. `hourCycle: "h23"` keeps 00..23 (avoids 12-hour AM/PM).
  const hourFmt = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hour: "2-digit",
    hourCycle: "h23",
  });

  for (const row of data ?? []) {
    if (!row.paid_at) continue;
    const hour = Number(hourFmt.format(new Date(row.paid_at)));
    if (Number.isFinite(hour) && hour >= 0 && hour <= 23) {
      buckets[hour].revenueBani += row.total_bani ?? 0;
      buckets[hour].orderCount += 1;
    }
  }

  return buckets;
}

export async function getTopBottomItems(
  restaurantId: string,
  days = 30,
  limit = 5,
  now: Date = new Date()
): Promise<TopBottom> {
  const supabase = createClient();

  const windowStart = new Date(
    now.getTime() - days * 24 * 60 * 60 * 1000
  );

  // 1) Sold order_items in the window — joined to their parent order's status
  //    so we only count revenue from non-cancelled orders.
  const { data: lineRows, error: lineErr } = await supabase
    .from("order_items")
    .select(
      "item_id, quantity, line_total_bani, name_snapshot, unit_price_bani_snapshot, orders!inner(status, paid_at)"
    )
    .eq("restaurant_id", restaurantId)
    .gte("created_at", windowStart.toISOString())
    .in("orders.status", [...COUNTED_STATUSES])
    .not("orders.paid_at", "is", null);

  if (lineErr) throw lineErr;

  // 2) Current menu (active items only) — we want the live name and
  //    availability state, and the cost for profit calc.
  const { data: itemRows, error: itemErr } = await supabase
    .from("items")
    .select("id, name, cost_bani, price_bani, is_available")
    .eq("restaurant_id", restaurantId);

  if (itemErr) throw itemErr;

  const itemById = new Map(
    (itemRows ?? []).map((r) => [r.id, r])
  );

  type Agg = {
    itemId: string | null;
    name: string;
    unitsSold: number;
    revenueBani: number;
    profitBani: number;
    profitKnown: boolean; // false if any sold unit had null cost
    isAvailable: boolean | null;
  };
  const aggByItem = new Map<string, Agg>();

  for (const row of lineRows ?? []) {
    const id = row.item_id;
    // item_id can be null (item deleted post-order). Bucket those under a
    // synthetic id so revenue stays accounted for in totals but the row
    // doesn't pretend to point at a live menu entry.
    const key = id ?? `__deleted__:${row.name_snapshot}`;
    const live = id ? itemById.get(id) : undefined;
    const name = live?.name ?? row.name_snapshot;

    const existing = aggByItem.get(key);
    const qty = row.quantity ?? 0;
    const rev = row.line_total_bani ?? 0;
    // Profit per line = revenue - (cost_per_unit * qty). cost_per_unit is the
    // current live cost; we don't snapshot cost. This is an approximation —
    // if the owner changes cost later, past-period profit shifts too. That's
    // an acceptable v1 tradeoff (alt = adding cost_bani_snapshot to
    // order_items, which we'll do alongside a real costing flow).
    const unitCost = live?.cost_bani ?? null;
    const profitContrib = unitCost == null ? 0 : rev - unitCost * qty;

    if (existing) {
      existing.unitsSold += qty;
      existing.revenueBani += rev;
      existing.profitBani += profitContrib;
      if (unitCost == null) existing.profitKnown = false;
    } else {
      aggByItem.set(key, {
        itemId: id,
        name,
        unitsSold: qty,
        revenueBani: rev,
        profitBani: profitContrib,
        profitKnown: unitCost != null,
        isAvailable: live?.is_available ?? null,
      });
    }
  }

  const toRow = (a: Agg): ItemRow => ({
    itemId: a.itemId,
    name: a.name,
    unitsSold: a.unitsSold,
    revenueBani: a.revenueBani,
    profitBani: a.profitKnown ? a.profitBani : null,
    isAvailable: a.isAvailable,
  });

  const sold = Array.from(aggByItem.values());
  // Top by revenue. Bottom by revenue but limited to items still on the menu
  // — owners can't act on deleted items, so showing them as "needs attention"
  // is noise.
  const top = [...sold]
    .sort((a, b) => b.revenueBani - a.revenueBani)
    .slice(0, limit)
    .map(toRow);
  const bottom = sold
    .filter((a) => a.itemId != null)
    .sort((a, b) => a.revenueBani - b.revenueBani)
    .slice(0, limit)
    .map(toRow);

  // Never-sold available items: present in `items` but absent from sold map.
  const soldIds = new Set(
    sold.map((a) => a.itemId).filter((id): id is string => !!id)
  );
  const neverSold: ItemRow[] = (itemRows ?? [])
    .filter((i) => i.is_available && !soldIds.has(i.id))
    .slice(0, limit)
    .map((i) => ({
      itemId: i.id,
      name: i.name,
      unitsSold: 0,
      revenueBani: 0,
      profitBani: i.cost_bani != null ? 0 : null,
      isAvailable: i.is_available,
    }));

  return { top, bottom, neverSold };
}

// ---------- waiter productivity --------------------------------------------

export type WaiterRow = {
  userId: string;
  // Local-part of the email (before "@"), so the dashboard widget reads as
  // a roster of names rather than a wall of full addresses. Falls back to
  // the raw email and finally to "(necunoscut)" when we can't resolve.
  name: string;
  // Distinct table sessions for which this waiter was the claimer AND at
  // least one paid order landed within the window. This is what an owner
  // means by "how many tables did they get."
  tablesServed: number;
  ordersServed: number;
  revenueBani: number;
};

function nameFromEmail(email: string): string {
  if (!email) return "(necunoscut)";
  const at = email.indexOf("@");
  return at > 0 ? email.slice(0, at) : email;
}

// Productivity ranking for the current waiter roster. Same time window
// semantics as getDailyRevenue: paid_at >= windowStart, non-cancelled.
// Tables = distinct claimed sessions that had ≥1 paid order in the window.
//
// Strictly limited to users whose CURRENT role is `waiter`. Owners /
// managers who happen to claim tables don't appear here — the widget is
// for ranking the waiter team, not for surfacing floor-time of leadership.
export async function getWaiterProductivity(
  restaurantId: string,
  tz: string,
  days = 7,
  now: Date = new Date()
): Promise<WaiterRow[]> {
  const supabase = createClient();

  // 1) Roster: current waiters only. If there are none, short-circuit —
  // no query, no UI section.
  const { data: memberRows, error: membersErr } = await supabase
    .from("restaurant_members")
    .select("user_id, role")
    .eq("restaurant_id", restaurantId)
    .eq("role", "waiter")
    .not("user_id", "is", null);
  if (membersErr) throw membersErr;

  const waiterIds = new Set<string>(
    (memberRows ?? [])
      .map((m) => m.user_id)
      .filter((id): id is string => !!id)
  );
  if (waiterIds.size === 0) return [];

  // 2) Window aligned to calendar days in the restaurant's tz. days=1 means
  // "today only" (from today's local midnight to now); days=7 means "today
  // + 6 prior calendar days". Matches getDailyRevenue / getKpis semantics
  // so the totals on this widget reconcile with the sales chart.
  const todayStart = localMidnightUtc(ymd(now, tz), tz);
  const windowStart = new Date(
    todayStart.getTime() - (days - 1) * 24 * 60 * 60 * 1000
  );

  const { data: orderRows, error: ordersErr } = await supabase
    .from("orders")
    .select("total_bani, table_session_id, status, paid_at")
    .eq("restaurant_id", restaurantId)
    .in("status", [...COUNTED_STATUSES])
    .not("paid_at", "is", null)
    .gte("paid_at", windowStart.toISOString());
  if (ordersErr) throw ordersErr;

  // 3) Sessions referenced by those orders → claimed_by.
  const sessionIds = Array.from(
    new Set(
      (orderRows ?? [])
        .map((o) => o.table_session_id)
        .filter((id): id is string => !!id)
    )
  );

  const claimerBySession = new Map<string, string | null>();
  if (sessionIds.length > 0) {
    const { data: sessionRows, error: sessionsErr } = await supabase
      .from("table_sessions")
      .select("id, claimed_by")
      .in("id", sessionIds);
    if (sessionsErr) throw sessionsErr;
    for (const s of sessionRows ?? []) {
      claimerBySession.set(s.id, s.claimed_by);
    }
  }

  // 4) Aggregate per claimer — but only count claimers who are current
  // waiters. Orders claimed by an owner/manager are silently dropped from
  // this widget's totals (they're not the audience here).
  type Agg = { tables: Set<string>; orders: number; revenue: number };
  const aggByUser = new Map<string, Agg>();
  for (const o of orderRows ?? []) {
    if (!o.table_session_id) continue;
    const claimer = claimerBySession.get(o.table_session_id);
    if (!claimer || !waiterIds.has(claimer)) continue;
    let row = aggByUser.get(claimer);
    if (!row) {
      row = { tables: new Set(), orders: 0, revenue: 0 };
      aggByUser.set(claimer, row);
    }
    row.tables.add(o.table_session_id);
    row.orders += 1;
    row.revenue += o.total_bani ?? 0;
  }

  // 5) Resolve names. Show every current waiter, even with zero activity,
  // so idle staff are visible at the bottom of the list.
  const userInfo = await getUsersByIds([...waiterIds]);

  const rows: WaiterRow[] = [];
  for (const userId of waiterIds) {
    const stats = aggByUser.get(userId);
    const email = userInfo.get(userId)?.email ?? "";
    rows.push({
      userId,
      name: nameFromEmail(email),
      tablesServed: stats?.tables.size ?? 0,
      ordersServed: stats?.orders ?? 0,
      revenueBani: stats?.revenue ?? 0,
    });
  }

  // Order alphabetically for a stable baseline; the table component owns
  // the user-facing sort (URL-driven via ?waiterSort=).
  rows.sort((a, b) => a.name.localeCompare(b.name));

  return rows;
}
