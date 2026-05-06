"use server";

import { headers } from "next/headers";

import { createClient } from "@/lib/supabase/server";

export type SignUpState =
  | { status: "idle" }
  | { status: "error"; error: string }
  | { status: "sent"; email: string };

function siteOrigin(): string {
  // Prefer the request's own origin so dev (localhost), preview, and prod all
  // self-resolve. Falls back to NEXT_PUBLIC_SITE_URL if set.
  const h = headers();
  const proto = h.get("x-forwarded-proto") ?? "http";
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (host) return `${proto}://${host}`;
  return process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
}

export async function signUp(
  _prev: SignUpState,
  formData: FormData
): Promise<SignUpState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");

  if (!email || !password) {
    return { status: "error", error: "Email and password are required." };
  }
  if (password.length < 8) {
    return {
      status: "error",
      error: "Password must be at least 8 characters.",
    };
  }
  if (password !== confirm) {
    return { status: "error", error: "Passwords do not match." };
  }

  const supabase = createClient();
  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${siteOrigin()}/auth/callback`,
    },
  });

  if (error) {
    return { status: "error", error: "Could not create account. Try again." };
  }

  // Supabase returns success even when the email already exists (anti-
  // enumeration default). We mirror that — same UI either way.
  return { status: "sent", email };
}
