"use client";

// Fixed floating bottom bar showing cart summary + a "Plasează comanda" CTA.
// Tapping the summary expands a tray with each line (stepper + remove +
// edit) and a Subtotal · TVA · Total breakdown. The tray respects the
// restaurant's tax_rate_bps and min_order_bani.
//
// Placement itself happens in the parent (DinerMenu) so it owns the success
// banner + cart reset. We expose `onPlace` + `placing` props so the bar
// shows a pending state and inline error without owning the action.

import { useEffect, useState } from "react";
import { ChevronUp, ChevronDown, Plus, Minus, X, Pencil } from "lucide-react";
import { useCart, lineTotalBani, type CartLine } from "./CartProvider";
import { useLocale } from "./LocaleProvider";

type Props = {
  disabled?: boolean;
  taxRateBps: number;
  minOrderBani: number;
  serviceChargeBps: number;
  onEdit: (index: number, line: CartLine) => void;
  onPlace: () => void;
  placing: boolean;
  errorMessage: string | null;
};

export function OrderBar({
  disabled = false,
  taxRateBps,
  minOrderBani,
  serviceChargeBps,
  onEdit,
  onPlace,
  placing,
  errorMessage,
}: Props) {
  const { items, setQuantity, removeAt } = useCart();
  const { t, formatPrice } = useLocale();
  const [expanded, setExpanded] = useState(false);

  // Close the expanded tray on Escape — diners on phones swipe down or hit
  // back, but desktop browsers need the key. The body click-outside is
  // handled by a backdrop element below; we register that here too so
  // taps anywhere outside the tray collapse it without consuming the tap
  // event for items in the menu (the backdrop sits BEHIND the floating
  // bar's z-index but ABOVE the page).
  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setExpanded(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [expanded]);

  if (items.length === 0) return null;

  const total = items.reduce((acc, x) => acc + lineTotalBani(x), 0);
  // Prices on the menu are VAT-inclusive; extract VAT for display.
  const subtotal = Math.round((total * 10000) / (10000 + taxRateBps));
  const vat = total - subtotal;
  const service = serviceChargeBps
    ? Math.round((total * serviceChargeBps) / 10000)
    : 0;
  const grandTotal = total + service;

  const belowMin = minOrderBani > 0 && total < minOrderBani;
  const placeDisabled = disabled || belowMin;

  return (
    <>
      {expanded ? (
        <>
          {/* Backdrop — click outside the tray to collapse. Sits under the
              tray (z-1399) and under the sticky bar (z-1500), so taps on
              the bar still toggle expand normally. */}
          <button
            type="button"
            aria-label={t("close")}
            onClick={() => setExpanded(false)}
            className="fixed inset-0 z-[1399] bg-black/20"
          />
        <div
          className="fixed inset-x-0 z-[1400] bg-canvas border-t border-hairline shadow-product"
          style={{ bottom: "calc(64px + env(safe-area-inset-bottom))" }}
        >
          <div className="max-w-grid mx-auto px-4 sm:px-6 lg:px-10 py-4 max-h-[60vh] overflow-y-auto">
            <div className="text-caption font-semibold text-ink uppercase tracking-wider mb-3">
              {t("your_order")}
            </div>
            <ul className="flex flex-col gap-3">
              {items.map((line, i) => (
                <li
                  key={i}
                  className="flex items-start gap-3 py-2 border-b border-parchment last:border-b-0"
                >
                  <div className="flex-1 min-w-0">
                    <div className="text-body text-ink truncate">
                      {line.name}
                    </div>
                    {line.selections.length > 0 ? (
                      <div className="text-caption text-ink-muted truncate">
                        {line.selections.map((s) => s.choiceLabel).join(" · ")}
                      </div>
                    ) : null}
                    <div className="text-caption text-ink-muted mt-0.5">
                      {formatPrice(line.unitPriceBani)} ·{" "}
                      {formatPrice(lineTotalBani(line))}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      aria-label={t("edit")}
                      onClick={() => onEdit(i, line)}
                      className="w-8 h-8 rounded-full text-ink-muted hover:text-ink hover:bg-parchment flex items-center justify-center"
                    >
                      <Pencil size={14} strokeWidth={1.75} />
                    </button>
                    <div className="flex items-center bg-parchment rounded-pill h-8 px-1 gap-0.5">
                      <button
                        aria-label={t("decrease")}
                        onClick={() => setQuantity(i, line.quantity - 1)}
                        className="w-6 h-6 rounded-full hover:bg-canvas flex items-center justify-center text-ink"
                      >
                        <Minus size={14} strokeWidth={2} />
                      </button>
                      <span className="text-caption font-semibold text-ink min-w-[18px] text-center">
                        {line.quantity}
                      </span>
                      <button
                        aria-label={t("increase")}
                        onClick={() => setQuantity(i, line.quantity + 1)}
                        className="w-6 h-6 rounded-full hover:bg-canvas flex items-center justify-center text-ink"
                      >
                        <Plus size={14} strokeWidth={2} />
                      </button>
                    </div>
                    <button
                      aria-label={t("remove")}
                      onClick={() => removeAt(i)}
                      className="w-8 h-8 rounded-full text-ink-muted hover:text-ink hover:bg-parchment flex items-center justify-center"
                    >
                      <X size={14} strokeWidth={1.75} />
                    </button>
                  </div>
                </li>
              ))}
            </ul>

            <div className="mt-4 flex flex-col gap-1 text-caption">
              <div className="flex justify-between text-ink-muted">
                <span>{t("subtotal")}</span>
                <span>{formatPrice(subtotal)}</span>
              </div>
              <div className="flex justify-between text-ink-muted">
                <span>
                  {t("vat")} {Math.round(taxRateBps / 100)}%
                </span>
                <span>{formatPrice(vat)}</span>
              </div>
              {service > 0 ? (
                <div className="flex justify-between text-ink-muted">
                  <span>Service {Math.round(serviceChargeBps / 100)}%</span>
                  <span>{formatPrice(service)}</span>
                </div>
              ) : null}
              <div className="flex justify-between text-body text-ink font-semibold mt-1 pt-2 border-t border-hairline">
                <span>{t("total")}</span>
                <span>{formatPrice(grandTotal)}</span>
              </div>
            </div>
          </div>
        </div>
        </>
      ) : null}

      <div
        className="fixed bottom-0 inset-x-0 z-[1500]"
        style={{
          background: "rgba(255,255,255,0.85)",
          backdropFilter: "saturate(180%) blur(24px)",
          WebkitBackdropFilter: "saturate(180%) blur(24px)",
          borderTop: "1px solid rgba(0,0,0,0.06)",
          boxShadow: "0 -8px 32px -16px rgba(0,0,0,0.22)",
          paddingBottom: "env(safe-area-inset-bottom)",
        }}
      >
        {belowMin ? (
          <div className="bg-amber-500/15 text-amber-900 text-caption px-4 sm:px-6 lg:px-10 py-1.5 text-center">
            {t("min_order_below", {
              m: ((minOrderBani - total) / 100).toLocaleString("ro-RO", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              }),
            })}
          </div>
        ) : null}
        {errorMessage ? (
          <div className="bg-[#fef0ee] text-[#b3261e] text-caption px-4 sm:px-6 lg:px-10 py-1.5 text-center border-b border-[#f5c4bf]">
            {errorMessage}
          </div>
        ) : null}
        <div className="h-bar max-w-grid mx-auto flex items-center justify-between px-4 sm:px-6 lg:px-10 gap-3 sm:gap-4">
          <button
            onClick={() => setExpanded((x) => !x)}
            className="text-body text-ink flex items-center gap-2 group min-w-0 flex-1"
          >
            <span className="relative shrink-0 flex items-center justify-center w-9 h-9 rounded-full bg-ink text-white text-caption font-semibold shadow-[0_4px_12px_-4px_rgba(0,0,0,0.35)]">
              {items.reduce((a, x) => a + x.quantity, 0)}
            </span>
            <span className="flex flex-col items-start leading-tight min-w-0">
              <span className="text-[11px] uppercase tracking-[0.16em] text-ink-muted font-medium">
                {t("your_order")}
              </span>
              <strong className="font-semibold text-ink truncate max-w-full">
                {formatPrice(grandTotal)}
              </strong>
            </span>
            {expanded ? (
              <ChevronDown
                size={14}
                strokeWidth={1.75}
                className="text-ink-muted ml-1 shrink-0"
              />
            ) : (
              <ChevronUp
                size={14}
                strokeWidth={1.75}
                className="text-ink-muted ml-1 shrink-0"
              />
            )}
          </button>
          <button
            disabled={placeDisabled || placing}
            onClick={onPlace}
            aria-busy={placing}
            className="shrink-0 bg-ink text-white rounded-pill px-5 sm:px-6 py-3 text-body font-semibold tracking-[-0.005em] shadow-[0_8px_22px_-8px_rgba(0,0,0,0.4)] hover:bg-ink-80 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {placing ? "Se trimite…" : t("place_order")}
          </button>
        </div>
      </div>
    </>
  );
}
