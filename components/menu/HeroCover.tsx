"use client";

// Editorial hero cover for the diner menu. Scrolls naturally — sticky chrome
// (RestaurantHeader + CategoryChipRail) takes over once it's out of view.
// Plays the role of a "front page" on a printed menu: a big visual mark
// (uploaded logo when available, otherwise the brandMark text in serif
// display), soft welcome line, and the active-table pill.

import { useEffect, useState } from "react";
import { useLocale } from "./LocaleProvider";

type Props = {
  restaurantName: string;
  brandMark: string;
  // Public URL of the uploaded restaurant logo. When present, takes the
  // place of the serif brandMark text — same job (anchor the brand at
  // the top of the diner page) with the owner's actual artwork instead
  // of a stylised letter. Falls back to the serif text when null or
  // when the image fails to load.
  logoUrl?: string | null;
  tableCode: string;
};

export function HeroCover({
  restaurantName,
  brandMark,
  logoUrl,
  tableCode,
}: Props) {
  const { t } = useLocale();
  const display = brandMark || restaurantName;

  // Defensive img-error fallback. If the saved logo URL 404s (file
  // deleted from storage outside the app, CDN expiry, etc.), we
  // silently swap to the serif text rather than showing the broken-
  // image glyph. Resets whenever the URL prop changes so a one-off
  // network blip during the first paint can't poison the cell.
  const [logoBroken, setLogoBroken] = useState(false);
  useEffect(() => {
    setLogoBroken(false);
  }, [logoUrl]);
  const showLogo = !!logoUrl && !logoBroken;

  return (
    <section
      aria-label={restaurantName}
      data-diner-hero
      className="relative isolate overflow-hidden bg-cream"
    >
      {/* Warm gradient + subtle radial highlights — fakes a luxe printed page. */}
      <div
        aria-hidden
        className="absolute inset-0 -z-10"
        style={{
          background:
            "radial-gradient(120% 80% at 20% 0%, #fff7ea 0%, transparent 55%), radial-gradient(120% 80% at 100% 100%, #f1e6d0 0%, transparent 50%), linear-gradient(180deg, #fbf6ec 0%, #f5ecda 100%)",
        }}
      />
      {/* Faint grain — adds tactile feel without weight on the JS bundle. */}
      <div
        aria-hidden
        className="absolute inset-0 -z-10 opacity-[0.06] mix-blend-multiply"
        style={{
          backgroundImage:
            "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/></filter><rect width='100%' height='100%' filter='url(%23n)' opacity='0.5'/></svg>\")",
        }}
      />

      <div className="max-w-text mx-auto px-5 sm:px-10 pt-9 sm:pt-14 lg:pt-20 pb-10 sm:pb-16 lg:pb-20 text-center">
        <div className="text-[11px] uppercase tracking-[0.32em] text-ink/55 font-medium">
          {t("welcome_eyebrow")}
        </div>

        {showLogo ? (
          // Logo branch — fixed responsive max-height + auto width
          // means icon-only AND wordmark logos both render at their
          // natural aspect ratio without distortion. max-w-full
          // protects very wide logos on narrow viewports.
          // object-contain caps the rendered box without stretching
          // the image. decoding="async" prevents the logo from
          // blocking the rest of the hero from painting.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={logoUrl ?? undefined}
            alt={restaurantName}
            decoding="async"
            onError={() => setLogoBroken(true)}
            className="mt-4 sm:mt-5 mx-auto max-h-28 sm:max-h-36 lg:max-h-44 w-auto max-w-full object-contain"
          />
        ) : (
          <h1
            className="mt-3 sm:mt-4 font-serif text-ink leading-[0.95] tracking-[-0.02em]"
            style={{
              fontSize: "clamp(36px, 8.5vw, 64px)",
              fontVariationSettings: "'opsz' 144, 'SOFT' 50",
              fontWeight: 500,
            }}
          >
            {display}
          </h1>
        )}

        <p className="mt-3 sm:mt-4 text-body text-ink/70 max-w-md mx-auto">
          {t("hero_subtitle")}
        </p>

        <div className="mt-6 sm:mt-7 inline-flex items-center gap-2 px-4 py-1.5 rounded-pill bg-ink/[0.06] backdrop-blur-sm border border-ink/[0.08]">
          <span
            aria-hidden
            className="w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-[0_0_0_3px_rgba(16,185,129,0.18)]"
          />
          <span className="text-caption text-ink-80">
            {t("table_label")}{" "}
            <strong className="font-semibold text-ink">{tableCode}</strong>
          </span>
        </div>
      </div>
    </section>
  );
}
