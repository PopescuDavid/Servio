"use server";

// Dedicated sign-in action for restaurant staff (waiter / kitchen / bar /
// manager / owner-who-prefers-the-mobile-flow). Same Supabase auth backend
// as `/sign-in`, just routed to land on the floor view by default.
//
// We deliberately do NOT gate which roles can use this endpoint — owners
// also need to occasionally sign in on a tablet next to the bar. Routing
// happens after auth based on the *resolved* role.

import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";

export type StaffSignInState = { error?: string };

function sanitizeNext(next: FormDataEntryValue | null): string {
  if (typeof next !== "string") return "/dashboard/floor";
  if (!next.startsWith("/")) return "/dashboard/floor";
  if (next.startsWith("//")) return "/dashboard/floor";
  return next;
}

export async function staffSignIn(
  _prev: StaffSignInState,
  formData: FormData
): Promise<StaffSignInState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const next = sanitizeNext(formData.get("next"));

  if (!email || !password) {
    return { error: "Email și parolă obligatorii." };
  }

  const supabase = createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    // Generic message — anti-enumeration.
    return { error: "Email sau parolă incorectă." };
  }

  // Land on the floor by default. The /dashboard root will re-redirect to
  // /floor for role=waiter; for owner/manager it stays on the page they're
  // sent to (which is /dashboard/floor here — owners can navigate elsewhere
  // via the top bar). This is the right default for a "staff" entry point.
  redirect(next);
}
