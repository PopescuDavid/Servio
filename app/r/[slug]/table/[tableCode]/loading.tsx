// Diner-menu loading skeleton.
//
// loadDinerMenu + loadSessionBillBySlug run in parallel on the server but
// can still stack 600-1500 ms on a cold function in fra1 + a slow mobile
// connection. Without this file the diner taps the QR, sees the previous
// page (or a blank white screen on first visit) until the server response
// lands. With this file they see the page shape immediately — hero,
// header, chip rail, item rows — and the menu just "fills in" when the
// data arrives, which reads as fast instead of broken.

export default function DinerLoading() {
  return (
    <div
      className="max-w-grid mx-auto px-4 sm:px-8 lg:px-10 pb-12 pt-2 animate-pulse"
      aria-busy="true"
      aria-live="polite"
    >
      <span className="sr-only">Se încarcă meniul…</span>

      {/* Hero cover */}
      <div className="aspect-[16/10] sm:aspect-[16/7] w-full bg-hairline/60 rounded-lg" />

      {/* Restaurant header (title + tagline) */}
      <header className="mt-6 flex flex-col gap-3 items-start">
        <div className="h-9 sm:h-11 w-3/4 sm:w-1/2 bg-hairline rounded-sm" />
        <div className="h-px w-10 bg-hairline" />
        <div className="h-4 w-2/3 sm:w-1/3 bg-hairline/70 rounded-sm" />
      </header>

      {/* Category chip rail */}
      <div className="mt-6 flex gap-2 overflow-hidden">
        {[0, 1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="h-9 w-24 bg-hairline/70 rounded-pill shrink-0"
          />
        ))}
      </div>

      {/* Item rows */}
      <div className="mt-8 flex flex-col">
        {[0, 1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="flex items-stretch gap-4 py-4 sm:py-5 border-b border-hairline/40 last:border-b-0"
          >
            <div className="shrink-0 w-24 h-24 sm:w-28 sm:h-28 rounded-lg bg-hairline/60" />
            <div className="flex-1 min-w-0 flex flex-col gap-2">
              <div className="h-5 w-2/3 bg-hairline rounded-sm" />
              <div className="h-3 w-full bg-hairline/50 rounded-sm" />
              <div className="h-3 w-5/6 bg-hairline/50 rounded-sm" />
              <div className="h-5 w-20 bg-hairline/80 rounded-sm mt-1" />
            </div>
            <div className="shrink-0 flex items-end">
              <div className="w-11 h-11 rounded-full bg-hairline/80" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
