"use client";

// Editable category header rendered above the items list on /dashboard/menu.
//
// Wraps the existing items section (kept on the server-rendered page so
// we don't have to plumb every item field through this client component)
// and adds:
//   * inline name + tagline display
//   * ↑/↓ reorder buttons (delegated to the parent via `onMove` so the
//     parent can apply optimistic ordering — see CategoryList)
//   * "Editează" pencil → opens CategoryFormSheet in rename mode
//   * 🗑 delete → DeleteCategoryButton handles confirm + items-guard
//
// Children = the items list (already rendered by the server component).

import { useState } from "react";
import { ArrowDown, ArrowUp, Pencil } from "lucide-react";

import { CategoryFormSheet } from "./CategoryFormSheet";
import { DeleteCategoryButton } from "./DeleteCategoryButton";

type Props = {
  category: {
    id: string;
    name: string;
    tagline: string;
    // Owner-entered English translations. Forwarded into the rename
    // sheet so the EN fields pre-fill instead of looking empty on every
    // edit. NULL = not translated.
    nameEn: string | null;
    taglineEn: string | null;
    itemCount: number;
  };
  canMoveUp: boolean;
  canMoveDown: boolean;
  // Owns the reorder transaction so it can update the list order
  // optimistically. Buttons stay clickable during the async work; the
  // visual swap has already happened in the parent.
  onMove: (direction: "up" | "down") => void;
  children?: React.ReactNode;
};

export function CategorySection({
  category,
  canMoveUp,
  canMoveDown,
  onMove,
  children,
}: Props) {
  const [editing, setEditing] = useState(false);

  return (
    <section>
      <header className="flex items-start gap-3 mb-3 min-w-0">
        <div className="flex-1 min-w-0">
          <h3 className="text-tagline font-display font-semibold leading-tight break-words">
            {category.name}
            <span className="text-caption text-ink-muted ml-2 font-normal whitespace-nowrap">
              {category.itemCount}{" "}
              {category.itemCount === 1 ? "produs" : "produse"}
            </span>
          </h3>
          {category.tagline ? (
            <p className="text-caption text-ink-muted italic mt-0.5 break-words">
              {category.tagline}
            </p>
          ) : null}
        </div>

        <div className="shrink-0 flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => onMove("up")}
            disabled={!canMoveUp}
            aria-label="Mută mai sus"
            title="Mută mai sus"
            className="inline-flex items-center justify-center w-9 h-9 rounded-sm text-ink-muted hover:text-ink hover:bg-parchment disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
          >
            <ArrowUp size={16} strokeWidth={1.75} />
          </button>
          <button
            type="button"
            onClick={() => onMove("down")}
            disabled={!canMoveDown}
            aria-label="Mută mai jos"
            title="Mută mai jos"
            className="inline-flex items-center justify-center w-9 h-9 rounded-sm text-ink-muted hover:text-ink hover:bg-parchment disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
          >
            <ArrowDown size={16} strokeWidth={1.75} />
          </button>
          <button
            type="button"
            onClick={() => setEditing(true)}
            aria-label={`Editează ${category.name}`}
            title="Editează"
            className="inline-flex items-center justify-center w-9 h-9 rounded-sm text-ink-muted hover:text-ink hover:bg-parchment transition-colors"
          >
            <Pencil size={16} strokeWidth={1.75} />
          </button>
          <DeleteCategoryButton
            id={category.id}
            name={category.name}
            initialItemCount={category.itemCount}
          />
        </div>
      </header>

      {children}

      {editing ? (
        <CategoryFormSheet
          mode="rename"
          category={{
            id: category.id,
            name: category.name,
            tagline: category.tagline,
            nameEn: category.nameEn,
            taglineEn: category.taglineEn,
          }}
          onClose={() => setEditing(false)}
        />
      ) : null}
    </section>
  );
}

// Top-of-page "Adaugă categorie" trigger — opens the same sheet in
// create mode. Lives as a separate export so the page can render it
// both above and below the list without prop-drilling state.
export function AddCategoryButton({
  variant = "primary",
}: {
  variant?: "primary" | "ghost";
}) {
  const [open, setOpen] = useState(false);

  const className =
    variant === "primary"
      ? "inline-flex items-center gap-1.5 bg-ink text-white text-caption font-medium px-4 h-10 rounded-pill hover:bg-ink/90"
      : "inline-flex items-center gap-1.5 text-caption font-medium text-ink-80 hover:text-ink px-4 h-10 rounded-pill border border-dashed border-hairline hover:border-ink/40 hover:bg-parchment";

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={className}
      >
        <span className="text-base leading-none">+</span>
        Adaugă categorie
      </button>
      {open ? (
        <CategoryFormSheet mode="create" onClose={() => setOpen(false)} />
      ) : null}
    </>
  );
}
