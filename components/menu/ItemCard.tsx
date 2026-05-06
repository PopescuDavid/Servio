"use client";

import type { MenuItem } from "@/lib/mock-menu";

type Props = {
  item: MenuItem;
  onSelect: (item: MenuItem) => void;
};

export function ItemCard({ item, onSelect }: Props) {
  return (
    <button
      onClick={() => onSelect(item)}
      className="bg-canvas border border-hairline rounded-lg p-6 flex flex-col gap-3 w-full text-left transition-transform hover:-translate-y-0.5"
    >
      <div
        className="w-full aspect-square rounded-sm flex items-center justify-center overflow-hidden"
        style={{ backgroundImage: `linear-gradient(135deg, ${item.imgColors[0]}, ${item.imgColors[1]})` }}
        aria-hidden
      >
        <div
          className="rounded-sm shadow-product"
          style={{
            width: "65%",
            height: "65%",
            backgroundImage: `linear-gradient(135deg, ${item.imgColors[1]}, ${item.imgColors[0]})`,
          }}
        />
      </div>
      {item.tag ? (
        <span className="self-start bg-parchment text-ink-muted uppercase tracking-[0.04em] text-[11px] font-semibold rounded-pill px-2 py-[3px]">
          {item.tag}
        </span>
      ) : null}
      <div>
        <div className="text-body font-semibold text-ink leading-tight">{item.name}</div>
        <div className="text-caption text-ink-muted mt-1">{item.description}</div>
      </div>
      <div className="text-body text-ink">${item.price}</div>
      <span className="text-action text-body">Order →</span>
    </button>
  );
}
