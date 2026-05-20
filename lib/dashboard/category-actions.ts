"use server";

// Owner/manager category management actions.
//
// Companion to `actions.ts` (item-level CRUD). Same guard pattern:
//   1. Resolve active membership server-side.
//   2. Assert role is owner or manager.
//   3. Validate input.
//   4. Mutate via the authenticated Supabase client — RLS re-enforces.
//
// Unlike `actions.ts`, these return `{ ok, ... }` instead of throwing, so
// the inline UI (no full-page reload) can render errors next to the
// triggering control. Same shape as `staff/actions.ts` (claimNotification,
// etc.) — keeps the form-action conventions consistent across the app.
//
// All mutations on `public.categories` automatically bump
// `restaurants.menu_version` via the `categories_bump_menu_version`
// trigger from migration 0008, so an open diner page refreshes in ~1s.

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import { getActiveMembership } from "@/lib/auth/current";
import type { Database } from "@/lib/database.types";

const WRITE_ROLES = new Set<Database["public"]["Enums"]["member_role"]>([
  "owner",
  "manager",
]);

type Active = NonNullable<Awaited<ReturnType<typeof getActiveMembership>>>;

async function requireWriter(): Promise<
  { ok: true; active: Active } | { ok: false; error: string }
> {
  const active = await getActiveMembership();
  if (!active) return { ok: false, error: "Neautentificat." };
  if (!WRITE_ROLES.has(active.role)) {
    return { ok: false, error: "Acces interzis." };
  }
  return { ok: true, active };
}

function trimToLen(raw: FormDataEntryValue | null, max: number): string {
  return String(raw ?? "").trim().slice(0, max);
}

// EN translation fields are nullable. We normalise empty / whitespace
// input back to NULL so the diner-side loader's RO fallback kicks in
// cleanly — empty string in the DB would falsely look like an
// intentional empty translation.
function trimOrNull(raw: FormDataEntryValue | null, max: number): string | null {
  const v = trimToLen(raw, max);
  return v.length === 0 ? null : v;
}

// ---------- create --------------------------------------------------------

export type CreateCategoryResult =
  | { ok: true; id: string }
  | { ok: false; error: string };

export async function createCategory(
  formData: FormData
): Promise<CreateCategoryResult> {
  const gate = await requireWriter();
  if (!gate.ok) return gate;
  const { active } = gate;

  const name = trimToLen(formData.get("name"), 80);
  if (name.length === 0) {
    return { ok: false, error: "Numele este obligatoriu." };
  }
  const tagline = trimToLen(formData.get("tagline"), 200);
  const nameEn = trimOrNull(formData.get("name_en"), 80);
  const taglineEn = trimOrNull(formData.get("tagline_en"), 200);

  const supabase = createClient();

  // Auto-position: max + 1. Concurrent inserts can collide on the same
  // position (no unique constraint there); they'd land in arbitrary order
  // and one reorder tap fixes it. Acceptable for v1.
  const { data: maxRow } = await supabase
    .from("categories")
    .select("position")
    .eq("restaurant_id", active.restaurant_id)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();
  const nextPosition = (maxRow?.position ?? 0) + 1;

  const { data, error } = await supabase
    .from("categories")
    .insert({
      restaurant_id: active.restaurant_id,
      name,
      // tagline is NOT NULL with a '' default at the DB level — pass the
      // trimmed string (possibly empty) rather than null.
      tagline,
      name_en: nameEn,
      tagline_en: taglineEn,
      position: nextPosition,
      // theme + hero_img_colors stay at column defaults; we'll surface them
      // in a future "brand & visual" task.
    })
    .select("id")
    .single();
  if (error || !data) {
    return { ok: false, error: error?.message ?? "Eroare la salvare." };
  }

  revalidatePath("/dashboard/menu");
  revalidatePath("/dashboard");
  return { ok: true, id: data.id };
}

// ---------- rename --------------------------------------------------------

export type RenameCategoryResult =
  | { ok: true }
  | { ok: false; error: string };

export async function renameCategory(
  formData: FormData
): Promise<RenameCategoryResult> {
  const gate = await requireWriter();
  if (!gate.ok) return gate;
  const { active } = gate;

  const id = String(formData.get("id") ?? "").trim();
  if (!id) return { ok: false, error: "ID lipsă." };

  const name = trimToLen(formData.get("name"), 80);
  if (name.length === 0) {
    return { ok: false, error: "Numele este obligatoriu." };
  }
  const tagline = trimToLen(formData.get("tagline"), 200);
  const nameEn = trimOrNull(formData.get("name_en"), 80);
  const taglineEn = trimOrNull(formData.get("tagline_en"), 200);

  const supabase = createClient();
  // tagline is NOT NULL — empty string clears it back to the default.
  // EN columns are nullable; empty input is stored as null so the
  // diner-side fallback to RO triggers.
  const { error } = await supabase
    .from("categories")
    .update({ name, tagline, name_en: nameEn, tagline_en: taglineEn })
    .eq("id", id)
    .eq("restaurant_id", active.restaurant_id);
  if (error) return { ok: false, error: error.message };

  revalidatePath("/dashboard/menu");
  revalidatePath("/dashboard");
  return { ok: true };
}

// ---------- delete --------------------------------------------------------

export type DeleteCategoryResult =
  | { ok: true }
  | { ok: false; error: string; code?: "HAS_ITEMS"; itemCount?: number };

export async function deleteCategory(
  formData: FormData
): Promise<DeleteCategoryResult> {
  const gate = await requireWriter();
  if (!gate.ok) return gate;
  const { active } = gate;

  const id = String(formData.get("id") ?? "").trim();
  if (!id) return { ok: false, error: "ID lipsă." };

  const supabase = createClient();

  // Items guard. The FK on items.category_id is ON DELETE CASCADE in
  // v1, so without this check a delete would silently nuke every line
  // under it. We count first; the window between count and delete is
  // ~10ms. The only race we can't catch at the JS layer is "manager A
  // creates an item in this category at the same instant manager B
  // confirms its delete" — the new item gets cascaded away. Rare
  // enough for v1; if it bites in practice we'll switch the FK to
  // ON DELETE RESTRICT via a follow-up migration.
  const { count, error: countErr } = await supabase
    .from("items")
    .select("id", { count: "exact", head: true })
    .eq("restaurant_id", active.restaurant_id)
    .eq("category_id", id);
  if (countErr) return { ok: false, error: countErr.message };
  if ((count ?? 0) > 0) {
    return {
      ok: false,
      code: "HAS_ITEMS",
      itemCount: count ?? 0,
      error: `Categoria conține ${count} ${count === 1 ? "produs" : "produse"}. Mută-le sau șterge-le întâi.`,
    };
  }

  const { error } = await supabase
    .from("categories")
    .delete()
    .eq("id", id)
    .eq("restaurant_id", active.restaurant_id);
  if (error) return { ok: false, error: error.message };

  revalidatePath("/dashboard/menu");
  revalidatePath("/dashboard");
  return { ok: true };
}

// ---------- reorder -------------------------------------------------------

export type ReorderCategoryResult =
  | { ok: true; moved: boolean }
  | { ok: false; error: string };

export async function reorderCategory(
  formData: FormData
): Promise<ReorderCategoryResult> {
  const gate = await requireWriter();
  if (!gate.ok) return gate;
  const { active } = gate;

  const id = String(formData.get("id") ?? "").trim();
  if (!id) return { ok: false, error: "ID lipsă." };

  const direction = String(formData.get("direction") ?? "");
  if (direction !== "up" && direction !== "down") {
    return { ok: false, error: "Direcție invalidă." };
  }

  const supabase = createClient();

  const { data: me, error: meErr } = await supabase
    .from("categories")
    .select("id, position")
    .eq("id", id)
    .eq("restaurant_id", active.restaurant_id)
    .maybeSingle();
  if (meErr) return { ok: false, error: meErr.message };
  if (!me) return { ok: false, error: "Categorie inexistentă." };

  // Use "next sibling" semantics (the closest neighbour in the requested
  // direction by actual position, not literally `pos±1`). This survives
  // position gaps that form after deletes.
  const neighbourQuery = supabase
    .from("categories")
    .select("id, position")
    .eq("restaurant_id", active.restaurant_id)
    .neq("id", id);
  const { data: neighbour, error: nErr } =
    direction === "up"
      ? await neighbourQuery
          .lt("position", me.position)
          .order("position", { ascending: false })
          .limit(1)
          .maybeSingle()
      : await neighbourQuery
          .gt("position", me.position)
          .order("position", { ascending: true })
          .limit(1)
          .maybeSingle();
  if (nErr) return { ok: false, error: nErr.message };
  if (!neighbour) {
    // At the edge — silent no-op so the UI doesn't have to special-case it.
    return { ok: true, moved: false };
  }

  // Two sequential UPDATEs. No unique constraint on (restaurant_id,
  // position) so intermediate collisions don't matter; concurrent
  // reorders by two managers are tolerated (last writer wins, third tap
  // fixes any user-visible mismatch).
  const { error: e1 } = await supabase
    .from("categories")
    .update({ position: neighbour.position })
    .eq("id", me.id)
    .eq("restaurant_id", active.restaurant_id);
  if (e1) return { ok: false, error: e1.message };

  const { error: e2 } = await supabase
    .from("categories")
    .update({ position: me.position })
    .eq("id", neighbour.id)
    .eq("restaurant_id", active.restaurant_id);
  if (e2) return { ok: false, error: e2.message };

  // Intentionally NOT calling revalidatePath here. The client (CategoryList)
  // already swapped the sections locally for instant feedback; a server-side
  // revalidate would re-fetch the whole RSC payload and cause a visible
  // flash on the dashboard. Persistence to the DB is what matters — the
  // next natural navigation (or any other action that revalidates) will
  // pull the up-to-date order. The diner side stays in sync because the
  // `categories_bump_menu_version` DB trigger fires on UPDATE regardless.
  return { ok: true, moved: true };
}
