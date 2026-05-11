// GET /auth/callback?…
//
// Handles every Supabase Auth confirmation flow that lands here:
//
//   * PKCE (sign-up, password reset originated from this site):
//       ?code=xxx  →  exchangeCodeForSession (server-side)
//
//   * Server token-hash (recent Supabase email templates):
//       ?token_hash=xxx&type=invite|recovery|email  →  verifyOtp (server-side)
//
//   * Legacy implicit (admin.inviteUserByEmail when the user has no prior
//     PKCE state — i.e. a brand-new invitee opening the email on a clean
//     browser):
//       URL fragment: #access_token=xxx&refresh_token=xxx&type=invite
//     The fragment never reaches the server, so we render a tiny client
//     handler that parses it and calls setSession.
//
// Order matters: server-side branches return via `redirect()` before the
// page is rendered. The implicit-flow client only mounts when no server
// branch fired.

import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";

import { CallbackClient } from "./CallbackClient";

type EmailOtpType =
  | "invite"
  | "magiclink"
  | "recovery"
  | "signup"
  | "email"
  | "email_change";

function sanitizeNext(next: string | undefined): string {
  if (!next) return "/dashboard";
  if (!next.startsWith("/")) return "/dashboard";
  if (next.startsWith("//")) return "/dashboard";
  return next;
}

export default async function CallbackPage({
  searchParams,
}: {
  searchParams: {
    code?: string;
    token_hash?: string;
    type?: string;
    next?: string;
    error?: string;
    error_description?: string;
  };
}) {
  const next = sanitizeNext(searchParams.next);

  // Surface any explicit error Supabase put on the URL (rare, but possible
  // when the user clicks an already-consumed link).
  if (searchParams.error) {
    const url = new URL("/sign-in", "http://placeholder");
    url.searchParams.set("error", "expired_link");
    redirect(url.pathname + "?" + url.searchParams.toString());
  }

  // --- PKCE flow ---------------------------------------------------------
  if (searchParams.code) {
    const supabase = createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(
      searchParams.code
    );
    if (!error) redirect(next);
    redirect("/sign-in?error=expired_link");
  }

  // --- Server token-hash flow -------------------------------------------
  if (searchParams.token_hash && searchParams.type) {
    const supabase = createClient();
    const { error } = await supabase.auth.verifyOtp({
      token_hash: searchParams.token_hash,
      type: searchParams.type as EmailOtpType,
    });
    if (!error) redirect(next);
    redirect("/sign-in?error=expired_link");
  }

  // --- Implicit flow (fragment) — handled client-side -------------------
  // The fragment isn't visible server-side; mount the client component
  // which reads window.location.hash and calls setSession.
  return <CallbackClient next={next} />;
}
