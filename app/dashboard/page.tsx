import Link from "next/link";
import { redirect } from "next/navigation";

import { KPICard } from "@/components/dashboard/KPICard";
import { SalesChart } from "@/components/dashboard/SalesChart";
import { ItemRankList } from "@/components/dashboard/ItemRankList";
import {
  getActiveMembership,
  getCurrentUser,
} from "@/lib/auth/current";
import {
  getDailyRevenue,
  getKpis,
  getTopBottomItems,
} from "@/lib/dashboard/analytics";
import { createClient } from "@/lib/supabase/server";

// Fresh on every navigation — KPIs are cheap and we want them current.
export const dynamic = "force-dynamic";

export default async function DashboardHome() {
  const [user, active] = await Promise.all([
    getCurrentUser(),
    getActiveMembership(),
  ]);

  if (!user) redirect("/sign-in");
  if (!active) redirect("/dashboard/no-access");

  // Waiters land on the floor view; they don't need analytics/menu surfaces.
  if (active.role === "waiter") redirect("/dashboard/floor");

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

  const [kpis, daily, ranks] = await Promise.all([
    getKpis(active.restaurant_id, tz),
    getDailyRevenue(active.restaurant_id, tz, 14),
    getTopBottomItems(active.restaurant_id, 30, 5),
  ]);

  const canManage = active.role === "owner" || active.role === "manager";

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-caption text-ink-muted uppercase tracking-wider">
            Bun venit
          </p>
          <h2 className="mt-1">{active.restaurant.name}</h2>
        </div>
        {canManage ? (
          <Link
            href="/dashboard/menu/new"
            className="inline-flex items-center gap-2 bg-ink text-white text-caption font-medium px-4 h-10 rounded-pill hover:bg-ink/90"
          >
            + Adaugă produs
          </Link>
        ) : null}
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

      <SalesChart points={daily} currency={currency} locale={locale} />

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
    </div>
  );
}
