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

import { useEffect, useRef, useState, useTransition } from "react";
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
  /** Display name — used in the dark preview alongside the logo. */
  restaurantName: string;
};

export function RestaurantLogoUploader({
  initialUrl,
  brandInitial,
  restaurantName,
}: Props) {
  // Local copy so the preview swaps the moment a successful upload
  // returns, before the page revalidation arrives a tick later.
  const [logoUrl, setLogoUrl] = useState<string | null>(initialUrl);
  const [error, setError] = useState<string | null>(null);
  // Tracks an <img> load failure (broken URL, expired CDN cache,
  // someone hand-deleted the file in storage). When set, the preview
  // falls back to the brand initial so the owner immediately sees
  // that the saved URL doesn't render anywhere on the site.
  const [imgError, setImgError] = useState(false);
  const [pending, startTransition] = useTransition();
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Reset the error flag whenever the URL changes (new upload, clear,
  // or page rehydration). Without this, a one-off network blip during
  // the initial paint would mark the logo as broken forever.
  useEffect(() => {
    setImgError(false);
  }, [logoUrl]);

  const showLogo = logoUrl && !imgError;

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
      {/* Dual preview — same logo against both backgrounds it'll
          actually render on. Owner sees in one glance whether their
          file (transparent PNG / opaque JPG / white-bg vs dark-text)
          works in BOTH contexts before leaving the page. */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <LogoPreview
          variant="light"
          label="Pe meniul clientului"
          logoUrl={showLogo ? logoUrl : null}
          brandInitial={brandInitial}
          brandName={restaurantName}
          onImgError={() => setImgError(true)}
        />
        <LogoPreview
          variant="dark"
          label="În dashboard"
          logoUrl={showLogo ? logoUrl : null}
          brandInitial={brandInitial}
          brandName={restaurantName}
          onImgError={() => setImgError(true)}
        />
      </div>

      <div className="flex items-start gap-4 flex-wrap sm:flex-nowrap mt-2">
        <div className="flex-1 flex flex-col gap-2 min-w-0">
          <p className="text-caption text-ink-80">
            {showLogo
              ? "Logo activ. Va apărea pe meniul clientului și în bara de sus a dashboard-ului."
              : logoUrl && imgError
                ? "Logo-ul salvat nu s-a putut încărca. Reîncarcă un fișier valid."
                : "Niciun logo încărcat. Acum se afișează inițiala restaurantului."}
          </p>
          <p className="text-fine text-ink-muted">
            JPG, PNG sau WEBP, max 5 MB. PNG / WEBP cu fundal transparent
            arată cel mai curat pe ambele teme. JPG cu fundal alb merge la
            fel de bine. Evită fundalele colorate sau text deschis pe
            transparent — pe fundalul închis al dashboard-ului ar putea fi
            greu de citit.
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

// -----------------------------------------------------------------
// LogoPreview — a swatch that mirrors how the logo will actually
// render on one of the two surfaces it shows up on:
//
//   * `light` mirrors the diner menu header: warm canvas background,
//     no decorative pill behind the logo. Closest to the page tone
//     the diner sees on /r/[slug].
//   * `dark`  mirrors the dashboard top bar: black background with
//     the same white pill the chrome uses so dark-glyph wordmarks
//     stay readable against the dark theme.
//
// In each variant we also surface the restaurant name in the typeface
// it'll appear in on that surface, so the owner can read the result
// as a whole — "is the logo plus the name balanced, or do they
// fight each other?" — without leaving settings.
//
// The `<img>` carries an `onError` that bubbles back up so the
// parent can flip showLogo to false and degrade gracefully to the
// brand initial across the entire UI.
// -----------------------------------------------------------------
function LogoPreview({
  variant,
  label,
  logoUrl,
  brandInitial,
  brandName,
  onImgError,
}: {
  variant: "light" | "dark";
  label: string;
  logoUrl: string | null;
  brandInitial: string;
  brandName: string;
  onImgError: () => void;
}) {
  const isDark = variant === "dark";

  return (
    <div className="flex flex-col gap-1.5 min-w-0">
      <span className="text-fine uppercase tracking-wider text-ink-muted">
        {label}
      </span>
      <div
        className={
          "h-20 rounded-md border flex items-center gap-3 px-3 overflow-hidden " +
          (isDark
            ? "bg-black border-white/15"
            : "bg-canvas border-hairline")
        }
      >
        {logoUrl ? (
          isDark ? (
            // Dashboard top bar pattern: white pill so dark-text
            // logos stay legible against the black surface.
            <span className="h-10 inline-flex items-center bg-white/95 rounded-md px-1.5 shrink-0 ring-1 ring-action-on-dark/25">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={logoUrl}
                alt=""
                className="h-7 w-auto max-w-[120px] object-contain"
                decoding="async"
                onError={onImgError}
              />
            </span>
          ) : (
            // Diner header pattern: transparent on the page, fixed
            // height + auto width matches what the customer sees.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logoUrl}
              alt=""
              className="h-10 w-auto max-w-[160px] sm:max-w-[200px] object-contain shrink-0"
              decoding="async"
              onError={onImgError}
            />
          )
        ) : (
          // Empty-state fallback — same single-letter mark that the
          // real surfaces render when no logo is configured.
          <span
            className={
              "size-10 rounded-md flex items-center justify-center text-[18px] font-display font-semibold shrink-0 " +
              (isDark
                ? "bg-action-on-dark/15 text-action-on-dark ring-1 ring-action-on-dark/25"
                : "bg-parchment text-ink-80 border border-hairline")
            }
            aria-hidden="true"
          >
            {brandInitial}
          </span>
        )}
        <span
          className={
            "font-display font-semibold text-[15px] truncate leading-none " +
            (isDark ? "text-white" : "text-ink")
          }
        >
          {brandName}
        </span>
      </div>
    </div>
  );
}
