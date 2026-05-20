// Server-only reads for the team management page.
//
// Joins `restaurant_members` with the corresponding `auth.users` row (via
// admin client — auth.users is not selectable from the authenticated
// client) to surface display-friendly emails on the team list.

import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/database.types";

type MemberRole = Database["public"]["Enums"]["member_role"];

export type TeamMember = {
  id: string;
  userId: string | null;
  email: string;
  role: MemberRole;
  // When Supabase says the user is still in the invited-but-not-confirmed
  // state we surface that on the UI as "Invitație trimisă" so the owner
  // knows to nudge them.
  invitedNotConfirmed: boolean;
  createdAt: string;
};

export type UserInfo = { email: string; confirmed: boolean };

// Resolve email + confirmation state for a set of auth user ids by paging
// through the admin user list. Shared by the team list and analytics
// surfaces — auth.users is not selectable from the authenticated client,
// so this is the only way to get the data in bulk.
//
// Returns an empty Map when given no ids. Safe to call with duplicates.
export async function getUsersByIds(
  userIds: string[]
): Promise<Map<string, UserInfo>> {
  const out = new Map<string, UserInfo>();
  if (userIds.length === 0) return out;

  const wanted = new Set(userIds);
  const admin = createAdminClient();

  // Pull in pages of 1000. We never expect more than a couple thousand,
  // even in mature SaaS state. For larger scale we'd switch to a custom
  // RPC that joins to auth.users server-side.
  let page = 1;
  const perPage = 1000;
  for (let i = 0; i < 10; i++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
    if (error) break;
    for (const u of data?.users ?? []) {
      if (wanted.has(u.id)) {
        out.set(u.id, {
          email: u.email ?? "",
          confirmed: !!u.email_confirmed_at || !!u.confirmed_at,
        });
      }
    }
    if (!data || data.users.length < perPage) break;
    page++;
  }

  return out;
}

export async function listTeam(restaurantId: string): Promise<TeamMember[]> {
  const supabase = createClient();

  const { data: rows, error } = await supabase
    .from("restaurant_members")
    .select("id, user_id, role, created_at")
    .eq("restaurant_id", restaurantId)
    .order("created_at", { ascending: true });
  if (error) throw error;
  if (!rows || rows.length === 0) return [];

  const userIds = rows
    .map((r) => r.user_id)
    .filter((id): id is string => !!id);
  const userById = await getUsersByIds(userIds);

  return rows.map((r) => {
    const info = r.user_id ? userById.get(r.user_id) : undefined;
    return {
      id: r.id,
      userId: r.user_id,
      email: info?.email ?? "(necunoscut)",
      role: r.role,
      invitedNotConfirmed: info ? !info.confirmed : false,
      createdAt: r.created_at,
    };
  });
}
