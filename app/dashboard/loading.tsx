// Shared dashboard loading skeleton.
//
// Shown by Next.js while ANY /dashboard/* route segment is rendering on
// the server. Without this file the browser keeps the previous page on
// screen for the full server round-trip — Vercel function cold start +
// auth refresh + 3-5 Supabase queries can stack to 2-3 s in the worst
// case, all of it visually frozen. With this file the user sees the
// dashboard chrome + a breathing skeleton the moment they tap, which
// makes the same wait read as "loading" instead of "broken".
//
// The shape mirrors the analytics page (the heaviest /dashboard root)
// — a couple of KPI tiles, a chart, a list. Other dashboard routes
// (settings, team, menu) get the same skeleton; it's "close enough"
// while the actual content lands, which beats a frozen old page.

export default function DashboardLoading() {
  return (
    <div className="flex flex-col gap-8 animate-pulse" aria-busy="true" aria-live="polite">
      <span className="sr-only">Se încarcă…</span>

      {/* Page header (eyebrow + title + subtitle) */}
      <header className="flex flex-col gap-2">
        <div className="h-3 w-24 bg-hairline rounded-sm" />
        <div className="h-7 w-48 bg-hairline rounded-sm" />
        <div className="h-3 w-64 bg-hairline/70 rounded-sm" />
      </header>

      {/* KPI tile row — mirrors the 3-card grid on /dashboard. */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="bg-canvas border border-hairline rounded-md p-4 sm:p-5 flex flex-col gap-3"
          >
            <div className="h-3 w-20 bg-hairline rounded-sm" />
            <div className="h-9 w-32 bg-hairline rounded-sm" />
            <div className="h-3 w-16 bg-hairline/60 rounded-sm" />
          </div>
        ))}
      </section>

      {/* Big content card #1 — chart / table placeholder. */}
      <div className="bg-canvas border border-hairline rounded-md p-5 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <div className="h-4 w-40 bg-hairline rounded-sm" />
          <div className="h-7 w-32 bg-hairline/70 rounded-pill" />
        </div>
        <div className="h-[240px] w-full bg-hairline/40 rounded-md" />
      </div>

      {/* Big content card #2 */}
      <div className="bg-canvas border border-hairline rounded-md p-5 flex flex-col gap-3">
        <div className="h-4 w-32 bg-hairline rounded-sm" />
        <div className="h-28 w-full bg-hairline/40 rounded-md" />
      </div>

      {/* Two-up list row */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {[0, 1].map((i) => (
          <div
            key={i}
            className="bg-canvas border border-hairline rounded-md p-5 flex flex-col gap-3"
          >
            <div className="h-4 w-36 bg-hairline rounded-sm" />
            {[0, 1, 2].map((j) => (
              <div key={j} className="flex items-center justify-between">
                <div className="h-3 w-40 bg-hairline/70 rounded-sm" />
                <div className="h-3 w-16 bg-hairline/70 rounded-sm" />
              </div>
            ))}
          </div>
        ))}
      </section>
    </div>
  );
}
