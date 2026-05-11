import { redirect } from "next/navigation";

import { InviteForm } from "@/components/dashboard/team/InviteForm";
import { MemberRow } from "@/components/dashboard/team/MemberRow";
import { getActiveMembership, getCurrentUser } from "@/lib/auth/current";
import { listTeam } from "@/lib/dashboard/team";

export const dynamic = "force-dynamic";

export default async function TeamPage() {
  const [user, active] = await Promise.all([
    getCurrentUser(),
    getActiveMembership(),
  ]);
  if (!user) redirect("/sign-in");
  if (!active) redirect("/dashboard/no-access");
  // Only the owner manages the team. Manager and below get bounced home.
  if (active.role !== "owner") redirect("/dashboard");

  const members = await listTeam(active.restaurant_id);

  const owners = members.filter((m) => m.role === "owner");
  const staff = members.filter((m) => m.role !== "owner");

  return (
    <div className="flex flex-col gap-8">
      <header>
        <p className="text-caption text-ink-muted uppercase tracking-wider">
          Echipa
        </p>
        <h2 className="mt-1">Membri</h2>
        <p className="text-caption text-ink-muted mt-1">
          {members.length} {members.length === 1 ? "persoană" : "persoane"} cu
          acces la {active.restaurant.name}
        </p>
      </header>

      <InviteForm />

      <section>
        <h3 className="text-tagline font-display font-semibold mb-3">
          Proprietari
        </h3>
        <ul className="bg-canvas border border-hairline rounded-md divide-y divide-divider">
          {owners.map((m) => (
            <MemberRow
              key={m.id}
              member={m}
              isSelf={m.userId === user.id}
            />
          ))}
        </ul>
      </section>

      <section>
        <h3 className="text-tagline font-display font-semibold mb-3">
          Staff
          <span className="text-caption text-ink-muted ml-2 font-normal">
            {staff.length} {staff.length === 1 ? "membru" : "membri"}
          </span>
        </h3>
        {staff.length === 0 ? (
          <div className="bg-canvas border border-hairline rounded-md p-6">
            <p className="text-body text-ink-80">
              Niciun coleg adăugat încă. Folosește formularul de mai sus ca să
              trimiți prima invitație.
            </p>
          </div>
        ) : (
          <ul className="bg-canvas border border-hairline rounded-md divide-y divide-divider">
            {staff.map((m) => (
              <MemberRow
                key={m.id}
                member={m}
                isSelf={m.userId === user.id}
              />
            ))}
          </ul>
        )}
      </section>

      <p className="text-fine text-ink-muted">
        Invitatul primește un email cu un link unic. La click, ajunge direct în
        aplicație și își setează parola. Linkul expiră în 24h — folosește
        „Retrimite" dacă a expirat.
      </p>
    </div>
  );
}
