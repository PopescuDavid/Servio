"use client";

// Small chip row of dietary filters. Multi-select with OR semantics — if
// the diner has selected "Vegetarian" + "Fără gluten" they see items that
// match EITHER. Each chip is only shown if at least one item in the menu
// matches; chips with zero matches under the current other filters/search
// fade.

import type { Item } from "@/lib/menu/types";
import { useLocale } from "./LocaleProvider";

export type DietaryFilter =
  | "vegetarian"
  | "vegan"
  | "gluten_free"
  | "dairy_free";

// Predicate per filter — applied per item.
export const FILTER_PREDICATES: Record<DietaryFilter, (item: Item) => boolean> =
  {
    // Tag-based: we don't have a structured dietary column yet, so we lean on
    // the tag the restaurant authored.
    vegetarian: (i) => /vegetarian/i.test(i.tag ?? "") || /vegan/i.test(i.tag ?? ""),
    vegan: (i) => /vegan/i.test(i.tag ?? ""),
    // Allergen-based.
    gluten_free: (i) => !i.allergens.includes("gluten"),
    dairy_free: (i) => !i.allergens.includes("dairy"),
  };

type Props = {
  active: DietaryFilter[];
  onToggle: (f: DietaryFilter) => void;
  // All items in the menu (not filtered) — used to hide chips with zero potential matches.
  allItems: Item[];
};

const FILTERS: DietaryFilter[] = [
  "vegetarian",
  "vegan",
  "gluten_free",
  "dairy_free",
];

const LABEL_KEY: Record<DietaryFilter, "filter_vegetarian" | "filter_vegan" | "filter_gluten_free" | "filter_dairy_free"> = {
  vegetarian: "filter_vegetarian",
  vegan: "filter_vegan",
  gluten_free: "filter_gluten_free",
  dairy_free: "filter_dairy_free",
};

export function DietaryFilters({ active, onToggle, allItems }: Props) {
  const { t } = useLocale();

  // Only show filters where at least one item would match. Avoids dead chips
  // for restaurants that have nothing gluten-free, for instance.
  const visible = FILTERS.filter((f) =>
    allItems.some(FILTER_PREDICATES[f])
  );
  if (visible.length === 0) return null;

  return (
    <div className="px-4 sm:px-6 py-3 flex flex-wrap gap-2 border-b border-hairline bg-canvas">
      {visible.map((f) => {
        const isActive = active.includes(f);
        return (
          <button
            key={f}
            onClick={() => onToggle(f)}
            className={
              "text-caption px-3 py-1.5 rounded-pill border transition-colors " +
              (isActive
                ? "bg-ink text-canvas border-ink"
                : "text-ink border-hairline hover:bg-parchment")
            }
          >
            {t(LABEL_KEY[f])}
          </button>
        );
      })}
    </div>
  );
}
