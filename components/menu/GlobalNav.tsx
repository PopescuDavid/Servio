"use client";

import { ShoppingBag } from "lucide-react";
import { useCart } from "./CartProvider";

type Props = {
  brandMark: string;
  links: string[];
};

export function GlobalNav({ brandMark, links }: Props) {
  const { items } = useCart();
  const count = items.length;

  return (
    <nav className="fixed top-0 inset-x-0 z-[1000] h-nav bg-black flex items-center px-[22px]">
      <a href="#top" className="text-white text-[17px] font-semibold tracking-[-0.02em] mr-auto flex items-center gap-1.5 font-display">
        {brandMark}
      </a>
      <div className="hidden md:flex absolute left-1/2 -translate-x-1/2">
        {links.map((l) => (
          <a
            key={l}
            href={`#${l.toLowerCase()}`}
            className="text-[12px] font-normal tracking-[-0.01em] text-white/85 px-2.5 whitespace-nowrap"
          >
            {l}
          </a>
        ))}
      </div>
      <div className="flex gap-2 ml-auto">
        <button className="bg-[#1d1d1f] text-white text-caption rounded-sm px-2.5 py-[5px]">
          Sign in
        </button>
        <button
          aria-label="View bag"
          className="bg-[#1d1d1f] text-white rounded-sm px-2.5 py-[5px] flex items-center gap-1"
        >
          <ShoppingBag size={14} strokeWidth={1.5} />
          {count > 0 ? <span className="text-caption">{count}</span> : null}
        </button>
      </div>
    </nav>
  );
}
