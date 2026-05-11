"use client";

// Sticky compact top bar for the diner menu. Brand mark left, table badge
// center on desktop / right on mobile, search toggle right. Replaces the
// old GlobalNav which had Sign-in / bag chrome that doesn't belong on a
// diner phone.

import { Search, X } from "lucide-react";
import { useLocale } from "./LocaleProvider";

type Props = {
  brandMark: string;
  tableCode: string;
  searchOpen: boolean;
  onToggleSearch: () => void;
};

export function RestaurantHeader({
  brandMark,
  tableCode,
  searchOpen,
  onToggleSearch,
}: Props) {
  const { t } = useLocale();
  return (
    <header className="sticky top-0 inset-x-0 z-[1000] h-14 bg-canvas border-b border-hairline flex items-center px-4 sm:px-6 gap-3">
      <div className="font-display font-semibold text-[17px] tracking-[-0.02em] text-ink truncate">
        {brandMark}
      </div>
      <div className="ml-auto flex items-center gap-2">
        <span className="text-caption text-ink-muted whitespace-nowrap">
          {t("table_label")}{" "}
          <span className="text-ink font-semibold">{tableCode}</span>
        </span>
        <button
          aria-label={searchOpen ? t("close") : t("search_placeholder")}
          onClick={onToggleSearch}
          className="rounded-full w-9 h-9 flex items-center justify-center text-ink hover:bg-parchment"
        >
          {searchOpen ? (
            <X size={18} strokeWidth={1.75} />
          ) : (
            <Search size={18} strokeWidth={1.75} />
          )}
        </button>
      </div>
    </header>
  );
}
