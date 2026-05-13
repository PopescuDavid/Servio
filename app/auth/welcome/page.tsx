// /auth/welcome — first-time onboarding for an invited staff member.
//
// The invite email link routes through /auth/callback?next=/auth/welcome.
// By the time we get here the user has a live session but no password set
// yet (Supabase admin's `inviteUserByEmail` creates the account without one).
// This page hard-requires the new password before letting them reach the
// dashboard — otherwise their session expires later and they're locked out.
//
// Direct hits without a session bounce to /staff/sign-in. Authenticated
// users without a membership row (inviter mis-step) land on /dashboard/no-access.

import { redirect } from "next/navigation";

import { AuthCard } from "@/components/auth/AuthCard";
import { getActiveMembership, getCurrentUser } from "@/lib/auth/current";
import type { Database } from "@/lib/database.types";

import { WelcomeForm } from "./WelcomeForm";

type Role = Database["public"]["Enums"]["member_role"];

const ROLE_LABEL_RO: Record<Role, string> = {
  owner: "Proprietar",
  manager: "Manager",
  waiter: "Chelner",
  kitchen: "Bucătărie",
  bar: "Bar",
};

export const metadata = {
  title: "Bun venit · Smart Restaurant Menu",
};

export default async function WelcomePage() {
  const [user, active] = await Promise.all([
    getCurrentUser(),
    getActiveMembership(),
  ]);

  if (!user) redirect("/staff/sign-in");
  if (!active) redirect("/dashboard/no-access");

  const roleLabel = ROLE_LABEL_RO[active.role] ?? active.role;

  return (
    <AuthCard
      title={`Bun venit la ${active.restaurant.name}`}
      subtitle={`Te-am adăugat ca ${roleLabel}. Setează-ți o parolă ca să-ți poți accesa contul oricând.`}
    >
      <WelcomeForm role={active.role} />
    </AuthCard>
  );
}
