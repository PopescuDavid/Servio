import { redirect } from "next/navigation";

import { KitchenLive } from "@/components/staff/KitchenLive";
import { getActiveMembership } from "@/lib/auth/current";
import { listKitchenTickets } from "@/lib/orders/kitchen";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

// Hard gate: only kitchen (and oversight roles) ever see kitchen tickets.
// Bar staff are routed to /dashboard/bar instead.
const KITCHEN_ROLES = new Set(["owner", "manager", "kitchen"]);

export default async function KitchenDisplayPage() {
  const active = await getActiveMembership();
  if (!active) redirect("/dashboard/no-access");
  if (!KITCHEN_ROLES.has(active.role)) {
    // Bar role landing here by mistake bounces to their own board.
    if (active.role === "bar") redirect("/dashboard/bar");
    redirect("/dashboard");
  }

  const supabase = createClient();
  const { data: rest } = await supabase
    .from("restaurants")
    .select("currency, locale")
    .eq("id", active.restaurant_id)
    .maybeSingle();
  const currency = rest?.currency ?? "ron";
  const locale = rest?.locale ?? "ro-RO";

  const tickets = await listKitchenTickets(active.restaurant_id, "kitchen");

  return (
    <KitchenLive
      restaurantId={active.restaurant_id}
      station="kitchen"
      initialTickets={tickets}
      currency={currency}
      locale={locale}
    />
  );
}
