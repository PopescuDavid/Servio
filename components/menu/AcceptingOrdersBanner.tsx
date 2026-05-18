"use client";

// Top-of-page ribbon shown when the owner has flipped `is_accepting_orders`
// off. Rendered above the sticky header (in `DinerMenu`) so it doesn't fight
// with the header / chip-rail stacking context. The diner can still browse
// — the banner explains why "Plasează comanda" won't fire.

import { useLocale } from "./LocaleProvider";

export function AcceptingOrdersBanner() {
  const { t } = useLocale();

  return (
    <div className="bg-[#1d1d1f] text-white py-3">
      <div className="max-w-grid mx-auto px-4 sm:px-6 lg:px-10 text-center">
        <div className="text-body font-semibold">{t("not_accepting_orders")}</div>
        <div className="text-caption text-white/75 mt-0.5">
          {t("not_accepting_orders_sub")}
        </div>
      </div>
    </div>
  );
}
