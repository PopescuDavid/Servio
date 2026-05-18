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

  // Drop this user's push subscriptions BEFORE the auth cookies vanish.
  // Web Push endpoints are bound to the browser, not the user session, so
  // without this cleanup `sendPushToRestaurant` would keep delivering
  // OS-level alerts to a phone whose owner explicitly logged out —
  // leaking order details to whoever holds the device next. RLS DELETE
  // on push_subscriptions is gated by `user_id = auth.uid()`, which means
  // we must run the delete while the session is still alive (i.e. before
  // calling `auth.signOut()`).
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) {
    const { error } = await supabase
      .from("push_subscriptions")
      .delete()
      .eq("user_id", user.id);
    if (error) {
      // Soft-fail: a failed cleanup must not block sign-out. The owner can
      // still revoke OS notification permission manually, and the next
      // 404/410 from the push provider will prune the row anyway.
      // eslint-disable-next-line no-console
      console.warn("[signOut] failed to drop push subscriptions", error);
    }
  }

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
