import { redirect } from "next/navigation";

import { BarStaffToggle } from "@/components/dashboard/settings/BarStaffToggle";
import { RestaurantLogoUploader } from "@/components/dashboard/settings/RestaurantLogoUploader";
import { InviteForm } from "@/components/dashboard/team/InviteForm";
import { MemberRow } from "@/components/dashboard/team/MemberRow";
import { getActiveMembership, getCurrentUser } from "@/lib/auth/current";
import { listTeam } from "@/lib/dashboard/team";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

// Restaurant settings + team management live on the same screen. Both are
// owner-only and both describe "how this restaurant is configured", so
// keeping them together gives the owner a single page to manage anything
// that isn't a daily operational concern. Manager and below get bounced
// home.
export default async function SettingsPage() {
  const [user, active] = await Promise.all([
    getCurrentUser(),
    getActiveMembership(),
  ]);
  if (!user) redirect("/sign-in");
  if (!active) redirect("/dashboard/no-access");
  if (active.role !== "owner") redirect("/dashboard");

  const supabase = createClient();
  const [{ data: rest }, members] = await Promise.all([
    supabase
      .from("restaurants")
      .select("has_bar_staff, logo_url")
      .eq("id", active.restaurant_id)
      .maybeSingle(),
    listTeam(active.restaurant_id),
  ]);
  const hasBarStaff = rest?.has_bar_staff ?? true;
  const logoUrl = rest?.logo_url ?? null;
  // Same single-letter fallback the dashboard top bar uses — keeps the
  // visual identity consistent before any logo has been uploaded.
  const brandInitial =
    active.restaurant.name.trim().charAt(0).toUpperCase() || "?";

  const owners = members.filter((m) => m.role === "owner");
  const staff = members.filter((m) => m.role !== "owner");

  return (
    <div className="flex flex-col gap-10">
      <header>
        <p className="text-caption text-ink-muted uppercase tracking-wider">
          Setări
        </p>
        <h2 className="mt-1">{active.restaurant.name}</h2>
        <p className="text-caption text-ink-muted mt-1">
          Configurația restaurantului și membrii cu acces în dashboard.
        </p>
      </header>

      <section className="flex flex-col gap-3">
        <div>
          <h3 className="text-tagline font-display font-semibold">
            Logo restaurant
          </h3>
          <p className="text-fine text-ink-muted mt-0.5">
            Imaginea care identifică restaurantul în dashboard și pe meniul
            clientului.
          </p>
        </div>
        <RestaurantLogoUploader
          initialUrl={logoUrl}
          brandInitial={brandInitial}
          restaurantName={active.restaurant.name}
        />
      </section>

      <section className="flex flex-col gap-3">
        <div>
          <h3 className="text-tagline font-display font-semibold">
            Operațiuni
          </h3>
          <p className="text-fine text-ink-muted mt-0.5">
            Cum sunt servite băuturile în acest restaurant.
          </p>
        </div>
        <BarStaffToggle hasBarStaff={hasBarStaff} />
      </section>

      <section className="flex flex-col gap-4">
        <div>
          <h3 className="text-tagline font-display font-semibold">
            Echipă
          </h3>
          <p className="text-fine text-ink-muted mt-0.5">
            {members.length} {members.length === 1 ? "persoană" : "persoane"}{" "}
            cu acces la {active.restaurant.name}.
          </p>
        </div>

        <InviteForm />

        <div className="flex flex-col gap-6 mt-2">
          <div>
            <h4 className="text-body font-semibold mb-3">Proprietari</h4>
            <ul className="bg-canvas border border-hairline rounded-md divide-y divide-divider">
              {owners.map((m) => (
                <MemberRow
                  key={m.id}
                  member={m}
                  isSelf={m.userId === user.id}
                />
              ))}
            </ul>
          </div>

          <div>
            <h4 className="text-body font-semibold mb-3">
              Staff
              <span className="text-caption text-ink-muted ml-2 font-normal">
                {staff.length} {staff.length === 1 ? "membru" : "membri"}
              </span>
            </h4>
            {staff.length === 0 ? (
              <div className="bg-canvas border border-hairline rounded-md p-6">
                <p className="text-body text-ink-80">
                  Niciun coleg adăugat încă. Folosește formularul de mai sus
                  ca să trimiți prima invitație.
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
          </div>
        </div>

        <p className="text-fine text-ink-muted">
          Invitatul primește un email cu un link unic. La click, ajunge direct
          în aplicație și își setează parola. Linkul expiră în 24h — folosește
          „Retrimite" dacă a expirat.
        </p>
      </section>
    </div>
  );
}
