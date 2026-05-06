// GET /auth/callback?code=xxx
//
// Hit by the Supabase confirmation email link. Exchanges the OTP code for a
// session cookie, then bounces to /dashboard. If the code is missing or
// invalid (expired link, tampered URL), we send the user to /sign-in with an
// error banner.
import { NextResponse, type NextRequest } from "next/server";

import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next") ?? "/dashboard";

  if (!code) {
    const url = new URL("/sign-in", origin);
    url.searchParams.set("error", "missing_code");
    return NextResponse.redirect(url);
  }

  const supabase = createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    const url = new URL("/sign-in", origin);
    url.searchParams.set("error", "expired_link");
    return NextResponse.redirect(url);
  }

  // `next` may be controlled — only honor relative paths.
  const safeNext =
    next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
  return NextResponse.redirect(new URL(safeNext, origin));
}
