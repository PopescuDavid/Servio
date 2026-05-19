// Root-level loading skeleton.
//
// Shown by Next.js while any top-level route segment renders on the
// server — sign-in, sign-up, /auth/*, /staff/sign-in, the redirect at
// /. Without this file the previous page sits frozen during the auth
// cookie refresh + the route's own server work (Supabase calls,
// middleware redirects), which read as "the click did nothing" on
// slower connections.
//
// Shape: a centered card mirroring the auth form layout — close
// enough for sign-in/sign-up/reset-password without trying to be
// pixel-perfect. The dashboard has its own dedicated skeleton in
// `app/dashboard/loading.tsx`.

export default function RootLoading() {
  return (
    <div
      className="min-h-screen flex items-center justify-center bg-parchment px-4 py-10"
      aria-busy="true"
      aria-live="polite"
    >
      <span className="sr-only">Se încarcă…</span>
      <div className="w-full max-w-sm animate-pulse">
        <div className="bg-canvas border border-hairline rounded-lg p-6 sm:p-8 flex flex-col gap-4">
          <div className="flex flex-col gap-2 items-center">
            <div className="h-3 w-16 bg-hairline rounded-sm" />
            <div className="h-7 w-40 bg-hairline rounded-sm" />
          </div>
          <div className="flex flex-col gap-3 mt-4">
            <div className="h-3 w-12 bg-hairline/70 rounded-sm" />
            <div className="h-11 w-full bg-hairline rounded-sm" />
            <div className="h-3 w-16 bg-hairline/70 rounded-sm mt-2" />
            <div className="h-11 w-full bg-hairline rounded-sm" />
          </div>
          <div className="h-11 w-full bg-hairline rounded-pill mt-2" />
          <div className="h-3 w-32 bg-hairline/60 rounded-sm mx-auto mt-1" />
        </div>
      </div>
    </div>
  );
}
