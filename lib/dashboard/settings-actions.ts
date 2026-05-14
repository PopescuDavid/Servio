"use server";

// Owner-only mutations for restaurant-level settings.
//
// Each action:
//   1. Resolves the active membership server-side (cookie, never the form).
//   2. Asserts the role is owner — manager and below cannot change
//      restaurant-wide configuration.
//   3. Writes via the authenticated Supabase client. RLS re-enforces
//      tenant isolation on top of our role check (defense in depth).
//   4. Revalidates the surfaces that read the flag.
//
// Currently exposes `setHasBarStaff`. The same module is the natural home
// for future restaurant-settings actions (currency, locale, taxes, etc.)
// when we expose those in the dashboard.

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import { getActiveMembership } from "@/lib/auth/current";

async function requireOwner() {
  const active = await getActiveMembership();
  if (!active) redirect("/dashboard/no-access");
  if (active.role !== "owner") redirect("/dashboard");
  return active;
}

export async function setHasBarStaff(formData: FormData) {
  const active = await requireOwner();
  const supabase = createClient();

  // Hidden input posts the desired new state — read-modify-write avoided.
  const next = formData.get("next") === "true";

  const { error } = await supabase
    .from("restaurants")
    .update({ has_bar_staff: next })
    .eq("id", active.restaurant_id);
  if (error) throw error;

  // Settings page is where the toggle lives; floor + bar pages read the
  // flag and adjust their workflow (waiter-handles-bar vs dedicated bar).
  revalidatePath("/dashboard/settings");
  revalidatePath("/dashboard/floor");
  revalidatePath("/dashboard/bar");
}
