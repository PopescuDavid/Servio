// Server-only helper for reading the staff RO/EN preference.
//
// The diner side uses a `diner_locale` cookie scoped to `/r/`. The staff
// side mirrors that with a `staff_locale` cookie scoped to `/dashboard/`
// so the chelner's choice persists across page refreshes, devices that
// share the same browser profile, and the Add-to-Home-Screen PWA.
//
// Default: Romanian. We never auto-detect from Accept-Language because
// staff devices live in the restaurant and the manager configures them
// once — picking EN by mistake on a RO floor would be more disruptive
// than the extra tap.

import "server-only";

import { cookies } from "next/headers";

export const STAFF_LOCALE_COOKIE = "staff_locale";

export function getStaffLocale(): "ro-RO" | "en-US" {
  const raw = cookies().get(STAFF_LOCALE_COOKIE)?.value?.toLowerCase() ?? "";
  if (raw.startsWith("en")) return "en-US";
  return "ro-RO";
}
