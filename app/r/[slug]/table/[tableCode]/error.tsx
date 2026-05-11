"use client";

// Friendly fetch error for the diner page. Renders when `loadDinerMenu`
// throws (DB unreachable, view permission error, etc.). Kept locale-naive
// because we don't have the restaurant's locale at this point — bilingual
// copy covers the realistic audience.

export default function DinerError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="min-h-screen bg-parchment flex items-center justify-center px-6">
      <div className="max-w-text text-center flex flex-col items-center gap-6 py-24">
        <h2 className="text-ink">Nu am putut încărca meniul.</h2>
        <p className="text-ink-80 text-lead">
          We couldn&apos;t load the menu. Please try again.
        </p>
        <button
          onClick={reset}
          className="bg-action text-white rounded-pill px-6 py-3 text-body"
        >
          Reîncearcă / Try again
        </button>
        {error.digest ? (
          <p className="text-caption text-ink-muted">Ref: {error.digest}</p>
        ) : null}
      </div>
    </div>
  );
}
