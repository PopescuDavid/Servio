"use server";

// Owner-side team management. Owner ONLY — manager and below can't see this
// page and can't call these actions.
//
// Inviting a new member:
//   1. Resolve / create the auth user.
//      a) If the email already has an account, we reuse it (the existing
//         user may already work at another restaurant — that's fine,
//         memberships are per-restaurant).
//      b) If new, call `auth.admin.inviteUserByEmail()` which both creates
//         the user and emails a magic link.
//   2. Insert a `restaurant_members` row linking that user to the active
//      restaurant with the chosen role. UNIQUE (restaurant_id, user_id)
//      protects against double-insert.
//
// The magic link in the invite email points at Supabase's hosted URL with
// a `redirect_to` of `/auth/callback?next=/dashboard/floor`. The existing
// callback exchanges the token for a session and lands them on the floor.

import { revalidatePath } from "next/cache";

import { createAdminClient } from "@/lib/supabase/admin";
import { getActiveMembership } from "@/lib/auth/current";
import type { Database } from "@/lib/database.types";

type MemberRole = Database["public"]["Enums"]["member_role"];

const INVITABLE_ROLES: MemberRole[] = ["manager", "waiter", "kitchen", "bar"];

export type InviteResult =
  | { ok: true; status: "invited" | "linked"; message: string }
  | { ok: false; error: string };

async function requireOwner() {
  const active = await getActiveMembership();
  if (!active) throw new Error("Neautentificat");
  if (active.role !== "owner") throw new Error("Doar owner-ul poate face asta");
  return active;
}

function originForRedirect(): string {
  // Supabase Auth needs an absolute URL it can append the verification
  // token to. We prefer `NEXT_PUBLIC_SITE_URL` if set, falling back to a
  // localhost default for dev. Production deployments MUST set it.
  return (
    process.env.NEXT_PUBLIC_SITE_URL ??
    process.env.VERCEL_URL?.startsWith("http")
      ? process.env.VERCEL_URL!
      : process.env.VERCEL_URL
        ? `https://${process.env.VERCEL_URL}`
        : "http://localhost:3000"
  );
}

// ---------- invite ---------------------------------------------------------

export async function inviteMember(
  _prev: InviteResult | undefined,
  formData: FormData
): Promise<InviteResult> {
  let active;
  try {
    active = await requireOwner();
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Eroare",
    };
  }

  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  const role = String(formData.get("role") ?? "") as MemberRole;

  if (!email || !email.includes("@")) {
    return { ok: false, error: "Email invalid." };
  }
  if (!INVITABLE_ROLES.includes(role)) {
    return { ok: false, error: "Rol invalid." };
  }

  const admin = createAdminClient();

  // 1) Try to find an existing user with this email so we don't double-create.
  //    The admin API doesn't expose a direct getUserByEmail, so we list and
  //    filter. Cheap enough at v1 scale.
  //
  //    We track `existingConfirmed` separately: a user row that exists but
  //    has never confirmed their email is essentially a leftover from a
  //    canceled / unaccepted earlier invite. Those users have NO PASSWORD
  //    and CANNOT sign in. We must route them through the invite flow again
  //    (which re-sends the email + lets them set a password) — NOT through
  //    the silent "linked" path.
  let existingUserId: string | null = null;
  let existingConfirmed = false;
  {
    let page = 1;
    for (let i = 0; i < 10; i++) {
      const { data, error: listErr } = await admin.auth.admin.listUsers({
        page,
        perPage: 1000,
      });
      if (listErr) break;
      const hit = data?.users?.find((u) => u.email?.toLowerCase() === email);
      if (hit) {
        existingUserId = hit.id;
        existingConfirmed = !!hit.email_confirmed_at;
        break;
      }
      if (!data || data.users.length < 1000) break;
      page++;
    }
  }

  let userId: string;
  let status: "invited" | "linked";

  if (existingUserId && existingConfirmed) {
    // Existing user with a real account — they already have a password and
    // can sign in. Link silently; no email needed.
    userId = existingUserId;
    status = "linked";
  } else {
    // New user OR existing-but-unconfirmed. `inviteUserByEmail` on an
    // unconfirmed user re-sends the email; on a brand-new email it both
    // creates the user and emails a magic link.
    //
    // `redirectTo` lands on the in-app welcome page where they set their
    // password. WITHOUT this step the user has a session but no password,
    // and gets locked out the moment the cookie expires.
    const redirectTo = `${originForRedirect()}/auth/callback?next=/auth/welcome`;
    const { data, error } = await admin.auth.admin.inviteUserByEmail(email, {
      redirectTo,
      data: { invited_by_restaurant: active.restaurant_id, role },
    });
    if (error || !data?.user) {
      return {
        ok: false,
        error:
          error?.message ??
          "Nu am putut trimite invitația. Verifică configurarea email-ului în Supabase.",
      };
    }
    userId = data.user.id;
    status = "invited";
  }

  // 3) Link to the active restaurant. Unique constraint protects against
  //    accidentally double-clicking; we report duplicate as a friendly
  //    message rather than an error.
  const { error: insErr } = await admin.from("restaurant_members").insert({
    restaurant_id: active.restaurant_id,
    user_id: userId,
    role,
    created_by: (await admin.auth.admin.getUserById(active.restaurant_id))
      ? null
      : null, // We don't expose the inviter user_id here — keep it simple.
  });

  if (insErr) {
    if (insErr.code === "23505") {
      return {
        ok: false,
        error: "Această persoană e deja în echipă.",
      };
    }
    return { ok: false, error: "Nu am putut adăuga în echipă." };
  }

  revalidatePath("/dashboard/team");

  return {
    ok: true,
    status,
    message:
      status === "invited"
        ? `Invitația a fost trimisă pe ${email}.`
        : `${email} a fost adăugat (cont existent — va folosi parola actuală).`,
  };
}

// ---------- change role ----------------------------------------------------

export async function changeMemberRole(formData: FormData) {
  const active = await requireOwner();
  const admin = createAdminClient();

  const memberId = String(formData.get("member_id") ?? "");
  const role = String(formData.get("role") ?? "") as MemberRole;
  if (!memberId) throw new Error("ID lipsă");
  if (!INVITABLE_ROLES.includes(role) && role !== "owner") {
    throw new Error("Rol invalid");
  }

  // Last-owner trigger (`app.guard_last_owner`) will block any change that
  // demotes the final owner — we let the DB own that invariant.
  const { error } = await admin
    .from("restaurant_members")
    .update({ role })
    .eq("id", memberId)
    .eq("restaurant_id", active.restaurant_id);
  if (error) throw new Error(error.message);

  revalidatePath("/dashboard/team");
}

// ---------- remove ---------------------------------------------------------

export async function removeMember(formData: FormData) {
  const active = await requireOwner();
  const admin = createAdminClient();

  const memberId = String(formData.get("member_id") ?? "");
  if (!memberId) throw new Error("ID lipsă");

  // We delete only the restaurant_members row — the Supabase auth user
  // stays around (they may be a member of other restaurants, or rejoin
  // later with the same email). The last-owner trigger blocks removing
  // the only owner.
  const { error } = await admin
    .from("restaurant_members")
    .delete()
    .eq("id", memberId)
    .eq("restaurant_id", active.restaurant_id);
  if (error) throw new Error(error.message);

  revalidatePath("/dashboard/team");
}

// ---------- resend invite --------------------------------------------------

export async function resendInvite(formData: FormData) {
  const active = await requireOwner();
  const admin = createAdminClient();

  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  if (!email) throw new Error("Email lipsă");

  const redirectTo = `${originForRedirect()}/auth/callback?next=/auth/welcome`;

  // `inviteUserByEmail` on an existing-unconfirmed user re-sends the email
  // without creating a duplicate row. Lands on /auth/welcome so they set
  // a password on first arrival.
  const { error } = await admin.auth.admin.inviteUserByEmail(email, {
    redirectTo,
    data: { invited_by_restaurant: active.restaurant_id },
  });
  if (error) {
    // If the user is already confirmed, Supabase returns an error rather
    // than re-sending. That's actually correct behavior — surface it.
    throw new Error(error.message);
  }

  revalidatePath("/dashboard/team");
}
