"use server";

import { headers } from "next/headers";

import { createClient } from "@/lib/supabase/server";

export type ForgotState =
  | { status: "idle" }
  | { status: "error"; error: string }
  | { status: "sent"; email: string };

function siteOrigin(): string {
  const h = headers();
  const proto = h.get("x-forwarded-proto") ?? "http";
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (host) return `${proto}://${host}`;
  return process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
}

export async function requestPasswordReset(
  _prev: ForgotState,
  formData: FormData
): Promise<ForgotState> {
  const email = String(formData.get("email") ?? "").trim();
  if (!email) {
    return { status: "error", error: "Email is required." };
  }

  const supabase = createClient();
  // Send the user through /auth/callback so the recovery `code` is exchanged
  // for a session BEFORE they land on the new-password form. Without this,
  // updateUser({ password }) on /auth/reset-password fails because there's no
  // recovery session yet.
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${siteOrigin()}/auth/callback?next=/auth/reset-password`,
  });

  if (error) {
    // Generic — don't disclose whether the email exists.
    return { status: "sent", email };
  }
  return { status: "sent", email };
}
