"use client";

// Always-visible filter rail under the category chips. Multi-select dietary
// filters with OR semantics — diners selecting "Vegetarian" + "Fără gluten"
// see items that match EITHER. Each chip is only rendered if at least one
// item in the menu matches; we also show a one-tap "Resetează" pill when
// any filter is active.
//
// Chips carry small inline icons so the row reads at a glance without
// requiring the diner to parse Romanian. Icons stay neutral when inactive
// and adopt the foreground when active.

import { Leaf, Sprout, WheatOff, MilkOff, X, SlidersHorizontal } from "lucide-react";
import type { ComponentType, SVGProps } from "react";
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
    vegetarian: (i) => /vegetarian/i.test(i.tag ?? "") || /vegan/i.test(i.tag ?? ""),
    vegan: (i) => /vegan/i.test(i.tag ?? ""),
    gluten_free: (i) => !i.allergens.includes("gluten"),
    dairy_free: (i) => !i.allergens.includes("dairy"),
  };

type Props = {
  active: DietaryFilter[];
  onToggle: (f: DietaryFilter) => void;
  onClear?: () => void;
  // All items in the menu (not filtered) — used to hide chips with zero potential matches.
  allItems: Item[];
};

const FILTERS: DietaryFilter[] = [
  "vegetarian",
  "vegan",
  "gluten_free",
  "dairy_free",
];

const LABEL_KEY: Record<
  DietaryFilter,
  "filter_vegetarian" | "filter_vegan" | "filter_gluten_free" | "filter_dairy_free"
> = {
  vegetarian: "filter_vegetarian",
  vegan: "filter_vegan",
  gluten_free: "filter_gluten_free",
  dairy_free: "filter_dairy_free",
};

const ICON: Record<DietaryFilter, ComponentType<SVGProps<SVGSVGElement>>> = {
  vegetarian: Leaf,
  vegan: Sprout,
  gluten_free: WheatOff,
  dairy_free: MilkOff,
};

export function DietaryFilters({ active, onToggle, onClear, allItems }: Props) {
  const { t } = useLocale();

  // Only show filters where at least one item would match. Avoids dead chips
  // for restaurants that have nothing gluten-free, for instance.
  const visible = FILTERS.filter((f) => allItems.some(FILTER_PREDICATES[f]));
  if (visible.length === 0) return null;

  const hasActive = active.length > 0;

  return (
    <div className="bg-canvas border-b border-hairline/70">
      <div className="max-w-grid mx-auto px-4 sm:px-6 lg:px-10 py-2.5 flex items-center gap-2 overflow-x-auto"
           style={{ scrollbarWidth: "none" }}>
        <span
          aria-label={t("filters")}
          className="shrink-0 inline-flex items-center justify-center w-7 h-7 rounded-full text-ink-muted"
        >
          <SlidersHorizontal size={14} strokeWidth={1.75} />
        </span>
        {visible.map((f) => {
          const isActive = active.includes(f);
          const Icon = ICON[f];
          return (
            <button
              key={f}
              onClick={() => onToggle(f)}
              aria-pressed={isActive}
              className={
                "shrink-0 inline-flex items-center gap-1.5 text-caption px-3 py-1.5 rounded-pill border transition-all duration-150 font-medium " +
                (isActive
                  ? "bg-ink text-canvas border-ink shadow-[0_4px_12px_-4px_rgba(0,0,0,0.25)]"
                  : "text-ink-80 border-hairline bg-canvas hover:border-ink/40 hover:text-ink")
              }
            >
              <Icon
                width={14}
                height={14}
                strokeWidth={1.75}
                className={isActive ? "opacity-100" : "opacity-70"}
              />
              <span>{t(LABEL_KEY[f])}</span>
            </button>
          );
        })}

        {hasActive && onClear ? (
          <button
            onClick={onClear}
            className="shrink-0 ml-1 inline-flex items-center gap-1 text-caption px-3 py-1.5 rounded-pill text-ink-muted hover:text-ink hover:bg-parchment"
          >
            <X size={13} strokeWidth={1.75} />
            <span>{t("reset_filters")}</span>
          </button>
        ) : null}
      </div>
    </div>
  );
}
