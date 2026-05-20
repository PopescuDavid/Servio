"use client";

// Minimal sticky top bar for the diner menu. The bar is intentionally
// quiet — restaurant name on the left in a refined weight, a subtle search
// glyph in the middle-right, and the only thing that stands out: the
// "Cere nota" button rendered through `rightSlot`. Most diners never tap
// anything else up here, so the bar earns its space by staying out of the
// way until they need it.
//
// Logo behaviour:
//   * Above the fold, HeroCover shows the big centred restaurant logo —
//     the sticky bar deliberately stays text-only so the brand isn't
//     duplicated visually while the hero is in view.
//   * Once the diner scrolls past the hero, the sticky bar fades a small
//     logo in next to the name so brand identity persists during browsing.
//     The transition is driven by an IntersectionObserver on the hero's
//     `[data-diner-hero]` root, so the timing is exact regardless of the
//     hero's actual height on this viewport.

import { useEffect, useState } from "react";
import { Search, X } from "lucide-react";
import { useLocale } from "./LocaleProvider";
import { LanguageToggle } from "./LanguageToggle";

type Props = {
  brandMark: string;
  // Public URL of the uploaded restaurant logo. When set, the sticky
  // bar reveals a small copy of the logo once the hero scrolls out of
  // view. When null, the bar stays text-only as before.
  logoUrl?: string | null;
  searchOpen: boolean;
  onToggleSearch: () => void;
  rightSlot?: React.ReactNode;
};

export function RestaurantHeader({
  brandMark,
  logoUrl,
  searchOpen,
  onToggleSearch,
  rightSlot,
}: Props) {
  const { t } = useLocale();
  const [scrolled, setScrolled] = useState(false);
  // `pastHero` flips true the moment the hero scrolls out of the
  // intersection area (top 64px of the viewport, where the sticky
  // header lives). Drives the logo fade-in.
  const [pastHero, setPastHero] = useState(false);
  // Defensive: if the saved logo URL 404s (file deleted from storage,
  // CDN expiry, etc.), onError flips this and the bar quietly returns
  // to text-only instead of shipping a broken-image icon. Reset on
  // URL change so a one-off network blip can't poison the cell.
  const [logoBroken, setLogoBroken] = useState(false);
  useEffect(() => {
    setLogoBroken(false);
  }, [logoUrl]);

  const showStickyLogo = !!logoUrl && !logoBroken && pastHero;

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Observe the hero with the sticky bar's height baked into rootMargin.
  // Negative top margin shrinks the observed area so the observer fires
  // the instant the hero would tuck under the sticky bar, not when it
  // crosses the actual top of the viewport — perfect cue for swapping
  // in the small logo.
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (typeof IntersectionObserver === "undefined") return;
    const hero = document.querySelector("[data-diner-hero]");
    if (!hero) return;
    const observer = new IntersectionObserver(
      ([entry]) => setPastHero(!entry.isIntersecting),
      // 64px = the sticky header's height (`h-16`). The bottom margin
      // is generous so micro-scrolls near the boundary don't oscillate.
      { rootMargin: "-64px 0px 0px 0px", threshold: 0 }
    );
    observer.observe(hero);
    return () => observer.disconnect();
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
        {/* Brand slot. Two distinct UX paths based on whether the
            owner uploaded a logo:
              * Logo present — ONLY the logo renders, and only after
                the diner scrolls past the hero (the big logo there
                covers brand identity above the fold). No textual
                fallback at any point — the owner already chose the
                logo as the brand surface, doubling it with text
                would clutter the bar and forced "Mai…" truncations
                on mobile.
              * No logo — the textual brandMark renders permanently,
                same as before the logo feature shipped, so
                restaurants without artwork still get a brand
                anchor in the sticky bar. */}
        {logoUrl && !logoBroken ? (
          <span
            aria-hidden={!showStickyLogo}
            className={
              "inline-flex items-center overflow-hidden transition-[max-width,opacity] duration-300 ease-out shrink-0 " +
              (showStickyLogo
                ? "max-w-[180px] opacity-100"
                : "max-w-0 opacity-0")
            }
          >
            {/* alt = the brand mark so screen readers announce the
                restaurant once the logo is visible. Without it, an
                SR user past the hero would hear nothing for the
                brand in the sticky bar. onError flips logoBroken,
                which re-evaluates this whole branch and falls
                through to the textual fallback below — no broken
                icon ever ships to a diner. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={logoUrl}
              alt={brandMark || "Logo restaurant"}
              decoding="async"
              onError={() => setLogoBroken(true)}
              className="h-7 w-auto max-w-[180px] object-contain shrink-0"
            />
          </span>
        ) : (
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
        )}

        <div className="ml-auto flex items-center gap-2 shrink-0">
          <LanguageToggle />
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
