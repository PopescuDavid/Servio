import Link from "next/link";
import { redirect } from "next/navigation";

import {
  getActiveMembership,
  getCurrentUser,
} from "@/lib/auth/current";

export default async function DashboardHome() {
  const [user, active] = await Promise.all([
    getCurrentUser(),
    getActiveMembership(),
  ]);

  // Middleware should have caught this — belt-and-braces.
  if (!user) redirect("/sign-in");
  if (!active) redirect("/dashboard/no-access");

  return (
    <div className="flex flex-col gap-8 max-w-text">
      <div>
        <p className="text-caption text-ink-muted uppercase tracking-wider">
          Signed in to
        </p>
        <h2 className="mt-1">{active.restaurant.name}</h2>
        <p className="text-lead text-ink-80 mt-3">
          You are <strong>{active.role}</strong> here. Manage menu, tables,
          sessions, orders, and analytics from this dashboard.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Card
          title="Menu"
          body="Categories, items, prices, options, allergens. Coming next."
          disabled
        />
        <Card
          title="Tables"
          body="QR codes, capacity, active sessions. Coming next."
          disabled
        />
        <Card
          title="Orders"
          body="Pending, paid, in prep, served. Coming next."
          disabled
        />
        <Card
          title="Kitchen display"
          body="Live ticket queue filtered by station."
          href="/dashboard/kitchen"
        />
      </div>
    </div>
  );
}

function Card({
  title,
  body,
  href,
  disabled,
}: {
  title: string;
  body: string;
  href?: string;
  disabled?: boolean;
}) {
  const inner = (
    <div
      className={`bg-canvas border border-hairline rounded-md p-6 h-full ${
        disabled ? "opacity-60" : "hover:border-ink/30 transition-colors"
      }`}
    >
      <h3 className="text-display-md mb-2">{title}</h3>
      <p className="text-body text-ink-80">{body}</p>
    </div>
  );
  if (disabled || !href) return inner;
  return <Link href={href}>{inner}</Link>;
}
