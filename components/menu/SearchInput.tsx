"use client";

// Slide-down search bar revealed by the header's search toggle. Diacritic-
// insensitive client-side filter over the already-loaded menu.

import { useEffect, useRef } from "react";
import { Search } from "lucide-react";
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
    <div className="sticky top-[100px] z-[850] bg-canvas border-b border-hairline px-4 sm:px-6 py-2">
      <div className="flex items-center gap-2 bg-parchment rounded-pill px-4 py-2.5">
        <Search size={16} strokeWidth={1.75} className="text-ink-muted shrink-0" />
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
