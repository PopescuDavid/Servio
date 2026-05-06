"use client";

import { createContext, useContext, useMemo, useState } from "react";

export type CartLine = {
  itemId: string;
  name: string;
  size: "regular" | "large" | "family";
  extras: string[];
  total: number;
};

type CartCtx = {
  items: CartLine[];
  add: (line: CartLine) => void;
  clear: () => void;
};

const Ctx = createContext<CartCtx | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartLine[]>([]);

  const value = useMemo<CartCtx>(
    () => ({
      items,
      add: (line) => setItems((xs) => [...xs, line]),
      clear: () => setItems([]),
    }),
    [items],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCart() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useCart must be used inside <CartProvider>");
  return ctx;
}
