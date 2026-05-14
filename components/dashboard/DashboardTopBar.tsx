import { DashboardNav, type NavItem } from "@/components/dashboard/DashboardNav";
import {
  getActiveMembership,
  getCurrentUser,
  getMyMemberships,
} from "@/lib/auth/current";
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
  // Each role only sees the surfaces it can act on.
  const navItems: NavItem[] = [];
  if (role && role !== "waiter" && role !== "kitchen" && role !== "bar") {
    navItems.push({ href: "/dashboard", label: "Sumar", icon: "dashboard" });
  }
  if (role === "owner" || role === "manager" || role === "waiter") {
    navItems.push({ href: "/dashboard/floor", label: "Sala", icon: "floor" });
  }
  if (role === "owner" || role === "manager" || role === "kitchen") {
    navItems.push({
      href: "/dashboard/kitchen",
      label: "Bucătărie",
      icon: "kitchen",
    });
  }
  if (
    hasBarStaff &&
    (role === "owner" || role === "manager" || role === "bar")
  ) {
    navItems.push({ href: "/dashboard/bar", label: "Bar", icon: "bar" });
  }
  if (role === "owner" || role === "manager") {
    navItems.push({ href: "/dashboard/menu", label: "Meniu", icon: "menu" });
  }
  if (role === "owner") {
    navItems.push({
      href: "/dashboard/settings",
      label: "Setări",
      icon: "settings",
    });
  }

  return (
    <DashboardNav
      user={user ? { email: user.email ?? "" } : null}
      memberships={memberships}
      active={active}
      navItems={navItems}
    />
  );
}
