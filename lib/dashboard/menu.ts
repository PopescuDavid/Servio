// Server-only reads for the dashboard menu management pages.
//
// Returns items grouped by category for the active restaurant. Uses the
// authenticated client so RLS scopes everything to the user's memberships
// automatically — we still pass restaurant_id explicitly to keep the query
// path indexed.

import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/database.types";

type StationEnum = Database["public"]["Enums"]["station"];

export type MenuItemRow = {
  id: string;
  name: string;
  description: string;
  // Owner-entered English translations. NULL = not translated yet;
  // the diner-side loader falls back to RO. The dashboard form
  // pre-fills these (empty when null) so the owner can type or clear.
  nameEn: string | null;
  descriptionEn: string | null;
  tagEn: string | null;
  priceBani: number;
  costBani: number | null;
  isAvailable: boolean;
  station: StationEnum;
  categoryId: string;
  position: number;
  tag: string | null;
  weightGrams: number | null;
  volumeMl: number | null;
  allergens: string[];
  imageUrl: string | null;
};

export type CategoryRow = {
  id: string;
  name: string;
  tagline: string;
  // Same convention as MenuItemRow: nullable strings backing the
  // dashboard EN fields. Diner-side falls back to RO when null.
  nameEn: string | null;
  taglineEn: string | null;
  position: number;
  items: MenuItemRow[];
};

export async function listMenu(restaurantId: string): Promise<CategoryRow[]> {
  const supabase = createClient();

  const [catsRes, itemsRes] = await Promise.all([
    supabase
      .from("categories")
      .select("id, name, name_en, tagline, tagline_en, position")
      .eq("restaurant_id", restaurantId)
      .order("position", { ascending: true }),
    supabase
      .from("items")
      .select(
        "id, name, name_en, description, description_en, price_bani, cost_bani, is_available, station, category_id, position, tag, tag_en, weight_grams, volume_ml, allergens, image_url"
      )
      .eq("restaurant_id", restaurantId)
      .order("position", { ascending: true }),
  ]);

  if (catsRes.error) throw catsRes.error;
  if (itemsRes.error) throw itemsRes.error;

  const byCategory = new Map<string, MenuItemRow[]>();
  for (const r of itemsRes.data ?? []) {
    const row: MenuItemRow = {
      id: r.id,
      name: r.name,
      description: r.description ?? "",
      nameEn: r.name_en,
      descriptionEn: r.description_en,
      tagEn: r.tag_en,
      priceBani: r.price_bani ?? 0,
      costBani: r.cost_bani,
      isAvailable: r.is_available ?? true,
      station: r.station,
      categoryId: r.category_id,
      position: r.position ?? 0,
      tag: r.tag,
      weightGrams: r.weight_grams,
      volumeMl: r.volume_ml,
      allergens: r.allergens ?? [],
      imageUrl: r.image_url,
    };
    const list = byCategory.get(r.category_id) ?? [];
    list.push(row);
    byCategory.set(r.category_id, list);
  }

  return (catsRes.data ?? []).map((c) => ({
    id: c.id,
    name: c.name,
    tagline: c.tagline ?? "",
    nameEn: c.name_en,
    taglineEn: c.tagline_en,
    position: c.position ?? 0,
    items: byCategory.get(c.id) ?? [],
  }));
}

export async function getItemById(
  restaurantId: string,
  itemId: string
): Promise<MenuItemRow | null> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("items")
    .select(
      "id, name, name_en, description, description_en, price_bani, cost_bani, is_available, station, category_id, position, tag, tag_en, weight_grams, volume_ml, allergens, image_url, restaurant_id"
    )
    .eq("restaurant_id", restaurantId)
    .eq("id", itemId)
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;

  return {
    id: data.id,
    name: data.name,
    description: data.description ?? "",
    nameEn: data.name_en,
    descriptionEn: data.description_en,
    tagEn: data.tag_en,
    priceBani: data.price_bani ?? 0,
    costBani: data.cost_bani,
    isAvailable: data.is_available ?? true,
    station: data.station,
    categoryId: data.category_id,
    position: data.position ?? 0,
    tag: data.tag,
    weightGrams: data.weight_grams,
    volumeMl: data.volume_ml,
    allergens: data.allergens ?? [],
    imageUrl: data.image_url,
  };
}

export async function listCategoriesForRestaurant(
  restaurantId: string
): Promise<{ id: string; name: string }[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("categories")
    .select("id, name, position")
    .eq("restaurant_id", restaurantId)
    .order("position", { ascending: true });
  if (error) throw error;
  return (data ?? []).map((c) => ({ id: c.id, name: c.name }));
}
