import { redirect } from "next/navigation";

import {
  getCurrentUser,
  getMyMemberships,
} from "@/lib/auth/current";

export const metadata = {
  title: "No access · Dashboard",
};

export default async function NoAccessPage() {
  const [user, memberships] = await Promise.all([
    getCurrentUser(),
    getMyMemberships(),
  ]);

  if (!user) redirect("/sign-in");
  // If they actually have memberships, send them home.
  if (memberships.length > 0) redirect("/dashboard");

  return (
    <div className="max-w-text flex flex-col gap-6">
      <h2>You&apos;re signed in, but not on a team yet</h2>
      <p className="text-lead text-ink-80">
        Your account <strong>{user.email}</strong> isn&apos;t linked to any
        restaurant. Ask your owner or manager to invite this email from their
        dashboard, then refresh.
      </p>
      <div className="bg-canvas border border-hairline rounded-md p-6 text-ink-80">
        <p className="text-caption text-ink-muted uppercase tracking-wider mb-2">
          For owners during setup
        </p>
        <p className="text-body">
          Bind your user to your restaurant via the Supabase SQL editor:
        </p>
        <pre className="mt-3 bg-parchment text-fine font-mono p-4 rounded-sm overflow-x-auto">
          {`insert into public.restaurant_members (restaurant_id, user_id, role)
select r.id, u.id, 'owner'
from public.restaurants r, auth.users u
where r.slug = 'maison' and u.email = '${user.email}';`}
        </pre>
      </div>
    </div>
  );
}
