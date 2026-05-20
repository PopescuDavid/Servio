import { redirect } from "next/navigation";

import { FloorLive } from "@/components/staff/FloorLive";
import { PushSetup } from "@/components/staff/PushSetup";
import { StaffLanguageToggle } from "@/components/staff/StaffLanguageToggle";
import { getActiveMembership, getCurrentUser } from "@/lib/auth/current";
import {
  listActiveNotifications,
  listTablesWithPending,
} from "@/lib/staff/notifications";
import { getStaffLocale } from "@/lib/staff/locale";
import { staffTranslator } from "@/lib/staff/i18n";
import { syncStaffPushLocaleForCurrentUser } from "@/lib/staff/actions";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const FLOOR_ROLES = new Set(["owner", "manager", "waiter"]);

export default async function FloorPage() {
  const [active, user] = await Promise.all([
    getActiveMembership(),
    getCurrentUser(),
  ]);
  if (!active || !user) redirect("/dashboard/no-access");
  if (!FLOOR_ROLES.has(active.role)) redirect("/dashboard");

  const locale = getStaffLocale();
  const t = staffTranslator(locale);

  // Re-stamp the chelner's push subscriptions on every floor render so
  // the recipient locale stays in sync with the cookie. Catches the
  // pre-migration-0036 case (subscription row's locale is still NULL)
  // and any drift between devices that didn't see the toggle click.
  // Fire-and-forget — the render must never block on this.
  void syncStaffPushLocaleForCurrentUser(user.id, locale);

  const supabase = createClient();
  const { data: rest } = await supabase
    .from("restaurants")
    .select("has_bar_staff")
    .eq("id", active.restaurant_id)
    .maybeSingle();
  const hasBarStaff = rest?.has_bar_staff ?? true;

  const [notifications, tables] = await Promise.all([
    listActiveNotifications(active.restaurant_id, user.id, locale),
    listTablesWithPending(active.restaurant_id, user.id),
  ]);

  return (
    <div className="min-h-[calc(100vh-64px)] flex flex-col">
      <div className="px-4 sm:px-6 pt-5 pb-3 border-b border-white/10 flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-fine uppercase tracking-wider text-white/50">
            {t("floor_eyebrow")}
          </p>
          <h2 className="text-tagline font-display font-semibold mt-0.5 truncate text-white">
            {active.restaurant.name}
          </h2>
        </div>
        <div className="shrink-0 flex items-center gap-2">
          <StaffLanguageToggle locale={locale} ariaLabel={t("language_aria")} />
          <PushSetup locale={locale} />
        </div>
      </div>

      <FloorLive
        restaurantId={active.restaurant_id}
        initialNotifications={notifications}
        initialTables={tables}
        hasBarStaff={hasBarStaff}
        currentUserId={user.id}
        currentUserRole={active.role}
        locale={locale}
      />
    </div>
  );
}
