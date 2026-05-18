"use client";

// Slim success banner shown briefly after a successful order. Auto-dismisses
// after 6 seconds (configurable via `lingerMs`). Tapping × closes early.
// Sits above the sticky chrome so it's visible without scrolling.

import { useEffect } from "react";
import { Check, X } from "lucide-react";

import { useLocale } from "./LocaleProvider";

type Props = {
  itemCount: number;
  totalBani: number;
  onDismiss: () => void;
  lingerMs?: number;
};

export function OrderConfirmation({
  itemCount,
  totalBani,
  onDismiss,
  lingerMs = 6000,
}: Props) {
  const { t, formatPrice } = useLocale();

  useEffect(() => {
    const id = setTimeout(onDismiss, lingerMs);
    return () => clearTimeout(id);
  }, [onDismiss, lingerMs]);

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-3 left-3 right-3 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:max-w-[420px] z-[2100] bg-[#0a6b3b] text-white rounded-lg shadow-product px-4 py-3 flex items-start gap-3"
    >
      <div className="shrink-0 size-8 rounded-full bg-white/15 flex items-center justify-center">
        <Check size={18} strokeWidth={2.25} />
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-body font-semibold">{t("order_placed")}</div>
        <div className="text-caption text-white/85 mt-0.5">
          {t("item", { n: itemCount })} · {formatPrice(totalBani)}
        </div>
      </div>
      <button
        type="button"
        aria-label={t("close")}
        onClick={onDismiss}
        className="shrink-0 size-8 rounded-full hover:bg-white/10 flex items-center justify-center"
      >
        <X size={16} strokeWidth={1.75} />
      </button>
    </div>
  );
}
