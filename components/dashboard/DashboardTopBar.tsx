import {
  DashboardNav,
  type NavItem,
  type NavLabels,
} from "@/components/dashboard/DashboardNav";
import {
  getActiveMembership,
  getCurrentUser,
  getMyMemberships,
} from "@/lib/auth/current";
import { staffTranslator } from "@/lib/staff/i18n";
import { getStaffLocale } from "@/lib/staff/locale";
import { createClient } from "@/lib/supabase/server";

// Server component — fetches the auth + membership context once per
// request and hands a fully-resolved nav model to the interactive
// client component. We compute the navigation items here (cheap, role
// is already in hand) so the client doesn't need to know the role
// matrix; it just renders what it's given.

export async function DashboardTopBar() {
  const [user, memberships, active] = await Promise.all([
    getCurrentUser(),
    getMyMemberships(),
    getActiveMembership(),
  ]);

  const role = active?.role;
  // Two translators in flight: the cookie-driven one for surfaces that
  // actually expose the RO/EN toggle (floor, summary, menu, settings),
  // and a RO-pinned one we pass alongside so the client component can
  // fall back to Romanian on /dashboard/bar and /dashboard/kitchen.
  // Those station boards don't expose the toggle, so flipping EN on
  // /floor shouldn't flip the chrome the kitchen / bar staff see while
  // they walk past it.
  const t = staffTranslator(getStaffLocale());
  const tRo = staffTranslator("ro-RO");

  // Per-restaurant config: when the owner has flagged "no dedicated
  // bartender" the bar workflow lives on the floor view (waiter handles
  // drinks). The Bar tab is hidden entirely in that case so nobody —
  // including owner/manager — lands on a page that doesn't reflect how
  // this restaurant actually operates. Default to `true` so a missing
  // row (RLS-hidden, fresh insert) never accidentally hides the tab.
  let hasBarStaff = true;
  if (active) {
    const supabase = createClient();
    const { data: rest } = await supabase
      .from("restaurants")
      .select("has_bar_staff")
      .eq("id", active.restaurant_id)
      .maybeSingle();
    hasBarStaff = rest?.has_bar_staff ?? true;
  }

  // Ordered: home/summary → operations (most-used) → config → admin.
  // Each role only sees the surfaces it can act on. We build the
  // translated set + a parallel RO baseline; the client component
  // picks per-pathname.
  type Tr = typeof t;
  const buildNavItems = (tr: Tr): NavItem[] => {
    const items: NavItem[] = [];
    if (role && role !== "waiter" && role !== "kitchen" && role !== "bar") {
      items.push({ href: "/dashboard", label: tr("nav_summary"), icon: "dashboard" });
    }
    if (role === "owner" || role === "manager" || role === "waiter") {
      items.push({ href: "/dashboard/floor", label: tr("nav_floor"), icon: "floor" });
    }
    if (role === "owner" || role === "manager" || role === "kitchen") {
      items.push({
        href: "/dashboard/kitchen",
        label: tr("nav_kitchen"),
        icon: "kitchen",
      });
    }
    if (
      hasBarStaff &&
      (role === "owner" || role === "manager" || role === "bar")
    ) {
      items.push({ href: "/dashboard/bar", label: tr("nav_bar"), icon: "bar" });
    }
    if (role === "owner" || role === "manager") {
      items.push({ href: "/dashboard/menu", label: tr("nav_menu"), icon: "menu" });
    }
    if (role === "owner") {
      items.push({
        href: "/dashboard/settings",
        label: tr("nav_settings"),
        icon: "settings",
      });
    }
    return items;
  };

  const buildLabels = (tr: Tr): NavLabels => ({
    signedInAs: tr("nav_signed_in_as"),
    signOut: tr("nav_sign_out"),
    restaurant: tr("nav_restaurant"),
    role: tr("nav_role"),
    activeRestaurant: tr("nav_active_restaurant"),
    accountMenu: tr("nav_account_menu"),
    openMenu: tr("nav_open_menu"),
    closeMenu: tr("nav_close_menu"),
    mainNav: tr("nav_main_nav"),
    roleOwner: tr("nav_role_owner"),
    roleManager: tr("nav_role_manager"),
    roleWaiter: tr("nav_role_waiter"),
    roleKitchen: tr("nav_role_kitchen"),
    roleBar: tr("nav_role_bar"),
  });

  return (
    <DashboardNav
      user={user ? { email: user.email ?? "" } : null}
      memberships={memberships}
      active={active}
      navItems={buildNavItems(t)}
      labels={buildLabels(t)}
      navItemsRo={buildNavItems(tRo)}
      labelsRo={buildLabels(tRo)}
    />
  );
}
