"use client";

// Sticky compact top bar for the diner menu. Brand mark on the left, search
// toggle on the right. The diner is already seated and the table is encoded
// in the URL/session, so we don't print the table code here — it's dashboard
// chrome, not diner chrome.

import { Search, X } from "lucide-react";
import { useLocale } from "./LocaleProvider";

type Props = {
  brandMark: string;
  searchOpen: boolean;
  onToggleSearch: () => void;
  // Right-of-search slot for action buttons (e.g. "Cere nota"). Keeps the
  // header generic — the diner page composes whatever it wants here.
  rightSlot?: React.ReactNode;
};

export function RestaurantHeader({
  brandMark,
  searchOpen,
  onToggleSearch,
  rightSlot,
}: Props) {
  const { t } = useLocale();
  return (
    <header className="sticky top-0 inset-x-0 z-[1000] h-14 bg-canvas border-b border-hairline flex items-center px-4 sm:px-6 gap-3">
      <div className="font-display font-semibold text-[17px] tracking-[-0.02em] text-ink truncate">
        {brandMark}
      </div>
      <div className="ml-auto flex items-center gap-2">
        <button
          aria-label={searchOpen ? t("close") : t("open_search")}
          onClick={onToggleSearch}
          className="rounded-full w-9 h-9 flex items-center justify-center text-ink hover:bg-parchment"
        >
          {searchOpen ? (
            <X size={18} strokeWidth={1.75} />
          ) : (
            <Search size={18} strokeWidth={1.75} />
          )}
        </button>
        {rightSlot}
      </div>
    </header>
  );
}
