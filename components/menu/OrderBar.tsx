"use client";

import { useState } from "react";
import { ChevronUp, ChevronDown } from "lucide-react";
import { useCart } from "./CartProvider";

export function OrderBar() {
  const { items } = useCart();
  const [expanded, setExpanded] = useState(false);

  if (items.length === 0) return null;

  const total = items.reduce((acc, x) => acc + x.total, 0);

  return (
    <>
      {expanded ? (
        <div className="fixed bottom-bar inset-x-0 z-[1400] bg-canvas border-t border-hairline px-8 py-5 max-h-[240px] overflow-y-auto">
          {items.map((line, i) => (
            <div
              key={i}
              className="flex justify-between py-2.5 border-b border-parchment last:border-b-0 text-body text-ink"
            >
              <span>
                {line.name}
                <span className="text-ink-muted text-caption ml-2">
                  {line.size}
                  {line.extras.length ? ` · ${line.extras.length} extras` : ""}
                </span>
              </span>
              <span>${line.total.toFixed(2)}</span>
            </div>
          ))}
        </div>
      ) : null}
      <div
        className="fixed bottom-0 inset-x-0 z-[1500] h-bar flex items-center justify-between px-8 gap-4 border-t border-black/[0.08]"
        style={{
          background: "rgba(245,245,247,0.92)",
          backdropFilter: "saturate(180%) blur(20px)",
          WebkitBackdropFilter: "saturate(180%) blur(20px)",
        }}
      >
        <button
          onClick={() => setExpanded((x) => !x)}
          className="text-body text-ink flex items-center gap-2"
        >
          <span>
            {items.length} item{items.length !== 1 ? "s" : ""} ·{" "}
            <strong className="font-semibold">${total.toFixed(2)}</strong>
          </span>
          {expanded ? (
            <ChevronDown size={14} strokeWidth={1.5} className="text-ink-muted" />
          ) : (
            <ChevronUp size={14} strokeWidth={1.5} className="text-ink-muted" />
          )}
        </button>
        <button className="bg-action text-white rounded-pill px-[22px] py-[11px] text-body">
          Place order
        </button>
      </div>
    </>
  );
}
