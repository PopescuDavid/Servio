"use client";

// Sticky horizontal chip rail under the restaurant header. Tapping a chip
// smooth-scrolls to that category's section; the active chip auto-updates
// to whichever section is currently dominant in the viewport via
// IntersectionObserver. Chips for categories that have zero visible items
// (after search/filter) fade out and become non-interactive.

import { useEffect, useRef, useState } from "react";

type Chip = {
  id: string;
  label: string;
  visibleCount: number;
};

type Props = {
  chips: Chip[];
  // The DOM id of each category section, in the same order as `chips`.
  // Used by IntersectionObserver to pick the active chip.
  sectionIds: string[];
};

export function CategoryChipRail({ chips, sectionIds }: Props) {
  const [activeId, setActiveId] = useState<string>(chips[0]?.id ?? "");
  const railRef = useRef<HTMLDivElement | null>(null);

  // Watch sections; whichever is dominant becomes active.
  useEffect(() => {
    if (sectionIds.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        // Among intersecting entries, prefer the one with the highest
        // intersectionRatio AND closest to the top of the trigger band.
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort(
            (a, b) =>
              (b.intersectionRatio - a.intersectionRatio) ||
              a.boundingClientRect.top - b.boundingClientRect.top
          );
        if (visible[0]) {
          const id = visible[0].target.id;
          setActiveId(id);
        }
      },
      {
        // Trigger band: from 120px below the top (under sticky chrome) to
        // 60% down the viewport. Section is "active" while overlapping this.
        rootMargin: "-120px 0px -40% 0px",
        threshold: [0, 0.25, 0.5, 0.75, 1],
      }
    );

    for (const id of sectionIds) {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, [sectionIds]);

  // Auto-scroll the rail so the active chip is in view.
  useEffect(() => {
    const rail = railRef.current;
    if (!rail) return;
    const btn = rail.querySelector<HTMLButtonElement>(
      `[data-chip-id="${activeId}"]`
    );
    if (!btn) return;
    const railRect = rail.getBoundingClientRect();
    const btnRect = btn.getBoundingClientRect();
    if (btnRect.left < railRect.left || btnRect.right > railRect.right) {
      btn.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    }
  }, [activeId]);

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div
      ref={railRef}
      className="sticky top-14 z-[900] h-11 bg-canvas/90 backdrop-blur-sm border-b border-hairline overflow-x-auto"
      style={{ WebkitBackdropFilter: "blur(8px)" }}
    >
      <div className="flex items-center gap-1 px-4 sm:px-6 h-full whitespace-nowrap">
        {chips.map((c) => {
          const isActive = c.id === activeId;
          const muted = c.visibleCount === 0;
          return (
            <button
              key={c.id}
              data-chip-id={c.id}
              disabled={muted}
              onClick={() => scrollToSection(c.id)}
              className={
                "px-3 py-1.5 text-caption rounded-pill transition-colors " +
                (muted
                  ? "text-ink-muted/40 cursor-not-allowed"
                  : isActive
                    ? "bg-ink text-canvas"
                    : "text-ink hover:bg-parchment")
              }
            >
              {c.label}
              {c.visibleCount > 0 && c.visibleCount < 99 ? (
                <span
                  className={
                    "ml-1.5 text-[10px] " +
                    (isActive ? "text-canvas/70" : "text-ink-muted")
                  }
                >
                  {c.visibleCount}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
