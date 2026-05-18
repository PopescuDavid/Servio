"use client";

// Delete control + confirm dialog for a category.
//
// The server action `deleteCategory` returns `HAS_ITEMS` with an item
// count if the category has any line. We surface that as the message
// inside the same dialog (red banner) so the owner sees exactly what's
// blocking the delete without leaving the page.
//
// Portals to document.body so the dashboard's sticky top bar doesn't
// clip the overlay.

import { useEffect, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, Trash2, X } from "lucide-react";

import { deleteCategory } from "@/lib/dashboard/category-actions";

type Props = {
  id: string;
  name: string;
  // Disables the trigger button — used when we already know the category
  // has items (page-level data), so the user doesn't even open a doomed
  // dialog. They can still try; the server re-checks anyway.
  initialItemCount: number;
};

export function DeleteCategoryButton({ id, name, initialItemCount }: Props) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [blockMessage, setBlockMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !pending) closeAll();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, pending]);

  const closeAll = () => {
    setOpen(false);
    setBlockMessage(null);
    setError(null);
  };

  const confirm = () => {
    setError(null);
    setBlockMessage(null);
    const fd = new FormData();
    fd.append("id", id);
    startTransition(async () => {
      try {
        const result = await deleteCategory(fd);
        if (result.ok) {
          closeAll();
          return;
        }
        if (result.code === "HAS_ITEMS") {
          setBlockMessage(result.error);
        } else {
          setError(result.error);
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : "Eroare. Încearcă din nou.");
      }
    });
  };

  const looksBlocked = initialItemCount > 0;

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          // Seed the warning state when we already know it'll be blocked,
          // so the user sees the reason before tapping "Confirm".
          if (looksBlocked) {
            setBlockMessage(
              `Categoria conține ${initialItemCount} ${initialItemCount === 1 ? "produs" : "produse"}. Mută-le sau șterge-le întâi.`
            );
          }
        }}
        aria-label={`Șterge ${name}`}
        title="Șterge"
        className="inline-flex items-center justify-center w-9 h-9 rounded-sm text-ink-muted hover:text-[#b8331d] hover:bg-[#b8331d]/8 transition-colors"
      >
        <Trash2 size={16} strokeWidth={1.75} />
      </button>

      {open ? <ConfirmDialog
        name={name}
        blockMessage={blockMessage}
        error={error}
        pending={pending}
        onClose={() => {
          if (!pending) closeAll();
        }}
        onConfirm={confirm}
      /> : null}
    </>
  );
}

function ConfirmDialog({
  name,
  blockMessage,
  error,
  pending,
  onClose,
  onConfirm,
}: {
  name: string;
  blockMessage: string | null;
  error: string | null;
  pending: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;

  const blocked = blockMessage !== null;

  return createPortal(
    <div className="fixed inset-0 z-[2000] flex items-end sm:items-center justify-center sm:p-6">
      <button
        type="button"
        onClick={onClose}
        aria-label="Închide"
        className="absolute inset-0 bg-black/65 backdrop-blur-md"
      />
      <div
        className="relative bg-canvas w-full max-w-md sm:rounded-lg rounded-t-lg p-5 sm:p-6 shadow-product flex flex-col"
        style={{ paddingBottom: "calc(1.25rem + env(safe-area-inset-bottom))" }}
      >
        <header className="shrink-0 flex items-start justify-between mb-3 gap-3">
          <div className="min-w-0">
            <h3 className="text-tagline font-display font-semibold">
              Șterge categoria
            </h3>
            <p className="text-caption text-ink-muted mt-1 break-words">
              <span className="text-ink font-medium">{name}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Închide"
            className="shrink-0 w-9 h-9 rounded-full flex items-center justify-center text-ink-muted hover:bg-parchment"
          >
            <X size={18} strokeWidth={1.75} />
          </button>
        </header>

        {blocked ? (
          <div className="flex items-start gap-3 p-3 rounded-md bg-[#fef0ee] border border-[#f5c4bf] text-[#b8331d]">
            <AlertTriangle size={18} strokeWidth={1.75} className="shrink-0 mt-0.5" />
            <p className="text-caption">{blockMessage}</p>
          </div>
        ) : (
          <p className="text-body text-ink-80">
            Această acțiune este definitivă. Ești sigur?
          </p>
        )}

        {error ? (
          <p className="text-caption text-[#b8331d] mt-3">{error}</p>
        ) : null}

        <div className="shrink-0 pt-5 mt-1 flex gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={pending}
            className="flex-1 h-11 rounded-pill border border-hairline text-ink-80 text-body hover:bg-parchment disabled:opacity-60"
          >
            {blocked ? "Închide" : "Renunță"}
          </button>
          {!blocked ? (
            <button
              type="button"
              onClick={onConfirm}
              disabled={pending}
              className="flex-1 h-11 rounded-pill bg-[#b8331d] text-white text-body font-semibold hover:bg-[#a02d18] disabled:opacity-60"
            >
              {pending ? "Se șterge…" : "Șterge"}
            </button>
          ) : null}
        </div>
      </div>
    </div>,
    document.body
  );
}
