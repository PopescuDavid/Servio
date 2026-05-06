"use client";

import { useState } from "react";
import { X } from "lucide-react";
import type { MenuItem } from "@/lib/mock-menu";
import { useCart, type CartLine } from "./CartProvider";

type Props = {
  item: MenuItem | null;
  onClose: () => void;
};

const SIZES: { id: CartLine["size"]; label: string; extra: number }[] = [
  { id: "regular", label: "Regular", extra: 0 },
  { id: "large", label: "Large", extra: 4 },
  { id: "family", label: "Family", extra: 14 },
];

const EXTRAS: { id: string; label: string; extra: number }[] = [
  { id: "extra-cheese", label: "Extra cheese", extra: 2 },
  { id: "extra-sauce", label: "Extra sauce", extra: 1 },
  { id: "gf-base", label: "GF base", extra: 3 },
  { id: "vegan", label: "Vegan", extra: 0 },
];

export function ItemDetail({ item, onClose }: Props) {
  const { add } = useCart();
  const [size, setSize] = useState<CartLine["size"]>("regular");
  const [extras, setExtras] = useState<string[]>([]);

  if (!item) return null;

  const sizeExtra = SIZES.find((s) => s.id === size)?.extra ?? 0;
  const extrasTotal = extras.reduce((acc, id) => acc + (EXTRAS.find((e) => e.id === id)?.extra ?? 0), 0);
  const total = item.price + sizeExtra + extrasTotal;

  const toggleExtra = (id: string) =>
    setExtras((xs) => (xs.includes(id) ? xs.filter((x) => x !== id) : [...xs, id]));

  const onAdd = () => {
    add({ itemId: item.id, name: item.name, size, extras, total });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[2000] bg-black/40 flex items-end justify-center"
      onClick={onClose}
    >
      <div
        className="bg-canvas rounded-t-lg w-full max-w-[600px] p-8 flex flex-col gap-5 max-h-[85vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <h3 className="text-ink">{item.name}</h3>
          <button
            aria-label="Close"
            onClick={onClose}
            className="bg-[#d2d2d7]/[0.64] rounded-full w-8 h-8 flex items-center justify-center text-ink shrink-0"
          >
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>
        <div
          className="w-full h-[200px] rounded-[14px] shadow-product"
          style={{ backgroundImage: `linear-gradient(135deg, ${item.imgColors[0]}, ${item.imgColors[1]})` }}
          aria-hidden
        />
        <p className="text-body text-ink">{item.description}</p>

        <div>
          <div className="text-caption font-semibold text-ink mb-2.5">Size</div>
          <div className="flex flex-wrap gap-2">
            {SIZES.map((opt) => {
              const selected = size === opt.id;
              return (
                <button
                  key={opt.id}
                  onClick={() => setSize(opt.id)}
                  className={
                    "rounded-pill px-4 py-2.5 text-caption flex flex-col items-center gap-0.5 " +
                    (selected ? "border-2 border-focus font-semibold text-ink" : "border border-hairline text-ink")
                  }
                >
                  <span>{opt.label}</span>
                  {opt.extra > 0 ? <span className="text-[11px] text-ink-muted">+${opt.extra}</span> : null}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="text-caption font-semibold text-ink mb-2.5">Extras</div>
          <div className="flex flex-wrap gap-2">
            {EXTRAS.map((opt) => {
              const selected = extras.includes(opt.id);
              return (
                <button
                  key={opt.id}
                  onClick={() => toggleExtra(opt.id)}
                  className={
                    "rounded-pill px-4 py-2.5 text-caption flex flex-col items-center gap-0.5 " +
                    (selected ? "border-2 border-focus font-semibold text-ink" : "border border-hairline text-ink")
                  }
                >
                  <span>{opt.label}</span>
                  {opt.extra > 0 ? <span className="text-[11px] text-ink-muted">+${opt.extra}</span> : null}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex justify-between items-center text-body text-ink">
          <span>Total</span>
          <strong className="font-semibold">${total.toFixed(2)}</strong>
        </div>
        <button
          onClick={onAdd}
          className="bg-action text-white rounded-pill py-3.5 px-7 text-[18px] font-light w-full mt-2"
        >
          Add to order · ${total.toFixed(2)}
        </button>
      </div>
    </div>
  );
}
