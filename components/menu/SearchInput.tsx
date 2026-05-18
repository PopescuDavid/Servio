"use client";

// Slide-down search bar revealed by the header's search toggle. Diacritic-
// insensitive client-side filter over the already-loaded menu. Sits just
// under the sticky chip rail so the active section stays visible while the
// diner types.

import { useEffect, useRef } from "react";
import { Search, X } from "lucide-react";
import { useLocale } from "./LocaleProvider";

type Props = {
  value: string;
  onChange: (v: string) => void;
  onClose: () => void;
};

export function SearchInput({ value, onChange, onClose }: Props) {
  const { t } = useLocale();
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    ref.current?.focus();
  }, []);

  return (
    <div
      className="sticky top-[112px] z-[850] px-4 sm:px-6 lg:px-10 py-3"
      style={{
        background: "rgba(255,255,255,0.92)",
        backdropFilter: "saturate(180%) blur(20px)",
        WebkitBackdropFilter: "saturate(180%) blur(20px)",
        borderBottom: "1px solid rgba(0,0,0,0.05)",
      }}
    >
      <div className="max-w-grid mx-auto">
        <div className="flex items-center gap-2 bg-parchment rounded-pill px-4 py-2.5 ring-1 ring-inset ring-black/[0.04] focus-within:ring-2 focus-within:ring-action transition-all">
          <Search
            size={16}
            strokeWidth={1.75}
            className="text-ink-muted shrink-0"
          />
          <input
            ref={ref}
            type="search"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                if (value) onChange("");
                else onClose();
              }
            }}
            placeholder={t("search_placeholder")}
            className="flex-1 bg-transparent outline-none text-body text-ink placeholder:text-ink-muted"
          />
          {value ? (
            <button
              onClick={() => onChange("")}
              aria-label={t("close")}
              className="shrink-0 w-6 h-6 rounded-full bg-ink/10 hover:bg-ink/20 flex items-center justify-center text-ink"
            >
              <X size={12} strokeWidth={2} />
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

// Diacritic-insensitive, case-insensitive substring match.
export function normalizeForSearch(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}
