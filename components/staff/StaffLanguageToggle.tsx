"use client";

// Segmented RO | EN toggle for the chelner's floor view.
//
// Cookie-based same as the diner toggle: writes `staff_locale` on path
// `/dashboard/` so the choice survives navigation between /dashboard
// pages and a Home-Screen-installed PWA. `router.refresh()` re-renders
// the floor page server-side with the new locale, which is the single
// source of truth — we don't keep React state for it.

import { useTransition } from "react";
import { useRouter } from "next/navigation";

import { updateStaffPushLocale } from "@/lib/staff/actions";

const COOKIE_NAME = "staff_locale";
const COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

function setCookie(value: "ro" | "en") {
  if (typeof document === "undefined") return;
  document.cookie = `${COOKIE_NAME}=${value}; Path=/dashboard/; Max-Age=${COOKIE_MAX_AGE}; SameSite=Lax`;
}

// Fire-and-forget. We keep the in-UI flip instantaneous and let the
// push-locale sync trail behind — worst case the next push lands in
// the previous language, never blank.
function syncPushLocale(target: "ro" | "en") {
  try {
    const fd = new FormData();
    fd.append("locale", target === "en" ? "en-US" : "ro-RO");
    void updateStaffPushLocale(fd);
  } catch {
    // Push is best-effort; in-app strings still flip.
  }
}

export function StaffLanguageToggle({
  locale,
  ariaLabel,
  // `dark` (default): white-on-transparent for the floor view header.
  // `light`: ink-on-canvas for the kitchen / bar pages whose surfaces
  // sit on the parchment background.
  tone = "dark",
}: {
  locale: string;
  ariaLabel: string;
  tone?: "dark" | "light";
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();

  const isEn = locale.toLowerCase().startsWith("en");
  const current: "ro" | "en" = isEn ? "en" : "ro";

  const pick = (target: "ro" | "en") => {
    if (target === current) return;
    setCookie(target);
    syncPushLocale(target);
    startTransition(() => router.refresh());
  };

  const wrapperCls =
    tone === "dark"
      ? "bg-white/10"
      : "bg-ink/[0.06] border border-hairline";

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={`inline-flex items-center rounded-full p-0.5 text-[12px] font-semibold tracking-[0.08em] ${wrapperCls}`}
    >
      <Chip
        active={current === "ro"}
        onClick={() => pick("ro")}
        label="RO"
        tone={tone}
      />
      <Chip
        active={current === "en"}
        onClick={() => pick("en")}
        label="EN"
        tone={tone}
      />
    </div>
  );
}

function Chip({
  active,
  onClick,
  label,
  tone,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  tone: "dark" | "light";
}) {
  const activeCls =
    tone === "dark"
      ? "bg-white text-ink shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
      : "bg-white text-ink shadow-[0_1px_2px_rgba(0,0,0,0.06)]";
  const idleCls =
    tone === "dark"
      ? "text-white/65 hover:text-white"
      : "text-ink-muted hover:text-ink";

  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={
        "h-8 px-3 rounded-full transition-colors " +
        (active ? activeCls : idleCls)
      }
    >
      {label}
    </button>
  );
}
