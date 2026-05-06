"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import {
  ACTIVE_RESTAURANT_COOKIE,
  getMyMemberships,
} from "@/lib/auth/current";

// Sign out and bounce to the sign-in page. Form-action only — never reachable
// via GET (Next.js Server Actions are POST under the hood).
export async function signOut() {
  const supabase = createClient();
  await supabase.auth.signOut();
  // Also drop the active-restaurant cookie so a different user signing in on
  // the same browser starts fresh.
  cookies().delete(ACTIVE_RESTAURANT_COOKIE);
  redirect("/sign-in");
}

// Switch the active restaurant. Validates that the requested restaurant is one
// of the user's memberships before persisting the cookie.
export async function switchRestaurant(formData: FormData) {
  const restaurantId = String(formData.get("restaurant_id") ?? "");
  if (!restaurantId) redirect("/dashboard");

  const memberships = await getMyMemberships();
  const allowed = memberships.some((m) => m.restaurant_id === restaurantId);
  if (!allowed) redirect("/dashboard");

  cookies().set(ACTIVE_RESTAURANT_COOKIE, restaurantId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365, // 1 year
  });
  redirect("/dashboard");
}
