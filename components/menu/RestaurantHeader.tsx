"use client";

// Minimal sticky top bar for the diner menu. The bar is intentionally
// quiet — restaurant name on the left in a refined weight, a subtle search
// glyph in the middle-right, and the only thing that stands out: the
// "Cere nota" button rendered through `rightSlot`. Most diners never tap
// anything else up here, so the bar earns its space by staying out of the
// way until they need it.

import { useEffect, useState } from "react";
import { Search, X } from "lucide-react";
import { useLocale } from "./LocaleProvider";

type Props = {
  brandMark: string;
  searchOpen: boolean;
  onToggleSearch: () => void;
  rightSlot?: React.ReactNode;
};

export function RestaurantHeader({
  brandMark,
  searchOpen,
  onToggleSearch,
  rightSlot,
}: Props) {
  const { t } = useLocale();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className="sticky top-0 inset-x-0 z-[1000] h-16 transition-[border,box-shadow] duration-200"
      style={{
        background: "rgba(255,255,255,0.82)",
        backdropFilter: "saturate(180%) blur(20px)",
        WebkitBackdropFilter: "saturate(180%) blur(20px)",
        borderBottom: scrolled
          ? "1px solid rgba(0,0,0,0.06)"
          : "1px solid transparent",
        boxShadow: scrolled
          ? "0 6px 24px -16px rgba(0,0,0,0.18)"
          : "none",
      }}
    >
      <div className="max-w-grid mx-auto h-full flex items-center px-4 sm:px-6 lg:px-10 gap-3">
        <div
          className="font-serif text-ink tracking-[-0.01em] truncate min-w-0"
          style={{
            fontSize: "19px",
            lineHeight: 1.1,
            fontVariationSettings: "'opsz' 144",
            fontWeight: 500,
          }}
        >
          {brandMark}
        </div>

        <div className="ml-auto flex items-center gap-2 shrink-0">
          <button
            aria-label={searchOpen ? t("close") : t("open_search")}
            onClick={onToggleSearch}
            className={
              "rounded-full w-11 h-11 flex items-center justify-center transition-colors " +
              (searchOpen
                ? "bg-ink/[0.06] text-ink"
                : "text-ink-muted hover:text-ink hover:bg-ink/[0.04]")
            }
          >
            {searchOpen ? (
              <X size={18} strokeWidth={1.75} />
            ) : (
              <Search size={18} strokeWidth={1.75} />
            )}
          </button>
          {rightSlot}
        </div>
      </div>
    </header>
  );
}
