"use client";

// Cart state for the diner. Identical-selection lines merge; different
// selections of the same item stay as separate lines. State persists to
// sessionStorage keyed by restaurant + table so a refresh keeps the cart
// but a different table starts clean.

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

export type CartSelection = {
  optionId: string;
  optionName: string;
  choiceId: string;
  choiceLabel: string;
  priceDeltaBani: number;
};

export type CartLine = {
  itemId: string;
  name: string;
  // unit price (item + selections delta), VAT-inclusive. Display-only.
  // The server re-computes everything at order placement.
  unitPriceBani: number;
  selections: CartSelection[];
  quantity: number;
};

export function lineTotalBani(line: CartLine): number {
  return line.unitPriceBani * line.quantity;
}

function lineKey(itemId: string, selections: CartSelection[]): string {
  const ids = selections.map((s) => s.choiceId).sort();
  return `${itemId}::${ids.join(",")}`;
}

type CartCtx = {
  items: CartLine[];
  // Find quantity for a specific line key (used by ItemRow to show stepper).
  quantityFor: (itemId: string, selections: CartSelection[]) => number;
  // Add 1 of an item with optional selections. Merges with matching line.
  addOne: (line: Omit<CartLine, "quantity">) => void;
  // Replace at index — used when the diner edits a line via the configurator.
  // Newly-edited line may merge with another existing line on same key.
  replaceAt: (index: number, line: CartLine) => void;
  setQuantity: (index: number, n: number) => void;
  removeAt: (index: number) => void;
  clear: () => void;
};

const Ctx = createContext<CartCtx | null>(null);

type Props = {
  restaurantId: string;
  tableCode: string;
  children: React.ReactNode;
};

const STORAGE_PREFIX = "srm.cart.v1";

export function CartProvider({ restaurantId, tableCode, children }: Props) {
  const storageKey = `${STORAGE_PREFIX}.${restaurantId}.${tableCode}`;
  const [items, setItems] = useState<CartLine[]>([]);
  const hydrated = useRef(false);

  // Hydrate from sessionStorage on mount.
  useEffect(() => {
    if (hydrated.current) return;
    hydrated.current = true;
    try {
      const raw = sessionStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as CartLine[];
        if (Array.isArray(parsed)) setItems(parsed);
      }
    } catch {
      // Bad JSON or quota — ignore, start empty.
    }
  }, [storageKey]);

  // Persist on every change (after hydration).
  useEffect(() => {
    if (!hydrated.current) return;
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(items));
    } catch {
      // Quota / private-mode — fail silently; cart still works in memory.
    }
  }, [items, storageKey]);

  const quantityFor = useCallback(
    (itemId: string, selections: CartSelection[]) => {
      const key = lineKey(itemId, selections);
      const match = items.find(
        (x) => lineKey(x.itemId, x.selections) === key
      );
      return match?.quantity ?? 0;
    },
    [items]
  );

  const addOne = useCallback((line: Omit<CartLine, "quantity">) => {
    setItems((xs) => {
      const key = lineKey(line.itemId, line.selections);
      const idx = xs.findIndex(
        (x) => lineKey(x.itemId, x.selections) === key
      );
      if (idx === -1) {
        return [...xs, { ...line, quantity: 1 }];
      }
      return xs.map((x, i) =>
        i === idx ? { ...x, quantity: x.quantity + 1 } : x
      );
    });
  }, []);

  const replaceAt = useCallback((index: number, line: CartLine) => {
    setItems((xs) => {
      // Remove the target line, then add the new one with merging logic.
      const withoutTarget = xs.filter((_, i) => i !== index);
      const key = lineKey(line.itemId, line.selections);
      const mergeIdx = withoutTarget.findIndex(
        (x) => lineKey(x.itemId, x.selections) === key
      );
      if (mergeIdx === -1) {
        // Preserve original position by splicing back in.
        const out = [...withoutTarget];
        out.splice(Math.min(index, out.length), 0, line);
        return out;
      }
      return withoutTarget.map((x, i) =>
        i === mergeIdx ? { ...x, quantity: x.quantity + line.quantity } : x
      );
    });
  }, []);

  const setQuantity = useCallback((index: number, n: number) => {
    setItems((xs) => {
      if (n <= 0) return xs.filter((_, i) => i !== index);
      return xs.map((x, i) => (i === index ? { ...x, quantity: n } : x));
    });
  }, []);

  const removeAt = useCallback((index: number) => {
    setItems((xs) => xs.filter((_, i) => i !== index));
  }, []);

  const clear = useCallback(() => setItems([]), []);

  const value = useMemo<CartCtx>(
    () => ({ items, quantityFor, addOne, replaceAt, setQuantity, removeAt, clear }),
    [items, quantityFor, addOne, replaceAt, setQuantity, removeAt, clear]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCart() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useCart must be used inside <CartProvider>");
  return ctx;
}
