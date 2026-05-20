"use client";

// Editorial footer for the diner menu. Subtle cream background to echo the
// hero — bookends the page so the menu feels deliberately designed, not just
// a list with a date at the bottom.

import { MapPin, Mail, Phone } from "lucide-react";

import { useLocale } from "./LocaleProvider";

type Props = {
  restaurantName: string;
  supportEmail?: string | null;
  supportPhone?: string | null;
  address?: string | null;
  city?: string | null;
};

export function RestaurantFooter({
  restaurantName,
  supportEmail,
  supportPhone,
  address,
  city,
}: Props) {
  const { t } = useLocale();
  const location = [address, city].filter(Boolean).join(", ");

  return (
    <footer className="relative mt-16 bg-cream border-t border-cream-deep/60">
      <div
        aria-hidden
        className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-ink/15 to-transparent"
      />
      <div className="max-w-text mx-auto px-6 py-12 text-center flex flex-col items-center gap-3">
        <div className="text-[11px] uppercase tracking-[0.32em] text-ink-muted/80">
          {t("served_with_care")}
        </div>
        <div
          className="font-serif text-ink"
          style={{
            fontSize: "clamp(24px, 4vw, 32px)",
            fontVariationSettings: "'opsz' 144",
            fontWeight: 500,
          }}
        >
          {restaurantName}
        </div>

        <div className="mt-2 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-caption text-ink-80">
          {location ? (
            <span className="inline-flex items-center gap-1.5">
              <MapPin size={13} strokeWidth={1.75} className="text-ink-muted" />
              {location}
            </span>
          ) : null}
          {supportEmail ? (
            <a
              className="inline-flex items-center gap-1.5 hover:text-ink"
              href={`mailto:${supportEmail}`}
            >
              <Mail size={13} strokeWidth={1.75} className="text-ink-muted" />
              {supportEmail}
            </a>
          ) : null}
          {supportPhone ? (
            <a
              className="inline-flex items-center gap-1.5 hover:text-ink"
              href={`tel:${supportPhone.replace(/\s+/g, "")}`}
            >
              <Phone size={13} strokeWidth={1.75} className="text-ink-muted" />
              {supportPhone}
            </a>
          ) : null}
        </div>

        <div className="mt-4 text-fine text-ink-muted/70">
          {/* suppressHydrationWarning: `new Date().getFullYear()` runs on
              both SSR and client; if the request straddles Dec 31 → Jan 1
              the years differ and React would error. The label is purely
              cosmetic so we accept the rare divergence. */}
          <span suppressHydrationWarning>
            © {new Date().getFullYear()} {restaurantName}
          </span>
        </div>
      </div>
    </footer>
  );
}
