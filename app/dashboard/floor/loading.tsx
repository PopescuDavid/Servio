// Floor-specific loading skeleton, overrides the (light-themed) generic
// dashboard skeleton.
//
// The floor view sits under app/dashboard/floor/layout.tsx which paints
// the page dark (#0f0f12) and breaks out of the dashboard padding box.
// This loading.tsx renders INSIDE that layout, so the dark surface is
// already applied — we only need to draw the waiter-flavoured shapes:
// the page header, the "Cereri active" feed, the "Plan de sală" tile grid.

export default function FloorLoading() {
  return (
    <div
      className="min-h-[calc(100vh-64px)] flex flex-col animate-pulse"
      aria-busy="true"
      aria-live="polite"
    >
      <span className="sr-only">Se încarcă sala…</span>

      <div className="px-4 sm:px-6 pt-5 pb-3 border-b border-white/10 flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1 flex flex-col gap-2">
          <div className="h-3 w-12 bg-white/10 rounded-sm" />
          <div className="h-7 w-48 bg-white/15 rounded-sm" />
        </div>
        <div className="h-9 w-9 rounded-full bg-white/10 shrink-0" />
      </div>

      <div className="flex-1 flex flex-col gap-6 px-4 sm:px-6 pt-5 pb-5">
        <section className="flex flex-col gap-3">
          <div className="h-3 w-32 bg-white/10 rounded-sm" />
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="bg-white/5 border border-white/10 rounded-lg p-4 flex flex-col gap-3"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="h-5 w-40 bg-white/15 rounded-sm" />
                <div className="h-4 w-16 bg-white/10 rounded-sm" />
              </div>
              <div className="h-3 w-3/4 bg-white/10 rounded-sm" />
              <div className="h-10 w-32 bg-white/15 rounded-pill" />
            </div>
          ))}
        </section>

        <section>
          <div className="h-3 w-24 bg-white/10 rounded-sm mb-3" />
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
              <div
                key={i}
                className="aspect-[5/4] rounded-md bg-white/5 border border-white/10 flex flex-col items-center justify-center gap-2 p-3"
              >
                <div className="h-6 w-12 bg-white/15 rounded-sm" />
                <div className="h-3 w-16 bg-white/10 rounded-sm" />
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
