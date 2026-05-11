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

export async function listTeam(restaurantId: string): Promise<TeamMember[]> {
  const supabase = createClient();

  const { data: rows, error } = await supabase
    .from("restaurant_members")
    .select("id, user_id, role, created_at")
    .eq("restaurant_id", restaurantId)
    .order("created_at", { ascending: true });
  if (error) throw error;
  if (!rows || rows.length === 0) return [];

  // Resolve emails via admin client. We page through the admin user list
  // once and index by id — at v1 scale every restaurant has < 100 members,
  // and `listUsers` is the only way to get user_metadata in bulk through
  // the admin API.
  //
  // For larger scale we'd switch to a custom RPC that joins to auth.users
  // server-side; for now this is fine.
  const admin = createAdminClient();
  const userIds = rows
    .map((r) => r.user_id)
    .filter((id): id is string => !!id);

  const emailById = new Map<string, { email: string; confirmed: boolean }>();
  if (userIds.length > 0) {
    // Pull in pages of 1000. We never expect more than a couple thousand,
    // even in mature SaaS state.
    let page = 1;
    const perPage = 1000;
    for (let i = 0; i < 10; i++) {
      const { data, error: listErr } = await admin.auth.admin.listUsers({
        page,
        perPage,
      });
      if (listErr) break;
      for (const u of data?.users ?? []) {
        if (userIds.includes(u.id)) {
          emailById.set(u.id, {
            email: u.email ?? "",
            confirmed: !!u.email_confirmed_at || !!u.confirmed_at,
          });
        }
      }
      if (!data || data.users.length < perPage) break;
      page++;
    }
  }

  return rows.map((r) => {
    const info = r.user_id ? emailById.get(r.user_id) : undefined;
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
