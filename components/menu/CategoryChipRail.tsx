"use client";

// Sticky horizontal chip rail under the restaurant header. Tapping a chip
// smooth-scrolls to that category's section; the active chip auto-updates
// as the diner scrolls. Chips for categories with zero visible items
// (after search/filter) fade out and become non-interactive.
//
// Scroll-spy implementation:
//   We track a virtual "active line" — a horizontal probe sitting just
//   below the sticky chrome (~140px from the top of the viewport). The
//   active section is the LAST section whose top has crossed that line.
//   This is the same algorithm Apple's developer docs and Notion's TOC
//   use, and it stays smooth where IntersectionObserver-with-thresholds
//   gets choppy at section boundaries.
//
//   IntersectionObserver only fires on state CHANGES, so when one section
//   ends and another begins within a single scroll tick, the callback can
//   miss the new section entirely or pick the wrong one. The position-
//   based approach evaluates the full set of sections every tick and is
//   immune to that class of bug.

import { useEffect, useLayoutEffect, useRef, useState } from "react";

type Chip = {
  id: string;
  label: string;
  visibleCount: number;
};

type Props = {
  chips: Chip[];
  // The DOM id of each category section, in the same order as `chips`.
  sectionIds: string[];
};

// Sticky header (h-16 = 64px) + chip rail (h-12 = 48px) + a small visual
// pad so the active section title isn't flush against the rail.
const STICKY_CHROME_PX = 124;
// Active line — where the "current section" probe sits inside the viewport.
// Slightly below STICKY_CHROME_PX so a section becomes active just after
// its title scrolls into the readable area.
const ACTIVE_LINE_PX = STICKY_CHROME_PX + 16;
// How long we ignore scroll updates after a chip tap. Enough to cover a
// typical native smooth-scroll on iOS / desktop without freezing forever
// if the user re-engages mid-scroll.
const PROGRAMMATIC_LOCK_MS = 650;

export function CategoryChipRail({ chips, sectionIds }: Props) {
  const [activeId, setActiveId] = useState<string>(chips[0]?.id ?? "");
  const railRef = useRef<HTMLDivElement | null>(null);

  // While we're smooth-scrolling in response to a chip tap, ignore scroll-
  // driven updates so the active chip doesn't flicker through every section
  // the page passes on its way to the target.
  const lockedRef = useRef(false);
  const lockTimerRef = useRef<number | null>(null);
  // Most recent scroll-driven choice, used to short-circuit redundant
  // setState calls — keeps React from doing useless re-renders 60×/s.
  const lastReportedRef = useRef<string>(activeId);
  // rAF handle for coalescing scroll events into one read-per-frame.
  const rafRef = useRef<number | null>(null);

  // The position-based scroll-spy. Picks the last section whose top has
  // crossed the active line. Falls back to the first section before any
  // has crossed, and to the last section once we're scrolled past the
  // bottom of the page (so the final chip stays lit at the end).
  useEffect(() => {
    if (sectionIds.length === 0) return;

    const compute = () => {
      rafRef.current = null;
      if (lockedRef.current) return;

      // End-of-page guard: when the page can't scroll further but there's
      // still a section below the active line, lock the last chip in.
      const atBottom =
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 2;
      if (atBottom) {
        const last = sectionIds[sectionIds.length - 1];
        if (last !== lastReportedRef.current) {
          lastReportedRef.current = last;
          setActiveId(last);
        }
        return;
      }

      let candidate = sectionIds[0];
      for (const id of sectionIds) {
        const el = document.getElementById(id);
        if (!el) continue;
        const top = el.getBoundingClientRect().top;
        if (top - ACTIVE_LINE_PX <= 0) {
          candidate = id;
        } else {
          break;
        }
      }

      if (candidate !== lastReportedRef.current) {
        lastReportedRef.current = candidate;
        setActiveId(candidate);
      }
    };

    const onScrollOrResize = () => {
      if (rafRef.current !== null) return;
      rafRef.current = window.requestAnimationFrame(compute);
    };

    // Seed an initial reading so the rail isn't stuck on the first chip
    // when the page is restored mid-scroll (back-forward cache).
    compute();
    window.addEventListener("scroll", onScrollOrResize, { passive: true });
    window.addEventListener("resize", onScrollOrResize);
    return () => {
      window.removeEventListener("scroll", onScrollOrResize);
      window.removeEventListener("resize", onScrollOrResize);
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [sectionIds]);

  // Cleanup the lock timer on unmount.
  useEffect(() => {
    return () => {
      if (lockTimerRef.current !== null) {
        window.clearTimeout(lockTimerRef.current);
      }
    };
  }, []);

  // Auto-scroll the rail so the active chip stays in view. useLayoutEffect
  // so the horizontal scroll happens in the same frame as the active-state
  // class change — no perceptible lag between the two.
  useLayoutEffect(() => {
    const rail = railRef.current;
    if (!rail) return;
    const btn = rail.querySelector<HTMLButtonElement>(
      `[data-chip-id="${activeId}"]`
    );
    if (!btn) return;
    const railRect = rail.getBoundingClientRect();
    const btnRect = btn.getBoundingClientRect();
    // Add a comfort margin so the active chip never sits flush against the
    // edge — diners get a hint that more chips exist on either side.
    const COMFORT = 24;
    if (
      btnRect.left < railRect.left + COMFORT ||
      btnRect.right > railRect.right - COMFORT
    ) {
      btn.scrollIntoView({
        behavior: "smooth",
        inline: "center",
        block: "nearest",
      });
    }
  }, [activeId]);

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    // Optimistically mark the chip active and lock scroll-driven updates
    // so we don't flicker through intermediate sections.
    lastReportedRef.current = id;
    setActiveId(id);
    lockedRef.current = true;
    if (lockTimerRef.current !== null) {
      window.clearTimeout(lockTimerRef.current);
    }
    lockTimerRef.current = window.setTimeout(() => {
      lockedRef.current = false;
      lockTimerRef.current = null;
    }, PROGRAMMATIC_LOCK_MS);

    const top =
      el.getBoundingClientRect().top + window.scrollY - STICKY_CHROME_PX;
    window.scrollTo({ top, behavior: "smooth" });
  };

  return (
    <div
      ref={railRef}
      className="sticky top-16 z-[900] h-12 overflow-x-auto"
      style={{
        background: "rgba(255,255,255,0.82)",
        backdropFilter: "saturate(180%) blur(20px)",
        WebkitBackdropFilter: "saturate(180%) blur(20px)",
        borderBottom: "1px solid rgba(0,0,0,0.05)",
        scrollbarWidth: "none",
      }}
    >
      <div className="max-w-grid mx-auto flex items-center gap-1.5 px-4 sm:px-6 lg:px-10 h-full whitespace-nowrap">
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
                "relative px-3.5 py-1.5 text-caption rounded-pill font-medium transition-[background-color,color,box-shadow] duration-150 ease-out " +
                (muted
                  ? "text-ink-muted/40 cursor-not-allowed"
                  : isActive
                    ? "bg-ink text-canvas shadow-[0_4px_12px_-4px_rgba(0,0,0,0.25)]"
                    : "text-ink-80 hover:text-ink hover:bg-ink/[0.04]")
              }
            >
              {c.label}
              {c.visibleCount > 0 && c.visibleCount < 99 ? (
                <span
                  className={
                    "ml-1.5 text-[11px] font-normal " +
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
