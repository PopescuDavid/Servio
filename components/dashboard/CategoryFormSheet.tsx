"use client";

// Create + rename dialog for categories.
//
// Bottom sheet on mobile, centered modal on desktop — matches the
// RequestCheckButton sheet so owners get the same modal pattern across
// the dashboard.
//
// Modes:
//   * create — empty fields, calls createCategory, on success closes
//     and the page revalidates (the new section appears at the bottom).
//   * rename — pre-filled with current name/tagline, calls renameCategory.
//
// Portals to document.body so the sticky dashboard top bar's backdrop-
// filter doesn't clip the overlay.

import { useEffect, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

import {
  createCategory,
  renameCategory,
  type CreateCategoryResult,
  type RenameCategoryResult,
} from "@/lib/dashboard/category-actions";

type Mode = "create" | "rename";

type Props = {
  mode: Mode;
  // For rename: the row being edited. Ignored when mode === "create".
  // `nameEn` / `taglineEn` are nullable — empty string means "not
  // translated"; the diner-side falls back to RO when this is null.
  category?: {
    id: string;
    name: string;
    tagline: string;
    nameEn?: string | null;
    taglineEn?: string | null;
  };
  onClose: () => void;
  // Called after a successful create/rename so the page can clear its
  // open-state and let revalidation run.
  onSaved?: () => void;
};

export function CategoryFormSheet({ mode, category, onClose, onSaved }: Props) {
  const [name, setName] = useState(category?.name ?? "");
  const [tagline, setTagline] = useState(category?.tagline ?? "");
  const [nameEn, setNameEn] = useState(category?.nameEn ?? "");
  const [taglineEn, setTaglineEn] = useState(category?.taglineEn ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  // ESC closes the sheet — desktop ergonomics; mobile users tap the X
  // or the backdrop.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !pending) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, pending]);

  const submit = () => {
    setError(null);
    const fd = new FormData();
    fd.append("name", name);
    fd.append("tagline", tagline);
    fd.append("name_en", nameEn);
    fd.append("tagline_en", taglineEn);
    if (mode === "rename" && category) fd.append("id", category.id);

    startTransition(async () => {
      try {
        const result: CreateCategoryResult | RenameCategoryResult =
          mode === "create"
            ? await createCategory(fd)
            : await renameCategory(fd);
        if (!result.ok) {
          setError(result.error);
          return;
        }
        onSaved?.();
        onClose();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Eroare. Încearcă din nou.");
      }
    });
  };

  const title = mode === "create" ? "Categorie nouă" : "Editează categoria";
  const cta = mode === "create" ? "Adaugă" : "Salvează";

  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;

  return createPortal(
    <div className="fixed inset-0 z-[2000] flex items-end sm:items-center justify-center sm:p-6">
      <button
        type="button"
        onClick={() => {
          if (!pending) onClose();
        }}
        aria-label="Închide"
        className="absolute inset-0 bg-black/65 backdrop-blur-md"
      />
      <div
        className="relative bg-canvas w-full max-w-md sm:rounded-lg rounded-t-lg p-5 sm:p-6 shadow-product flex flex-col"
        style={{
          maxHeight: "calc(100dvh - env(safe-area-inset-top))",
          paddingBottom: "calc(1.25rem + env(safe-area-inset-bottom))",
        }}
      >
        <header className="shrink-0 flex items-center justify-between mb-4">
          <h3 className="text-tagline font-display font-semibold">{title}</h3>
          <button
            type="button"
            onClick={() => {
              if (!pending) onClose();
            }}
            aria-label="Închide"
            className="w-9 h-9 rounded-full flex items-center justify-center text-ink-muted hover:bg-parchment"
          >
            <X size={18} strokeWidth={1.75} />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto flex flex-col gap-4">
          <label className="flex flex-col gap-1.5">
            <span className="text-caption text-ink-80">
              Nume <span className="text-action ml-0.5">*</span>
            </span>
            <input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value.slice(0, 80))}
              placeholder="ex. Aperitive reci"
              maxLength={80}
              className="w-full h-11 px-3 bg-canvas border border-hairline rounded-sm text-body placeholder:text-ink-muted focus:outline-none focus:border-action"
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-caption text-ink-80">
              Subtitlu
              <span className="text-fine text-ink-muted ml-2">opțional, afișat sub nume în meniul clienților</span>
            </span>
            <input
              value={tagline}
              onChange={(e) => setTagline(e.target.value.slice(0, 200))}
              placeholder="ex. servite reci, perfecte ca aperitiv"
              maxLength={200}
              className="w-full h-11 px-3 bg-canvas border border-hairline rounded-sm text-body placeholder:text-ink-muted focus:outline-none focus:border-action"
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-caption text-ink-80">
              Name (English)
              <span className="text-fine text-ink-muted ml-2">opțional, afișat când clientul comută meniul pe EN</span>
            </span>
            <input
              value={nameEn}
              onChange={(e) => setNameEn(e.target.value.slice(0, 80))}
              placeholder="e.g. Cold appetizers"
              maxLength={80}
              className="w-full h-11 px-3 bg-canvas border border-hairline rounded-sm text-body placeholder:text-ink-muted focus:outline-none focus:border-action"
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-caption text-ink-80">
              Subtitle (English)
              <span className="text-fine text-ink-muted ml-2">opțional, afișat sub nume la EN</span>
            </span>
            <input
              value={taglineEn}
              onChange={(e) => setTaglineEn(e.target.value.slice(0, 200))}
              placeholder="e.g. served cold, perfect to start"
              maxLength={200}
              className="w-full h-11 px-3 bg-canvas border border-hairline rounded-sm text-body placeholder:text-ink-muted focus:outline-none focus:border-action"
            />
          </label>

          {error ? (
            <p className="text-caption text-[#b8331d]">{error}</p>
          ) : null}
        </div>

        <div className="shrink-0 pt-4 mt-1 border-t border-hairline/60 flex gap-2">
          <button
            type="button"
            onClick={() => {
              if (!pending) onClose();
            }}
            disabled={pending}
            className="flex-1 h-11 rounded-pill border border-hairline text-ink-80 text-body hover:bg-parchment disabled:opacity-60"
          >
            Renunță
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={pending || name.trim().length === 0}
            className="flex-1 h-11 rounded-pill bg-ink text-white text-body font-semibold shadow-[0_8px_22px_-8px_rgba(0,0,0,0.4)] hover:bg-ink-80 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {pending ? "Se salvează…" : cta}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
