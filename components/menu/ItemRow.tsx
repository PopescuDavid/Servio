"use client";

// Compact menu row — same layout on every breakpoint. 80px thumbnail (real
// image if present, gradient fallback otherwise), name + optional inline
// tag, 2-line description, price, and either a "+" button or an inline
// `−  N  +` stepper depending on whether the item is already in the cart.
// Tapping the row body opens the configurator; tapping +/− manipulates the
// cart directly without opening anything.

import { Plus, Minus } from "lucide-react";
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

export function ItemRow({ item, onOpen }: Props) {
  const { addOne, items, setQuantity } = useCart();
  const { t, locale, formatPrice } = useLocale();

  const defaults = defaultSelectionsFor(item);
  const quickAddable =
    defaults !== null && item.options.every((g) => g.kind !== "multi" || !g.isRequired);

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

  return (
    <div className="flex items-stretch gap-3 sm:gap-4 py-3 sm:py-4">
      <button
        onClick={() => onOpen(item)}
        className="shrink-0 w-20 h-20 sm:w-24 sm:h-24 rounded-md overflow-hidden relative"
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
          // Plain img tag — next/image needs a remote-host allow-list in
          // next.config.mjs; that lands with the photo-upload spec.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={item.imageUrl}
            alt=""
            className="w-full h-full object-cover"
            loading="lazy"
          />
        ) : null}
        {totalForItem > 0 ? (
          <span className="absolute top-1 left-1 bg-action text-white text-[10px] font-semibold rounded-full min-w-[18px] h-[18px] px-1 flex items-center justify-center">
            {totalForItem}
          </span>
        ) : null}
      </button>

      <button
        onClick={() => onOpen(item)}
        className="flex-1 min-w-0 text-left flex flex-col"
      >
        <div className="flex items-baseline gap-2 flex-wrap">
          <span className="text-body font-semibold text-ink leading-tight">
            {item.name}
          </span>
          {item.tag ? (
            <span className="text-[11px] uppercase tracking-[0.04em] text-ink-muted">
              {item.tag}
            </span>
          ) : null}
        </div>
        {item.description ? (
          <span className="text-caption text-ink-muted mt-1 line-clamp-2">
            {item.description}
          </span>
        ) : null}
        <span className="text-body text-ink mt-1 flex items-baseline gap-2">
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
            className="w-9 h-9 rounded-full bg-action text-white flex items-center justify-center"
          >
            <Plus size={18} strokeWidth={2} />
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
    <div className="flex items-center bg-parchment rounded-pill h-9 px-1 gap-1">
      <button
        aria-label={tDecrease}
        onClick={onMinus}
        className="w-7 h-7 rounded-full hover:bg-canvas flex items-center justify-center text-ink"
      >
        <Minus size={16} strokeWidth={2} />
      </button>
      <span className="text-body font-semibold text-ink min-w-[20px] text-center">
        {value}
      </span>
      <button
        aria-label={tIncrease}
        onClick={onPlus}
        className="w-7 h-7 rounded-full hover:bg-canvas flex items-center justify-center text-ink"
      >
        <Plus size={16} strokeWidth={2} />
      </button>
    </div>
  );
}
