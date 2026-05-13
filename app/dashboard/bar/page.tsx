import { redirect } from "next/navigation";

import { KitchenLive } from "@/components/staff/KitchenLive";
import { getActiveMembership } from "@/lib/auth/current";
import { listKitchenTickets } from "@/lib/orders/kitchen";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

// Hard gate: only bar (and oversight roles) ever see bar tickets.
// Kitchen staff are routed to /dashboard/kitchen instead.
const BAR_ROLES = new Set(["owner", "manager", "bar"]);

export default async function BarDisplayPage() {
  const active = await getActiveMembership();
  if (!active) redirect("/dashboard/no-access");
  if (!BAR_ROLES.has(active.role)) {
    if (active.role === "kitchen") redirect("/dashboard/kitchen");
    redirect("/dashboard");
  }

  const supabase = createClient();
  const { data: rest } = await supabase
    .from("restaurants")
    .select("currency, locale, has_bar_staff")
    .eq("id", active.restaurant_id)
    .maybeSingle();
  const currency = rest?.currency ?? "ron";
  const locale = rest?.locale ?? "ro-RO";
  const hasBarStaff = rest?.has_bar_staff ?? true;

  const tickets = await listKitchenTickets(active.restaurant_id, "bar");

  // When the restaurant runs without bar staff, the waiter handles drinks
  // from the floor view directly. Owner/manager can still browse this
  // page for oversight, but we make the workflow explicit so nobody
  // thinks the board is broken (it'll usually be empty — drinks get
  // closed from /dashboard/floor instead).
  return (
    <div className="flex flex-col gap-6">
      {!hasBarStaff ? (
        <div className="rounded-lg border border-[#d99100] bg-[#fff7e3] p-4">
          <p className="text-body text-[#7a5400] font-medium">
            Acest restaurant nu are barman dedicat.
          </p>
          <p className="text-caption text-[#a06800] mt-1">
            Băuturile sunt servite de ospătar — comenzile pentru bar apar
            pe ecranul „Sala", iar ospătarul le închide direct de acolo.
          </p>
        </div>
      ) : null}

      <KitchenLive
        restaurantId={active.restaurant_id}
        station="bar"
        initialTickets={tickets}
        currency={currency}
        locale={locale}
      />
    </div>
  );
}
