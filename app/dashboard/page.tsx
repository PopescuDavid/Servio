import { redirect } from "next/navigation";

import { KPICard } from "@/components/dashboard/KPICard";
import { SalesChart } from "@/components/dashboard/SalesChart";
import { HourlyChart } from "@/components/dashboard/HourlyChart";
import { ItemRankList } from "@/components/dashboard/ItemRankList";
import { WaiterRankList } from "@/components/dashboard/WaiterRankList";
import { DashboardRealtimeRefresher } from "@/components/dashboard/DashboardRealtimeRefresher";
import {
  getActiveMembership,
  getCurrentUser,
} from "@/lib/auth/current";
import {
  getDailyRevenue,
  getHourlyDistribution,
  getKpis,
  getTopBottomItems,
  getWaiterProductivity,
  parseRangeDays,
  parseWaiterRangeDays,
  parseWaiterSort,
} from "@/lib/dashboard/analytics";
import { createClient } from "@/lib/supabase/server";

// Fresh on every navigation — KPIs are cheap and we want them current.
export const dynamic = "force-dynamic";

type SearchParams = {
  days?: string;
  waiterDays?: string;
  waiterSort?: string;
};

export default async function DashboardHome({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const [user, active] = await Promise.all([
    getCurrentUser(),
    getActiveMembership(),
  ]);

  if (!user) redirect("/sign-in");
  if (!active) redirect("/dashboard/no-access");

  // Waiters land on the floor view; they don't need analytics/menu surfaces.
  if (active.role === "waiter") redirect("/dashboard/floor");
  // Kitchen / bar staff each land on their OWN prep board — strict
  // separation per spec, no station-mixing UI.
  if (active.role === "kitchen") redirect("/dashboard/kitchen");
  if (active.role === "bar") redirect("/dashboard/bar");

  // Pull the restaurant's currency / locale / timezone so all formatting
  // matches what the owner sees on the diner menu. Lightweight one-row read.
  const supabase = createClient();
  const { data: rest } = await supabase
    .from("restaurants")
    .select("currency, locale, timezone")
    .eq("id", active.restaurant_id)
    .maybeSingle();
  const currency = rest?.currency ?? "ron";
  const locale = rest?.locale ?? "ro-RO";
  const tz = rest?.timezone ?? "Europe/Bucharest";

  // The sales chart + peak-hours chart both follow the same window. The
  // top/bottom-seller lists stay on the longer 30-day baseline since
  // weekly swings would make their rankings too volatile to act on.
  const days = parseRangeDays(searchParams.days);
  const waiterDays = parseWaiterRangeDays(searchParams.waiterDays);
  const waiterSort = parseWaiterSort(searchParams.waiterSort);

  const [kpis, daily, hourly, ranks, waiters] = await Promise.all([
    getKpis(active.restaurant_id, tz),
    getDailyRevenue(active.restaurant_id, tz, days),
    getHourlyDistribution(active.restaurant_id, tz, days),
    getTopBottomItems(active.restaurant_id, 30, 5),
    getWaiterProductivity(active.restaurant_id, tz, waiterDays),
  ]);

  return (
    <div className="flex flex-col gap-8">
      <DashboardRealtimeRefresher restaurantId={active.restaurant_id} />

      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-caption text-ink-muted uppercase tracking-wider">
            Bun venit
          </p>
          <h2 className="mt-1">{active.restaurant.name}</h2>
        </div>
      </header>

      <section
        aria-label="Indicatori cheie"
        className="grid grid-cols-1 sm:grid-cols-3 gap-4"
      >
        <KPICard
          label="Vânzări azi"
          valueBani={kpis.today.revenueBani}
          currency={currency}
          locale={locale}
          deltaPct={kpis.revenueDeltaPct}
          hint={kpis.today.revenueBani === 0 ? "— încă nicio comandă" : undefined}
        />
        <KPICard
          label="Comenzi azi"
          valueText={String(kpis.today.orderCount)}
          deltaPct={kpis.orderDeltaPct}
        />
        <KPICard
          label="Valoare medie"
          valueBani={kpis.today.aovBani}
          currency={currency}
          locale={locale}
          deltaPct={null}
          hint="pe comandă"
        />
      </section>

      <SalesChart
        points={daily}
        days={days}
        currency={currency}
        locale={locale}
      />

      <HourlyChart
        points={hourly}
        days={days}
        currency={currency}
        locale={locale}
      />

      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <ItemRankList
          title="Cele mai vândute"
          subtitle="ultimele 30 de zile"
          items={ranks.top}
          tone="positive"
          currency={currency}
          locale={locale}
          emptyText="Nu sunt încă vânzări în ultimele 30 de zile."
        />
        <ItemRankList
          title="Atenție — vânzări mici"
          subtitle="cele cu cele mai puține încasări"
          items={ranks.bottom}
          currency={currency}
          locale={locale}
          emptyText="Toate produsele vândute au cifre similare."
        />
      </section>

      {ranks.neverSold.length > 0 ? (
        <section>
          <ItemRankList
            title="Produse care nu s-au vândut deloc"
            subtitle="active pe meniu, fără comenzi în ultima lună"
            items={ranks.neverSold}
            currency={currency}
            locale={locale}
            emptyText=""
          />
        </section>
      ) : null}

      <WaiterRankList
        rows={waiters}
        days={waiterDays}
        sort={waiterSort}
        salesDays={days}
        currency={currency}
        locale={locale}
      />
    </div>
  );
}
