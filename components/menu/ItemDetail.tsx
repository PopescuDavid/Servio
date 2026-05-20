"use client";

// Item configurator. Bottom sheet on mobile, centered modal on desktop.
// Drives off `item.options` (no hardcoded groups). Supports either adding
// a new line or editing an existing one (when `editingIndex` is set).

import { useState } from "react";
import { Plus, Minus, X } from "lucide-react";
import type { Item, ItemOption } from "@/lib/menu/types";
import type { StringKey } from "@/lib/menu/i18n";
import { formatPortion } from "@/lib/menu/format";
import { useCart, type CartLine, type CartSelection } from "./CartProvider";
import { useLocale } from "./LocaleProvider";

type Props = {
  item: Item | null;
  editingIndex: number | null;
  // For edit mode, the original line drives the initial selection + quantity.
  initialLine: CartLine | null;
  onClose: () => void;
};

function initialSingle(group: ItemOption): string | null {
  if (group.choices.length === 0) return null;
  const def = group.choices.find((c) => c.isDefault);
  if (def) return def.id;
  return group.isRequired ? group.choices[0].id : null;
}

export function ItemDetail({ item, editingIndex, initialLine, onClose }: Props) {
  const { addOne, replaceAt } = useCart();
  const { t, locale, formatPrice } = useLocale();

  // Pre-seed selections from initialLine if editing, else from defaults.
  const seededSingles: Record<string, string | null> = item
    ? Object.fromEntries(
        item.options
          .filter((o) => o.kind === "single")
          .map((o) => {
            const fromLine = initialLine?.selections.find(
              (s) => s.optionId === o.id
            );
            return [o.id, fromLine?.choiceId ?? initialSingle(o)];
          })
      )
    : {};
  const seededMultis: Record<string, string[]> = item
    ? Object.fromEntries(
        item.options
          .filter((o) => o.kind === "multi")
          .map((o) => [
            o.id,
            (initialLine?.selections ?? [])
              .filter((s) => s.optionId === o.id)
              .map((s) => s.choiceId),
          ])
      )
    : {};

  const [singles, setSingles] = useState(seededSingles);
  const [multis, setMultis] = useState(seededMultis);
  const [quantity, setQuantity] = useState(initialLine?.quantity ?? 1);

  if (!item) return null;

  const portion = formatPortion(
    { weightGrams: item.weightGrams, volumeMl: item.volumeMl },
    locale
  );

  const selections: CartSelection[] = [];
  let extras = 0;
  for (const group of item.options) {
    if (group.kind === "single") {
      const choiceId = singles[group.id];
      if (!choiceId) continue;
      const c = group.choices.find((x) => x.id === choiceId);
      if (!c) continue;
      extras += c.priceDeltaBani;
      selections.push({
        optionId: group.id,
        optionName: group.name,
        choiceId: c.id,
        choiceLabel: c.label,
        priceDeltaBani: c.priceDeltaBani,
      });
    } else {
      for (const choiceId of multis[group.id] ?? []) {
        const c = group.choices.find((x) => x.id === choiceId);
        if (!c) continue;
        extras += c.priceDeltaBani;
        selections.push({
          optionId: group.id,
          optionName: group.name,
          choiceId: c.id,
          choiceLabel: c.label,
          priceDeltaBani: c.priceDeltaBani,
        });
      }
    }
  }

  const unitPrice = item.priceBani + extras;
  const total = unitPrice * quantity;

  const missingRequired = item.options.some(
    (g) => g.kind === "single" && g.isRequired && !singles[g.id]
  );

  const setSingle = (groupId: string, choiceId: string) =>
    setSingles((s) => ({ ...s, [groupId]: choiceId }));
  const toggleMulti = (groupId: string, choiceId: string) =>
    setMultis((m) => {
      const cur = m[groupId] ?? [];
      return {
        ...m,
        [groupId]: cur.includes(choiceId)
          ? cur.filter((x) => x !== choiceId)
          : [...cur, choiceId],
      };
    });

  const isEditing = editingIndex !== null;

  const onAdd = () => {
    if (missingRequired) return;
    if (isEditing && editingIndex !== null) {
      replaceAt(editingIndex, {
        itemId: item.id,
        name: item.name,
        unitPriceBani: unitPrice,
        selections,
        quantity,
      });
    } else {
      // We can't reuse `addOne` directly because it adds quantity=1. Do
      // `quantity` additions via the merge logic to stay consistent.
      for (let i = 0; i < quantity; i++) {
        addOne({
          itemId: item.id,
          name: item.name,
          unitPriceBani: unitPrice,
          selections,
        });
      }
    }
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[2000] bg-black/40 flex items-end sm:items-center justify-center"
      onClick={onClose}
    >
      <div
        className="bg-canvas w-full sm:max-w-[560px] sm:rounded-lg rounded-t-lg flex flex-col max-h-[88vh] overflow-hidden shadow-product"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="relative w-full h-[220px] sm:h-[260px] shrink-0"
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
              className="w-full h-full object-cover"
              decoding="async"
            />
          ) : (
            <div
              className="absolute inset-0 flex items-center justify-center text-white/80 font-serif"
              style={{
                fontSize: "72px",
                fontVariationSettings: "'opsz' 144",
                fontWeight: 500,
              }}
            >
              {item.name.charAt(0).toUpperCase()}
            </div>
          )}
          <div
            aria-hidden
            className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/40 to-transparent"
          />
          <button
            aria-label={t("close")}
            onClick={onClose}
            className="absolute top-3 right-3 bg-canvas/95 backdrop-blur-sm rounded-full w-9 h-9 flex items-center justify-center text-ink shadow-md hover:bg-canvas"
          >
            <X size={18} strokeWidth={1.75} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 sm:p-8 flex flex-col gap-5">
          <div>
            <h3
              className="text-ink leading-tight font-serif tracking-[-0.01em]"
              style={{
                fontSize: "clamp(26px, 5vw, 32px)",
                fontVariationSettings: "'opsz' 144",
                fontWeight: 500,
              }}
            >
              {item.name}
            </h3>
            {portion ? (
              <div className="text-caption text-ink-muted mt-1">{portion}</div>
            ) : null}
          </div>

          {item.description ? (
            <p className="text-body text-ink">{item.description}</p>
          ) : null}

          {item.allergens.length > 0 ? (
            <p className="text-caption text-ink-muted">
              <span className="font-semibold text-ink">{t("contains")}:</span>{" "}
              {item.allergens
                .map((a) => t(`allergen_${a}` as StringKey))
                .join(", ")}
            </p>
          ) : null}

          {item.options.map((group) => (
            <div key={group.id}>
              <div className="text-caption font-semibold text-ink mb-2 flex items-center gap-2">
                <span>{group.name}</span>
                {group.isRequired ? (
                  <span className="text-[11px] text-ink-muted uppercase tracking-wider">
                    · {t("required")}
                  </span>
                ) : null}
              </div>
              <div className="flex flex-wrap gap-2">
                {group.choices.map((c) => {
                  const selected =
                    group.kind === "single"
                      ? singles[group.id] === c.id
                      : (multis[group.id] ?? []).includes(c.id);
                  return (
                    <button
                      key={c.id}
                      onClick={() =>
                        group.kind === "single"
                          ? setSingle(group.id, c.id)
                          : toggleMulti(group.id, c.id)
                      }
                      className={
                        "rounded-pill px-4 py-2 text-caption min-h-[40px] flex items-center gap-1.5 " +
                        (selected
                          ? "border-2 border-focus font-semibold text-ink"
                          : "border border-hairline text-ink hover:bg-parchment")
                      }
                    >
                      <span>{c.label}</span>
                      {c.priceDeltaBani > 0 ? (
                        <span className="text-[11px] text-ink-muted">
                          +{formatPrice(c.priceDeltaBani)}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          <div className="flex items-center justify-between mt-2">
            <span className="text-caption text-ink-muted">{t("quantity")}</span>
            <div className="flex items-center bg-parchment rounded-pill h-10 px-1 gap-1">
              <button
                aria-label={t("decrease")}
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="w-8 h-8 rounded-full hover:bg-canvas flex items-center justify-center text-ink"
              >
                <Minus size={16} strokeWidth={2} />
              </button>
              <span className="text-body font-semibold text-ink min-w-[24px] text-center">
                {quantity}
              </span>
              <button
                aria-label={t("increase")}
                onClick={() => setQuantity((q) => q + 1)}
                className="w-8 h-8 rounded-full hover:bg-canvas flex items-center justify-center text-ink"
              >
                <Plus size={16} strokeWidth={2} />
              </button>
            </div>
          </div>
        </div>

        {/* Sticky CTA footer — keeps "Add to order" visible even on tall
            configurators (many option groups + long description). Without
            this, the diner has to scroll past every option group to find
            the button on small phones. */}
        <div
          className="shrink-0 border-t border-hairline/70 bg-canvas px-6 sm:px-8 py-4"
          style={{ paddingBottom: "calc(1rem + env(safe-area-inset-bottom))" }}
        >
          <button
            onClick={onAdd}
            disabled={missingRequired}
            className="bg-ink text-white rounded-pill py-3.5 px-7 text-body font-semibold tracking-[-0.005em] w-full shadow-[0_10px_28px_-10px_rgba(0,0,0,0.45)] hover:bg-ink-80 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {missingRequired
              ? t("pick_an_option")
              : `${isEditing ? t("save_changes") : t("add_to_order")} · ${formatPrice(total)}`}
          </button>
        </div>
      </div>
    </div>
  );
}
