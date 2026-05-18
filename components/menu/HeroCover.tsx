"use client";

// Editorial hero cover for the diner menu. Scrolls naturally — sticky chrome
// (RestaurantHeader + CategoryChipRail) takes over once it's out of view.
// Plays the role of a "front page" on a printed menu: brand mark large in
// serif display, soft welcome line, table pill, and a tiny scroll cue.

import { useLocale } from "./LocaleProvider";

type Props = {
  restaurantName: string;
  brandMark: string;
  tableCode: string;
};

export function HeroCover({ restaurantName, brandMark, tableCode }: Props) {
  const { t } = useLocale();
  const display = brandMark || restaurantName;

  return (
    <section
      aria-label={restaurantName}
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

      <div className="max-w-text mx-auto px-6 sm:px-10 pt-12 sm:pt-16 lg:pt-24 pb-14 sm:pb-20 lg:pb-24 text-center">
        <div className="text-[11px] uppercase tracking-[0.32em] text-ink/55 font-medium">
          {t("welcome_eyebrow")}
        </div>
        <h1
          className="mt-4 sm:mt-5 font-serif text-ink leading-[0.95] tracking-[-0.02em]"
          style={{
            fontSize: "clamp(40px, 9vw, 68px)",
            fontVariationSettings: "'opsz' 144, 'SOFT' 50",
            fontWeight: 500,
          }}
        >
          {display}
        </h1>
        <p className="mt-4 text-body text-ink/70 max-w-md mx-auto">
          {t("hero_subtitle")}
        </p>

        <div className="mt-7 inline-flex items-center gap-2 px-4 py-1.5 rounded-pill bg-ink/[0.06] backdrop-blur-sm border border-ink/[0.08]">
          <span
            aria-hidden
            className="w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-[0_0_0_3px_rgba(16,185,129,0.18)]"
          />
          <span className="text-caption text-ink-80">
            {t("table_label")}{" "}
            <strong className="font-semibold text-ink">{tableCode}</strong>
          </span>
        </div>

        <div
          aria-hidden
          className="mt-10 flex items-center justify-center gap-3 text-ink/40"
        >
          <span className="h-px w-10 bg-ink/15" />
          <span className="text-[11px] uppercase tracking-[0.28em]">
            {t("menu_eyebrow")}
          </span>
          <span className="h-px w-10 bg-ink/15" />
        </div>
      </div>
    </section>
  );
}
