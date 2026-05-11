// Refresh Supabase auth cookies on every request that hits the middleware,
// then enforce the dashboard / auth-page redirect rules.
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import type { Database } from "@/lib/database.types";

type CookieToSet = { name: string; value: string; options: CookieOptions };

// Routes that REQUIRE the user to be signed in.
const PROTECTED_PREFIXES = ["/dashboard"];

// Routes that should NOT be visible to a signed-in user.
const ANON_ONLY_PATHS = new Set([
  "/sign-in",
  "/sign-up",
  "/staff/sign-in",
  "/auth/forgot-password",
]);

// Sanitize a `next` query param to a safe relative path (open-redirect defense).
// Path-aware default: arriving from /staff/sign-in implies a staff device,
// so the post-auth landing should be the floor view, not the analytics
// dashboard. Anything else defaults to /dashboard.
function sanitizeNext(next: string | null, currentPath?: string): string {
  const fallback =
    currentPath === "/staff/sign-in" ? "/dashboard/floor" : "/dashboard";
  if (!next) return fallback;
  if (!next.startsWith("/")) return fallback;
  if (next.startsWith("//")) return fallback;
  return next;
}

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !publishableKey) {
    if (process.env.NODE_ENV !== "production") {
      // eslint-disable-next-line no-console
      console.warn("[supabase/middleware] env missing — skipping auth refresh");
    }
    return response;
  }

  const supabase = createServerClient<Database>(url, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: CookieToSet[]) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        );
      },
    },
  });

  // IMPORTANT: getUser() is what triggers the cookie refresh. Don't drop it.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const path = request.nextUrl.pathname;
  const isProtected = PROTECTED_PREFIXES.some(
    (p) => path === p || path.startsWith(`${p}/`)
  );

  // Anon → dashboard ⇒ bounce to /sign-in?next=<path>.
  if (!user && isProtected) {
    const signIn = new URL("/sign-in", request.url);
    signIn.searchParams.set("next", path + request.nextUrl.search);
    return NextResponse.redirect(signIn);
  }

  // Signed in → /sign-in, /sign-up, /auth/forgot-password ⇒ go to dashboard.
  // /staff/sign-in → /dashboard/floor (path-aware default).
  if (user && ANON_ONLY_PATHS.has(path)) {
    const next = sanitizeNext(
      request.nextUrl.searchParams.get("next"),
      path
    );
    return NextResponse.redirect(new URL(next, request.url));
  }

  return response;
}
