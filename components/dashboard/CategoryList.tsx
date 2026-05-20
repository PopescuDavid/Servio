"use client";

// Client-controlled ordering for the owner's category list on
// /dashboard/menu.
//
// We deliberately avoid `useOptimistic` here. Two reasons:
//
//   1. `useOptimistic` discards the optimistic value the instant the
//      action's transition ends, then reads back from the latest props.
//      If revalidation lands a tick later, the order briefly snaps back
//      to its pre-action value before re-rendering with the new server
//      truth — visible as a flash.
//
//   2. The reorder server action no longer calls `revalidatePath` (it
//      would trigger a whole-page RSC re-fetch on a pure layout change).
//      So `useOptimistic`'s "props are the source of truth" model would
//      revert our swap right after the action returned.
//
// Instead: we hold the order as an array of IDs in local state, render
// children by id-lookup against the latest `sections` prop (so add /
// rename / delete still flow through naturally), and only resync the
// order to the server when membership actually changes — never on a
// pure reorder. This means:
//
//   * Click ↑/↓ → setState swaps two ids → React reorders DOM by key
//     → no remount, no fetch, no flash.
//   * The server action fires in the background to persist; on failure
//     the next page load just shows server-truth.
//   * When the user adds/renames/deletes a category (those actions DO
//     revalidate), props change → membership key changes → we resync
//     to the new server order, picking up new entries at the bottom.

import { useEffect, useMemo, useState } from "react";

import { reorderCategory } from "@/lib/dashboard/category-actions";
import { CategorySection } from "./CategorySection";

type Section = {
  id: string;
  name: string;
  tagline: string;
  nameEn: string | null;
  taglineEn: string | null;
  itemCount: number;
  content: React.ReactNode;
};

export function CategoryList({ sections }: { sections: Section[] }) {
  // Order is held as a plain id array. Stays decoupled from `sections` so
  // unrelated revalidations (toggling item availability, etc.) re-render
  // the rows without resetting the order.
  const [order, setOrder] = useState<string[]>(() => sections.map((s) => s.id));

  // Stable key that changes only when the *set* of categories changes —
  // add, delete, or rename via the server-revalidating actions. Pure
  // reorders never trigger this (we don't revalidate on reorder).
  const membershipKey = useMemo(
    () => sections.map((s) => s.id).sort().join("|"),
    [sections]
  );

  useEffect(() => {
    // Resync to the server's order whenever membership shifts. New
    // categories slot in wherever the server placed them (typically the
    // end via `max(position)+1`); removed categories disappear.
    setOrder(sections.map((s) => s.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [membershipKey]);

  const sectionsById = useMemo(() => {
    const map = new Map<string, Section>();
    for (const s of sections) map.set(s.id, s);
    return map;
  }, [sections]);

  // Render against the latest sectionsById so unrelated edits (rename,
  // availability toggle inside an item row) still flow into the visible
  // section without an order reset.
  const ordered = order
    .map((id) => sectionsById.get(id))
    .filter((s): s is Section => s !== undefined);

  const move = (id: string, direction: "up" | "down") => {
    setOrder((prev) => {
      const i = prev.indexOf(id);
      if (i < 0) return prev;
      const j = direction === "up" ? i - 1 : i + 1;
      if (j < 0 || j >= prev.length) return prev;
      const next = prev.slice();
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });

    // Fire-and-forget. No `await`, no transition, no pending UI — the
    // swap is already on-screen. If the server rejects (rare; writer-
    // gated, no diner input) we let the next page-level revalidation
    // snap the order back to server-truth via the membershipKey effect.
    const fd = new FormData();
    fd.append("id", id);
    fd.append("direction", direction);
    void reorderCategory(fd).catch((e) => {
      // eslint-disable-next-line no-console
      console.warn("[CategoryList] reorder persist failed", e);
    });
  };

  return (
    <div className="flex flex-col gap-8">
      {ordered.map((s, idx) => (
        <CategorySection
          key={s.id}
          category={{
            id: s.id,
            name: s.name,
            tagline: s.tagline,
            nameEn: s.nameEn,
            taglineEn: s.taglineEn,
            itemCount: s.itemCount,
          }}
          canMoveUp={idx > 0}
          canMoveDown={idx < ordered.length - 1}
          onMove={(direction) => move(s.id, direction)}
        >
          {s.content}
        </CategorySection>
      ))}
    </div>
  );
}
