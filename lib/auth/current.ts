// Server-only helpers for "who is the current user, what restaurant are they
// looking at, and what's their role here?". Used by the dashboard layout and
// every authenticated server action.
import "server-only";

import { cookies } from "next/headers";
import { cache } from "react";

import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/database.types";

export const ACTIVE_RESTAURANT_COOKIE = "srm_active_restaurant";

type MemberRole = Database["public"]["Enums"]["member_role"];

export type Membership = {
  restaurant_id: string;
  role: MemberRole;
  restaurant: {
    id: string;
    slug: string;
    name: string;
    brand_mark: string;
    // Uploaded restaurant logo. NULL when no logo has been set — the
    // dashboard top bar falls back to the brand_mark letter, so this
    // is purely additive for existing restaurants.
    logo_url: string | null;
  };
};

// `cache` dedupes the call within a single React request — calling
// `getCurrentUser()` from layout AND page issues only one auth lookup.
export const getCurrentUser = cache(async () => {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
});

export const getMyMemberships = cache(async (): Promise<Membership[]> => {
  const user = await getCurrentUser();
  if (!user) return [];

  const supabase = createClient();

  // Two queries instead of a join: the generated FK type for restaurant_id
  // resolves to BOTH the `restaurants` table AND the `public_restaurants`
  // view, so a nested select gives `never`. Two queries cost a single extra
  // round-trip and are unambiguous.
  const { data: rows, error } = await supabase
    .from("restaurant_members")
    .select("restaurant_id, role")
    .eq("user_id", user.id)
    .order("created_at", { ascending: true });

  if (error || !rows || rows.length === 0) return [];

  const restaurantIds = rows.map((r) => r.restaurant_id);
  const { data: restaurants, error: restaurantsError } = await supabase
    .from("restaurants")
    .select("id, slug, name, brand_mark, logo_url")
    .in("id", restaurantIds);

  if (restaurantsError || !restaurants) return [];

  const byId = new Map(restaurants.map((r) => [r.id, r]));
  const memberships: Membership[] = [];
  for (const row of rows) {
    const restaurant = byId.get(row.restaurant_id);
    if (!restaurant) continue; // RLS could hide it; skip rather than crash.
    memberships.push({
      restaurant_id: row.restaurant_id,
      role: row.role,
      restaurant,
    });
  }
  return memberships;
});

// Resolve the membership the user is currently "looking at". Reads the
// `srm_active_restaurant` cookie if set; falls back to the first membership.
// Validates the cookied id IS one of the user's memberships (defense against
// a tampered cookie).
export const getActiveMembership = cache(
  async (): Promise<Membership | null> => {
    const memberships = await getMyMemberships();
    if (memberships.length === 0) return null;

    const cookieStore = cookies();
    const wanted = cookieStore.get(ACTIVE_RESTAURANT_COOKIE)?.value;
    if (wanted) {
      const found = memberships.find((m) => m.restaurant_id === wanted);
      if (found) return found;
    }
    return memberships[0];
  }
);
