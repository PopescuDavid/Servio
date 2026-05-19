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
        {/* Brand slot. Logo and text are swapped in/out — never both
            on screen at the same time, because:
              * on mobile the bar barely fits the title alongside the
                search + "Cere nota" buttons, and a wide wordmark logo
                next to "◆ Maison" forced an ugly "Mai…" truncation;
              * the logo IS the brand identity once the diner has
                scrolled past the hero, so the text label would be
                visually redundant. The big logo in the hero already
                covered the introduction.
            Both elements stay in the DOM and transition max-width +
            opacity together so the swap reads as a single smooth
            morph (text shrinks left → logo expands left) rather than
            a hard cut. */}
        <span
          aria-hidden={!showStickyLogo}
          className={
            "inline-flex items-center overflow-hidden transition-[max-width,opacity] duration-300 ease-out shrink-0 " +
            (showStickyLogo
              ? "max-w-[180px] opacity-100"
              : "max-w-0 opacity-0")
          }
        >
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logoUrl}
              alt=""
              decoding="async"
              onError={() => setLogoBroken(true)}
              className="h-7 w-auto max-w-[180px] object-contain shrink-0"
            />
          ) : null}
        </span>

        <div
          aria-hidden={showStickyLogo}
          className={
            "font-serif text-ink tracking-[-0.01em] truncate min-w-0 transition-[max-width,opacity] duration-300 ease-out " +
            (showStickyLogo
              ? "max-w-0 opacity-0"
              : "max-w-full opacity-100")
          }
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
