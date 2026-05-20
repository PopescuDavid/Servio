// Kitchen-specific loading skeleton, overrides the generic dashboard one.
//
// Cooks tap the kitchen tab between rushes — the generic 3-KPI-tile skeleton
// from the parent dashboard loading.tsx reads as "wrong page" for the half
// second before tickets land. This mirrors the actual KitchenLive layout
// (Prep eyebrow + station heading + ticket grid) so the cook sees familiar
// shapes pop in immediately and the wait reads as "loading" not "broken".

export default function KitchenLoading() {
  return (
    <div
      className="flex flex-col gap-6 animate-pulse"
      aria-busy="true"
      aria-live="polite"
    >
      <span className="sr-only">Se încarcă bucătăria…</span>

      <header className="flex items-end justify-between gap-4 flex-wrap">
        <div className="flex flex-col gap-2">
          <div className="h-3 w-12 bg-hairline rounded-sm" />
          <div className="h-7 w-40 bg-hairline rounded-sm" />
        </div>
        <div className="h-3 w-28 bg-hairline/70 rounded-sm" />
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <article
            key={i}
            className="rounded-lg border-2 border-hairline bg-white flex flex-col"
          >
            <header className="px-4 pt-4 pb-3 flex items-baseline justify-between gap-3 border-b border-hairline">
              <div className="h-5 w-28 bg-hairline rounded-sm" />
              <div className="h-5 w-12 bg-hairline rounded-sm" />
            </header>
            <ul className="px-4 py-3 flex flex-col gap-2.5">
              {[0, 1, 2].map((j) => (
                <li key={j} className="flex items-baseline gap-3">
                  <div className="h-5 w-6 bg-hairline/80 rounded-sm shrink-0" />
                  <div className="h-4 flex-1 bg-hairline/60 rounded-sm" />
                </li>
              ))}
            </ul>
            <div className="px-4 pb-4 pt-1">
              <div className="h-12 w-full bg-hairline/50 rounded-md" />
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
