import { DashboardNav, type NavItem } from "@/components/dashboard/DashboardNav";
import {
  getActiveMembership,
  getCurrentUser,
  getMyMemberships,
} from "@/lib/auth/current";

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
  if (role === "owner" || role === "manager" || role === "bar") {
    navItems.push({ href: "/dashboard/bar", label: "Bar", icon: "bar" });
  }
  if (role === "owner" || role === "manager") {
    navItems.push({ href: "/dashboard/menu", label: "Meniu", icon: "menu" });
  }
  if (role === "owner") {
    navItems.push({ href: "/dashboard/team", label: "Echipă", icon: "team" });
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
