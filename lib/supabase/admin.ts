// Service-role Supabase client. SERVER-ONLY.
//
// Bypasses RLS — use it ONLY for:
//   * The diner order-placement server action (which re-validates tenancy
//     in app code because the diner has no auth.uid()).
//   * Provisioning a new restaurant tenant.
//   * Background jobs that already run trusted SQL.
//
// `import "server-only"` makes accidental client-component imports a build error.
import "server-only";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/database.types";

let cached: ReturnType<typeof createSupabaseClient<Database>> | null = null;

export function createAdminClient() {
  if (cached) return cached;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secretKey) {
    throw new Error(
      "Secret Supabase env missing: NEXT_PUBLIC_SUPABASE_URL and " +
        "SUPABASE_SECRET_KEY must be set in server-side env."
    );
  }

  cached = createSupabaseClient<Database>(url, secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
    global: {
      headers: { "x-srm-client": "admin" },
    },
  });
  return cached;
}
