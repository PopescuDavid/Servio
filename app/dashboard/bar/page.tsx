import { redirect } from "next/navigation";

import { KitchenLive } from "@/components/staff/KitchenLive";
import { StaffLanguageToggle } from "@/components/staff/StaffLanguageToggle";
import { getActiveMembership } from "@/lib/auth/current";
import { listKitchenTickets } from "@/lib/orders/kitchen";
import { getStaffLocale } from "@/lib/staff/locale";
import { staffTranslator } from "@/lib/staff/i18n";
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
    .select("currency, has_bar_staff")
    .eq("id", active.restaurant_id)
    .maybeSingle();
  const currency = rest?.currency ?? "ron";
  const hasBarStaff = rest?.has_bar_staff ?? true;
  // Same staff cookie that drives the floor view — flipping RO/EN
  // there carries over to the bar board with no extra UI.
  const locale = getStaffLocale();
  const t = staffTranslator(locale);

  const tickets = await listKitchenTickets(
    active.restaurant_id,
    "bar",
    locale
  );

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
            {t("bar_no_staff_title")}
          </p>
          <p className="text-caption text-[#a06800] mt-1">
            {t("bar_no_staff_hint")}
          </p>
        </div>
      ) : null}

      <KitchenLive
        restaurantId={active.restaurant_id}
        station="bar"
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
    </div>
  );
}
