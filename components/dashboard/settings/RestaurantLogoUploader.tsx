"use client";

// Owner-facing manager for the restaurant logo. Renders a preview of
// the current image (if any), a hidden file input triggered by a clean
// "Încarcă logo" / "Înlocuiește logo" button, and a discreet remove
// link when a logo exists.
//
// Goes inline-async (useTransition + the {ok,error} return shape from
// the server actions) instead of the form-action pattern used by
// ItemImageUploader, because the owner expects to see the new logo
// reflected immediately on the settings page without a navigation
// hop — and because the action's error path (file too big, wrong
// MIME) should render right under the field, not throw to the Next.js
// error boundary.
//
// All file validation is re-done server-side; the input's `accept`
// attribute is a UX hint only.

import { useRef, useState, useTransition } from "react";
import { ImagePlus, Trash2 } from "lucide-react";

import {
  clearRestaurantLogo,
  uploadRestaurantLogo,
} from "@/lib/dashboard/settings-actions";

type Props = {
  /** Public URL of the currently saved logo, or null when none uploaded. */
  initialUrl: string | null;
  /** Single-letter fallback used inside the preview when no logo exists. */
  brandInitial: string;
};

export function RestaurantLogoUploader({ initialUrl, brandInitial }: Props) {
  // Local copy so the preview swaps the moment a successful upload
  // returns, before the page revalidation arrives a tick later.
  const [logoUrl, setLogoUrl] = useState<string | null>(initialUrl);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const onPick = () => {
    setError(null);
    fileInputRef.current?.click();
  };

  const onFileChosen = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset the input value so picking the SAME file twice in a row
    // still fires onChange (browsers dedup identical selections).
    e.target.value = "";
    if (!file) return;
    setError(null);
    const fd = new FormData();
    fd.append("logo", file);
    startTransition(async () => {
      try {
        const r = await uploadRestaurantLogo(fd);
        if (!r.ok) {
          setError(r.error);
          return;
        }
        setLogoUrl(r.url);
      } catch {
        setError("Eroare la upload. Reîncearcă.");
      }
    });
  };

  const onRemove = () => {
    setError(null);
    startTransition(async () => {
      try {
        const r = await clearRestaurantLogo();
        if (!r.ok) {
          setError(r.error);
          return;
        }
        setLogoUrl(null);
      } catch {
        setError("Eroare la ștergere. Reîncearcă.");
      }
    });
  };

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-start gap-4">
        <div className="size-24 sm:size-28 rounded-md overflow-hidden bg-parchment border border-hairline shrink-0 flex items-center justify-center">
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logoUrl}
              alt="Logo restaurant"
              className="w-full h-full object-contain bg-canvas"
            />
          ) : (
            <span
              className="font-display font-semibold text-ink-80"
              style={{ fontSize: "44px", lineHeight: 1 }}
              aria-hidden="true"
            >
              {brandInitial}
            </span>
          )}
        </div>

        <div className="flex-1 flex flex-col gap-2 min-w-0">
          <p className="text-caption text-ink-80">
            {logoUrl
              ? "Logo activ. Va apărea pe meniul clientului și în bara de sus a dashboard-ului."
              : "Niciun logo încărcat. Acum se afișează inițiala restaurantului."}
          </p>
          <p className="text-fine text-ink-muted">
            JPG, PNG sau WEBP, max 5 MB. Recomandat pătrat (ex. 512×512).
          </p>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={onFileChosen}
            className="sr-only"
            aria-hidden="true"
            tabIndex={-1}
          />

          <div className="flex flex-wrap items-center gap-2 mt-1">
            <button
              type="button"
              onClick={onPick}
              disabled={pending}
              className="inline-flex items-center gap-1.5 h-10 px-4 rounded-pill bg-action text-white text-caption font-medium hover:bg-action/90 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <ImagePlus size={15} strokeWidth={1.75} />
              {pending
                ? "Se încarcă…"
                : logoUrl
                  ? "Înlocuiește logo"
                  : "Încarcă logo"}
            </button>
            {logoUrl ? (
              <button
                type="button"
                onClick={onRemove}
                disabled={pending}
                className="inline-flex items-center gap-1.5 h-10 px-3 rounded-pill text-caption text-ink-80 hover:text-[#b8331d] hover:bg-[#b8331d]/8 disabled:opacity-60"
              >
                <Trash2 size={14} strokeWidth={1.75} />
                Șterge logo
              </button>
            ) : null}
          </div>

          {error ? (
            <p className="text-caption text-[#b8331d] mt-1 break-words">
              {error}
            </p>
          ) : null}
        </div>
      </div>
    </section>
  );
}
