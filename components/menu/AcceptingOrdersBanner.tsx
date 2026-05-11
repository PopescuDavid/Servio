"use client";

// Sticky ribbon shown at the top of the diner menu when the owner has
// flipped the `is_accepting_orders` kill-switch off. The diner can still
// browse — the banner explains why "Place order" won't work.

import { useLocale } from "./LocaleProvider";

export function AcceptingOrdersBanner() {
  const { t } = useLocale();

  return (
    <div className="sticky top-nav z-[950] bg-[#1d1d1f] text-white px-6 py-3 text-center">
      <div className="text-body font-semibold">{t("not_accepting_orders")}</div>
      <div className="text-caption text-white/75 mt-0.5">
        {t("not_accepting_orders_sub")}
      </div>
    </div>
  );
}
