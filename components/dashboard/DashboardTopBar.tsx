import Link from "next/link";

import { RestaurantSwitcher } from "@/components/dashboard/RestaurantSwitcher";
import { SignOutButton } from "@/components/dashboard/SignOutButton";
import {
  getActiveMembership,
  getCurrentUser,
  getMyMemberships,
} from "@/lib/auth/current";

export async function DashboardTopBar() {
  const [user, memberships, active] = await Promise.all([
    getCurrentUser(),
    getMyMemberships(),
    getActiveMembership(),
  ]);

  return (
    <header className="h-nav bg-black text-white flex items-center px-6 sticky top-0 z-50">
      <Link
        href="/dashboard"
        className="font-display font-semibold text-[17px] mr-auto flex items-center gap-3"
      >
        <span>{active?.restaurant.brand_mark || "◆ Smart Restaurant"}</span>
        <span className="text-white/40">·</span>
        <span className="text-white/85">Dashboard</span>
      </Link>

      {active ? (
        <nav className="flex gap-4 text-caption text-white/85 mr-6">
          {active.role !== "waiter" ? (
            <Link href="/dashboard">Overview</Link>
          ) : null}
          {active.role === "owner" ||
          active.role === "manager" ||
          active.role === "waiter" ? (
            <Link href="/dashboard/floor">Sala</Link>
          ) : null}
          {active.role === "owner" || active.role === "manager" ? (
            <Link href="/dashboard/menu">Meniu</Link>
          ) : null}
          {active.role === "owner" ? (
            <Link href="/dashboard/team">Echipă</Link>
          ) : null}
          <Link href="/dashboard/kitchen">Kitchen</Link>
        </nav>
      ) : null}

      <div className="flex items-center gap-4">
        {memberships.length > 1 && active ? (
          <RestaurantSwitcher
            memberships={memberships}
            activeId={active.restaurant_id}
          />
        ) : null}

        {active ? (
          <span className="text-fine uppercase tracking-wider px-2 py-1 rounded-sm bg-white/10 text-white">
            {active.role}
          </span>
        ) : null}

        {user ? (
          <span className="text-caption text-white/70 hidden sm:inline">
            {user.email}
          </span>
        ) : null}

        <SignOutButton />
      </div>
    </header>
  );
}
