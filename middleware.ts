// Next.js root middleware: refreshes Supabase auth cookies and enforces the
// dashboard / auth-page redirect rules. Diner routes
// (`/r/[slug]/table/[tableCode]`) deliberately skip this — they don't use
// Supabase Auth, they use the table-session cookie which is validated inside
// the order-placement server action.
import type { NextRequest } from "next/server";

import { updateSession } from "@/lib/supabase/middleware";

export async function middleware(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/sign-in",
    "/sign-up",
    "/staff/:path*",
    "/auth/:path*",
  ],
};
