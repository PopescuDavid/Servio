"use client";

// Refined menu row — large image, name + optional tag pill, 2-line
// description, dietary icons inferred from tag/allergens, price + portion,
// and either a "+" button or an inline `−  N  +` stepper depending on
// whether the item is already in the cart.
//
// Tapping the row body opens the configurator; tapping +/− manipulates the
// cart directly without opening anything.

import { Plus, Minus, Leaf, Sprout, WheatOff, MilkOff } from "lucide-react";
import type { ComponentType, SVGProps } from "react";
import type { Item } from "@/lib/menu/types";
import { formatPortion } from "@/lib/menu/format";
import { useCart } from "./CartProvider";
import { useLocale } from "./LocaleProvider";

type Props = {
  item: Item;
  onOpen: (item: Item) => void;
};

// Compute the default selections an item carries when "quick add" is used
// (i.e. no configurator). Single-choice required groups pick the default
// (or first) choice; everything else stays empty. Items with required
// single groups that have no default and no first choice — unlikely but
// possible — can't be quick-added; we open the configurator instead.
export function defaultSelectionsFor(item: Item) {
  const out = [];
  let priceDelta = 0;
  for (const g of item.options) {
    if (g.kind !== "single") continue;
    const def = g.choices.find((c) => c.isDefault) ?? g.choices[0];
    if (!def) {
      if (g.isRequired) return null; // can't quick-add
      continue;
    }
    if (def.priceDeltaBani > 0) {
      // Default with positive delta — don't silently charge extra. Force
      // the diner to choose.
      if (g.isRequired) return null;
      continue;
    }
    out.push({
      optionId: g.id,
      optionName: g.name,
      choiceId: def.id,
      choiceLabel: def.label,
      priceDeltaBani: def.priceDeltaBani,
    });
    priceDelta += def.priceDeltaBani;
  }
  return { selections: out, unitPriceBani: item.priceBani + priceDelta };
}

// Lightweight dietary signal derived from tag + allergens. Visual only —
// the source of truth is the same as DietaryFilters.tsx.
type Diet = {
  Icon: ComponentType<SVGProps<SVGSVGElement>>;
  label: string;
  tone: "veg" | "vegan" | "gf" | "df";
};

function dietsFor(item: Item): Diet[] {
  const out: Diet[] = [];
  const tag = item.tag ?? "";
  if (/vegan/i.test(tag)) {
    out.push({ Icon: Sprout, label: "Vegan", tone: "vegan" });
  } else if (/vegetarian/i.test(tag)) {
    out.push({ Icon: Leaf, label: "Vegetarian", tone: "veg" });
  }
  if (!item.allergens.includes("gluten")) {
    out.push({ Icon: WheatOff, label: "GF", tone: "gf" });
  }
  if (!item.allergens.includes("dairy")) {
    out.push({ Icon: MilkOff, label: "DF", tone: "df" });
  }
  // Cap so the row never overflows on items with empty allergen lists.
  return out.slice(0, 3);
}

const DIET_BADGE: Record<Diet["tone"], string> = {
  veg: "bg-emerald-50 text-emerald-700",
  vegan: "bg-emerald-100 text-emerald-800",
  gf: "bg-amber-50 text-amber-800",
  df: "bg-sky-50 text-sky-800",
};

export function ItemRow({ item, onOpen }: Props) {
  const { addOne, items, setQuantity } = useCart();
  const { t, locale, formatPrice } = useLocale();

  const defaults = defaultSelectionsFor(item);
  const quickAddable =
    defaults !== null &&
    item.options.every((g) => g.kind !== "multi" || !g.isRequired);

  // For the stepper, find the current default-selection line if any. Items
  // with non-default selections still get the "+" button (tap to configure).
  const cartIndex = defaults
    ? items.findIndex(
        (x) =>
          x.itemId === item.id &&
          sameSelections(
            x.selections.map((s) => s.choiceId),
            defaults.selections.map((s) => s.choiceId)
          )
      )
    : -1;
  const defaultLineQty = cartIndex >= 0 ? items[cartIndex].quantity : 0;

  const handleAdd = () => {
    if (item.options.length > 0 && !quickAddable) {
      onOpen(item);
      return;
    }
    if (!defaults) {
      onOpen(item);
      return;
    }
    addOne({
      itemId: item.id,
      name: item.name,
      unitPriceBani: defaults.unitPriceBani,
      selections: defaults.selections,
    });
  };

  // Total quantity across all variants of this item — shown as a small badge
  // on the thumbnail so the diner sees at a glance how many of THIS dish are
  // already in the order, regardless of which option variant.
  const totalForItem = items
    .filter((x) => x.itemId === item.id)
    .reduce((acc, x) => acc + x.quantity, 0);

  const portion = formatPortion(
    { weightGrams: item.weightGrams, volumeMl: item.volumeMl },
    locale
  );

  const diets = dietsFor(item);

  return (
    <div className="group relative flex items-stretch gap-4 py-4 sm:py-5 sm:px-3 sm:-mx-3 sm:rounded-lg sm:transition-colors sm:hover:bg-pearl">
      <button
        onClick={() => onOpen(item)}
        className="shrink-0 w-24 h-24 sm:w-28 sm:h-28 rounded-lg overflow-hidden relative shadow-card group-hover:shadow-lift transition-shadow"
        aria-label={item.name}
        style={
          item.imageUrl
            ? undefined
            : {
                backgroundImage: `linear-gradient(135deg, ${item.imgColors[0]}, ${item.imgColors[1]})`,
              }
        }
      >
        {item.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={item.imageUrl}
            alt=""
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
            loading="lazy"
            decoding="async"
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center text-white/80 font-serif text-2xl"
               style={{ fontVariationSettings: "'opsz' 144", fontWeight: 500 }}>
            {item.name.charAt(0).toUpperCase()}
          </div>
        )}
        {totalForItem > 0 ? (
          <span className="absolute top-1.5 left-1.5 bg-ink text-white text-[11px] font-semibold rounded-full min-w-[20px] h-5 px-1.5 flex items-center justify-center shadow-md">
            {totalForItem}
          </span>
        ) : null}
      </button>

      <button
        onClick={() => onOpen(item)}
        className="flex-1 min-w-0 text-left flex flex-col"
      >
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[19px] leading-tight font-semibold text-ink">
            {item.name}
          </span>
          {item.tag ? (
            <span className="text-[11px] uppercase tracking-[0.08em] font-semibold text-amber-800 bg-amber-50 px-1.5 py-0.5 rounded">
              {item.tag}
            </span>
          ) : null}
        </div>

        {item.description ? (
          <span className="text-[15px] text-ink-muted mt-1 line-clamp-2 leading-snug">
            {item.description}
          </span>
        ) : null}

        {diets.length > 0 ? (
          <div className="mt-2 flex items-center gap-1.5 flex-wrap">
            {diets.map((d, i) => {
              const Icon = d.Icon;
              return (
                <span
                  key={i}
                  className={
                    "inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[6px] text-[11px] font-medium " +
                    DIET_BADGE[d.tone]
                  }
                >
                  <Icon width={12} height={12} strokeWidth={2} />
                  {d.label}
                </span>
              );
            })}
          </div>
        ) : null}

        <span className="text-[19px] text-ink mt-2 flex items-baseline gap-2 font-semibold">
          <span>{formatPrice(item.priceBani)}</span>
          {portion ? (
            <span className="text-caption text-ink-muted font-normal">
              · {portion}
            </span>
          ) : null}
        </span>
      </button>

      <div className="shrink-0 flex items-end">
        {defaultLineQty > 0 ? (
          <Stepper
            value={defaultLineQty}
            onMinus={() => setQuantity(cartIndex, defaultLineQty - 1)}
            onPlus={() => setQuantity(cartIndex, defaultLineQty + 1)}
            tDecrease={t("decrease")}
            tIncrease={t("increase")}
          />
        ) : (
          <button
            onClick={handleAdd}
            aria-label={t("add_to_order")}
            className="w-11 h-11 rounded-full bg-ink text-white flex items-center justify-center hover:bg-ink-80 transition-colors shadow-[0_4px_14px_-4px_rgba(0,0,0,0.35)]"
          >
            <Plus size={18} strokeWidth={2.25} />
          </button>
        )}
      </div>
    </div>
  );
}

function sameSelections(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const sa = [...a].sort();
  const sb = [...b].sort();
  for (let i = 0; i < sa.length; i++) if (sa[i] !== sb[i]) return false;
  return true;
}

function Stepper({
  value,
  onMinus,
  onPlus,
  tDecrease,
  tIncrease,
}: {
  value: number;
  onMinus: () => void;
  onPlus: () => void;
  tDecrease: string;
  tIncrease: string;
}) {
  return (
    <div className="flex items-center bg-ink text-white rounded-pill h-11 px-1 gap-0.5 shadow-[0_4px_14px_-4px_rgba(0,0,0,0.35)]">
      <button
        aria-label={tDecrease}
        onClick={onMinus}
        className="w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center"
      >
        <Minus size={16} strokeWidth={2.25} />
      </button>
      <span className="text-[15px] font-semibold min-w-[22px] text-center">
        {value}
      </span>
      <button
        aria-label={tIncrease}
        onClick={onPlus}
        className="w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center"
      >
        <Plus size={16} strokeWidth={2.25} />
      </button>
    </div>
  );
}
