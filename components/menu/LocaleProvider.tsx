"use client";

// Exposes locale, currency, the `t()` translator, and a price formatter to
// any diner client component. Avoids prop-drilling through every component.

import { createContext, useContext, useMemo } from "react";
import { translator, type Translator } from "@/lib/menu/i18n";
import { formatBani } from "@/lib/menu/format";

type LocaleCtx = {
  locale: string;
  currency: string;
  t: Translator;
  formatPrice: (bani: number) => string;
};

const Ctx = createContext<LocaleCtx | null>(null);

export function LocaleProvider({
  locale,
  currency,
  children,
}: {
  locale: string;
  currency: string;
  children: React.ReactNode;
}) {
  const value = useMemo<LocaleCtx>(() => {
    const t = translator(locale);
    return {
      locale,
      currency,
      t,
      formatPrice: (bani: number) => formatBani(bani, currency, locale),
    };
  }, [locale, currency]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useLocale() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useLocale must be inside <LocaleProvider>");
  return ctx;
}
