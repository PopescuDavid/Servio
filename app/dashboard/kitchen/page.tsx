import { redirect } from "next/navigation";

import { KitchenLive } from "@/components/staff/KitchenLive";
import { StaffLanguageToggle } from "@/components/staff/StaffLanguageToggle";
import { getActiveMembership } from "@/lib/auth/current";
import { listKitchenTickets } from "@/lib/orders/kitchen";
import { getStaffLocale } from "@/lib/staff/locale";
import { staffTranslator } from "@/lib/staff/i18n";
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
    .select("currency")
    .eq("id", active.restaurant_id)
    .maybeSingle();
  const currency = rest?.currency ?? "ron";
  // KDS locale follows the same `staff_locale` cookie the floor view
  // uses, so a chelner who flipped to EN there sees the same language
  // on the kitchen / bar boards. The previous restaurant-level locale
  // was effectively always RO and only drove number formatting; we
  // collapse to a single source of truth (the staff cookie) here.
  const locale = getStaffLocale();
  const t = staffTranslator(locale);

  const tickets = await listKitchenTickets(
    active.restaurant_id,
    "kitchen",
    locale
  );

  return (
    <KitchenLive
      restaurantId={active.restaurant_id}
      station="kitchen"
      initialTickets={tickets}
      currency={currency}
      locale={locale}
      languageToggle={
        <StaffLanguageToggle
          locale={locale}
          ariaLabel={t("language_aria")}
          tone="light"
        />
      }
    />
  );
}
