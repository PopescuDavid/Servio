"use client";

// Segmented RO | EN toggle for the diner menu. Lives in the sticky
// header so it's always reachable as the diner scrolls.
//
// State model: the locale is sourced from a `diner_locale` cookie
// (path `/r/`, SameSite=Lax, 30 days). Tapping a chip writes the
// cookie and calls `router.refresh()`, which re-renders the page
// server-side with the new locale. We don't keep React state for the
// current locale — the cookie is the source of truth and the server
// is the renderer, so single-source.
//
// Why not navigate to a `?lang=en` URL: cookies survive
// cross-restaurant browsing inside `/r/` (a tourist who flipped to EN
// at one restaurant stays in EN at the next), and they don't pollute
// the share-link with a transient preference.

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "./LocaleProvider";

const COOKIE_NAME = "diner_locale";
// 30 days. Plenty for a tourist trip; resets when their phone clears.
const COOKIE_MAX_AGE = 60 * 60 * 24 * 30;

function setLocaleCookie(value: "ro" | "en") {
  if (typeof document === "undefined") return;
  document.cookie = `${COOKIE_NAME}=${value}; Path=/r/; Max-Age=${COOKIE_MAX_AGE}; SameSite=Lax`;
}

export function LanguageToggle() {
  const { locale } = useLocale();
  const router = useRouter();
  const [, startTransition] = useTransition();

  const isEn = locale.toLowerCase().startsWith("en");
  const current: "ro" | "en" = isEn ? "en" : "ro";

  const pick = (target: "ro" | "en") => {
    if (target === current) return;
    setLocaleCookie(target);
    startTransition(() => {
      router.refresh();
    });
  };

  return (
    <div
      role="group"
      aria-label="Language"
      className="inline-flex items-center rounded-full bg-ink/[0.06] p-0.5 text-[12px] font-semibold tracking-[0.08em]"
    >
      <Chip active={current === "ro"} onClick={() => pick("ro")} label="RO" />
      <Chip active={current === "en"} onClick={() => pick("en")} label="EN" />
    </div>
  );
}

function Chip({
  active,
  onClick,
  label,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={
        "h-8 px-3 rounded-full transition-colors " +
        (active
          ? "bg-white text-ink shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
          : "text-ink-muted hover:text-ink")
      }
    >
      {label}
    </button>
  );
}
