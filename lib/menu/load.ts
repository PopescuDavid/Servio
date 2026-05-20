// Server-only diner-menu fetch.
//
// Reads the five anon-facing `public_*` views via the anon Supabase client.
// Five flat queries (no nested embeds). Supabase typegen's nested-select
// inference is brittle when a relationship has multiple referenced tables
// (e.g. items -> categories AND items -> public_categories), so flat queries
// keep the types clean. Queries 2-3 and 4-5 run in parallel.
//
// Returns a fully-shaped `Restaurant` or `null` if the slug is unknown or
// the restaurant is not published.

import "server-only";

import { cache } from "react";

import { createClient } from "@/lib/supabase/server";
import type {
  Category,
  Item,
  ItemOption,
  ItemOptionChoice,
  Restaurant,
} from "./types";

type Pair = [string, string];

function asPair(arr: string[] | null | undefined, fallback: Pair): Pair {
  if (arr && arr.length >= 2) return [arr[0], arr[1]];
  return fallback;
}

// Fallback gradients keep the page from looking broken before photography
// lands. Items typically carry their own colors in the seed.
const DEFAULT_HERO: Pair = ["#f5f5f7", "#e8e8ea"];
const DEFAULT_ITEM: Pair = ["#fff8e1", "#f4d28a"];

// Each select clause is a single-line literal so Supabase's typegen can parse
// the column list at compile time and give us proper Row types.
const RESTAURANT_COLS = "id, slug, name, brand_mark, logo_url, currency, locale, session_mode, is_accepting_orders, tax_rate_bps, min_order_bani, service_charge_bps, accepts_card, accepts_cash, support_email, support_phone, address, city, menu_version" as const;
const CATEGORY_COLS = "id, name, name_en, tagline, tagline_en, theme, hero_img_colors, image_url, position" as const;
const ITEM_COLS = "id, category_id, name, name_en, description, description_en, price_bani, tag, tag_en, image_url, img_colors, allergens, weight_grams, volume_ml, position" as const;
const OPTION_COLS = "id, item_id, name, name_en, kind, is_required, position" as const;
const CHOICE_COLS = "id, item_option_id, label, label_en, price_delta_bani, position, is_default" as const;

// EN-fallback helper. `useEn` is true only when the diner chose an
// English locale; otherwise we always return the canonical Romanian
// value. When EN is null or whitespace-only, we fall back to RO so
// untranslated items render seamlessly instead of going blank.
function pickEn(
  en: string | null | undefined,
  ro: string,
  useEn: boolean
): string {
  if (!useEn) return ro;
  const trimmed = en?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : ro;
}

// `cache()` deduplicates calls within a single React server-render
// request. generateMetadata on app/r/[slug]/table/[tableCode]/page.tsx
// reads the restaurant for the apple-touch-icon URL; the page body
// reads the same restaurant for the menu. Without the wrapper that
// would be two identical SELECT chains per page load. With it,
// generateMetadata fires first, the result is memoised by slug, and
// the page consumer gets the same Promise back without a second
// roundtrip. Cache scope is the request — no cross-request leakage.
//
// The optional `locale` argument participates in the cache key — same
// (slug, locale) pair dedupes; different locales fetch and shape
// independently. Pass `'en-US'` (or any "en*") to receive English
// strings on translated rows; anything else (including undefined and
// `'ro-RO'`) keeps the canonical Romanian. Untranslated rows always
// fall back to RO regardless of locale.
export const loadDinerMenu = cache(async (
  slug: string,
  locale?: string
): Promise<Restaurant | null> => {
  const useEn =
    typeof locale === "string" && locale.toLowerCase().startsWith("en");
  const supabase = createClient();

  // 1) Restaurant — anon view filters by is_published.
  const { data: rest, error: restErr } = await supabase
    .from("public_restaurants")
    .select(RESTAURANT_COLS)
    .eq("slug", slug)
    .maybeSingle();

  if (restErr) throw restErr;
  if (!rest || !rest.id) return null;

  const restaurantId = rest.id;

  // 2-3) Categories + items in parallel.
  const [catsResult, itemsResult] = await Promise.all([
    supabase
      .from("public_categories")
      .select(CATEGORY_COLS)
      .eq("restaurant_id", restaurantId)
      .order("position", { ascending: true }),
    supabase
      .from("public_items")
      .select(ITEM_COLS)
      .eq("restaurant_id", restaurantId)
      .order("position", { ascending: true }),
  ]);

  if (catsResult.error) throw catsResult.error;
  if (itemsResult.error) throw itemsResult.error;

  const itemRows = itemsResult.data ?? [];
  const itemIds = itemRows.map((r) => r.id).filter((id): id is string => !!id);

  // 4) Options first — we need their ids to scope the choices query (the
  // old code pulled choices for every published restaurant; RLS made that
  // safe, but it was wasteful and grew O(restaurants) instead of O(menu)).
  const optsResult = itemIds.length
    ? await supabase
        .from("public_item_options")
        .select(OPTION_COLS)
        .in("item_id", itemIds)
        .order("position", { ascending: true })
    : { data: [] as Awaited<ReturnType<typeof fetchOptions>>["data"], error: null as null };

  if (optsResult.error) throw optsResult.error;

  const optionIds = (optsResult.data ?? [])
    .map((o) => o.id)
    .filter((id): id is string => !!id);

  // 5) Choices scoped by the option ids we just resolved.
  const choicesResult = optionIds.length
    ? await supabase
        .from("public_item_option_choices")
        .select(CHOICE_COLS)
        .in("item_option_id", optionIds)
        .order("position", { ascending: true })
    : { data: [] as Awaited<ReturnType<typeof fetchChoices>>["data"], error: null as null };

  if (choicesResult.error) throw choicesResult.error;

  // Index choices by their option id.
  const choicesByOption = new Map<string, ItemOptionChoice[]>();
  for (const c of choicesResult.data ?? []) {
    if (!c.id || !c.item_option_id) continue;
    const list = choicesByOption.get(c.item_option_id) ?? [];
    list.push({
      id: c.id,
      label: pickEn(c.label_en, c.label ?? "", useEn),
      priceDeltaBani: c.price_delta_bani ?? 0,
      isDefault: c.is_default ?? false,
    });
    choicesByOption.set(c.item_option_id, list);
  }

  // Index options by item id, attaching their choices.
  const optionsByItem = new Map<string, ItemOption[]>();
  for (const o of optsResult.data ?? []) {
    if (!o.id || !o.item_id) continue;
    const opt: ItemOption = {
      id: o.id,
      name: pickEn(o.name_en, o.name ?? "", useEn),
      kind: o.kind ?? "single",
      isRequired: o.is_required ?? false,
      choices: choicesByOption.get(o.id) ?? [],
    };
    const list = optionsByItem.get(o.item_id) ?? [];
    list.push(opt);
    optionsByItem.set(o.item_id, list);
  }

  // Group items by category, mapping shape and dropping nullables.
  const itemsByCategory = new Map<string, Item[]>();
  for (const r of itemRows) {
    if (!r.id || !r.category_id) continue;
    const item: Item = {
      id: r.id,
      categoryId: r.category_id,
      name: pickEn(r.name_en, r.name ?? "", useEn),
      description: pickEn(r.description_en, r.description ?? "", useEn),
      priceBani: r.price_bani ?? 0,
      // pickEn returns "" for an empty canonical, but `tag` is
      // nullable downstream — preserve null so the UI's "no tag"
      // branch still triggers cleanly.
      tag: useEn && r.tag_en && r.tag_en.trim().length > 0 ? r.tag_en : r.tag,
      imageUrl: r.image_url ?? null,
      imgColors: asPair(r.img_colors, DEFAULT_ITEM),
      allergens: r.allergens ?? [],
      weightGrams: r.weight_grams,
      volumeMl: r.volume_ml,
      options: optionsByItem.get(r.id) ?? [],
    };
    const list = itemsByCategory.get(r.category_id) ?? [];
    list.push(item);
    itemsByCategory.set(r.category_id, list);
  }

  const categories: Category[] = (catsResult.data ?? [])
    .filter((c): c is typeof c & { id: string } => c.id != null)
    .map<Category>((c) => ({
      id: c.id,
      name: pickEn(c.name_en, c.name ?? "", useEn),
      tagline: pickEn(c.tagline_en, c.tagline ?? "", useEn),
      theme: c.theme ?? "light",
      heroImgColors: asPair(c.hero_img_colors, DEFAULT_HERO),
      imageUrl: c.image_url ?? null,
      items: itemsByCategory.get(c.id) ?? [],
    }));

  return {
    id: rest.id,
    slug: rest.slug ?? slug,
    name: rest.name ?? "",
    brandMark: rest.brand_mark ?? "",
    logoUrl: rest.logo_url ?? null,
    currency: rest.currency ?? "ron",
    locale: rest.locale ?? "ro-RO",
    sessionMode: rest.session_mode ?? "staff_open_required",
    isAcceptingOrders: rest.is_accepting_orders ?? true,
    taxRateBps: rest.tax_rate_bps ?? 900,
    minOrderBani: rest.min_order_bani ?? 0,
    serviceChargeBps: rest.service_charge_bps ?? 0,
    acceptsCard: rest.accepts_card ?? true,
    acceptsCash: rest.accepts_cash ?? true,
    supportEmail: rest.support_email,
    supportPhone: rest.support_phone,
    address: rest.address,
    city: rest.city,
    menuVersion: rest.menu_version ?? 0,
    categories,
  };
});

// Helper-only type witnesses for the empty-result branch above.
async function fetchOptions() {
  return createClient().from("public_item_options").select(OPTION_COLS);
}
async function fetchChoices() {
  return createClient().from("public_item_option_choices").select(CHOICE_COLS);
}
