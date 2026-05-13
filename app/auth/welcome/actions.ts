"use server";

// Server action invoked by the welcome page's form. Validates the new
// password, sets it via `auth.updateUser`, and routes the staff member to
// the right landing page for their role.

import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import { getActiveMembership } from "@/lib/auth/current";
import type { Database } from "@/lib/database.types";

type Role = Database["public"]["Enums"]["member_role"];

export type WelcomeState = { error?: string };

// Where does each role land after setup? Mirrors the convention used by
// /staff/sign-in so an invitee's first-time landing matches what they get
// later when they sign in with the password they just set.
function homeForRole(role: Role): string {
  switch (role) {
    case "owner":
    case "manager":
      return "/dashboard";
    case "waiter":
    case "kitchen":
    case "bar":
    default:
      return "/dashboard/floor";
  }
}

export async function setupPassword(
  _prev: WelcomeState,
  formData: FormData
): Promise<WelcomeState> {
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");

  if (password.length < 8) {
    return { error: "Parola trebuie să aibă cel puțin 8 caractere." };
  }
  if (password !== confirm) {
    return { error: "Cele două parole nu coincid." };
  }

  const supabase = createClient();

  // Must have a live session — the invite-confirm callback created one
  // moments ago. Fail loud if not (e.g. direct hit on /auth/welcome without
  // a valid token chain).
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return {
      error:
        "Sesiunea a expirat. Roagă proprietarul restaurantului să trimită o invitație nouă.",
    };
  }

  const { error: updateError } = await supabase.auth.updateUser({ password });
  if (updateError) {
    return {
      error:
        "Nu am putut seta parola. Linkul de invitație poate fi expirat — roagă proprietarul să retrimită invitația.",
    };
  }

  // Re-read role from the DB rather than trusting the hidden form field.
  const active = await getActiveMembership();
  const destination = active ? homeForRole(active.role) : "/dashboard";
  redirect(destination);
}
