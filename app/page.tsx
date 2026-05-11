import Link from "next/link";

import { getCurrentUser } from "@/lib/auth/current";

export default async function MarketingPage() {
  const user = await getCurrentUser();

  return (
    <div className="min-h-screen bg-parchment flex flex-col">
      <header className="h-nav flex items-center px-6 sm:px-10">
        <Link
          href="/"
          className="font-display font-semibold text-[17px] text-ink mr-auto"
        >
          ◆ Smart Restaurant Menu
        </Link>
        <nav className="flex items-center gap-2 text-caption">
          {user ? (
            <Link
              href="/dashboard"
              className="rounded-pill bg-action text-white px-4 py-2"
            >
              Go to dashboard
            </Link>
          ) : (
            <>
              <Link
                href="/sign-in"
                className="text-ink-80 px-3 py-2 hover:text-ink"
              >
                Sign in
              </Link>
              <Link
                href="/sign-up"
                className="rounded-pill bg-action text-white px-4 py-2"
              >
                Create account
              </Link>
            </>
          )}
        </nav>
      </header>

      <main className="flex-1 flex items-center justify-center px-6">
        <div className="max-w-text text-center flex flex-col items-center gap-6 py-24">
          <h1 className="text-ink">Smart Restaurant Menu</h1>
          <p className="text-ink-80 text-lead max-w-text">
            Photography-first digital menus. Diners scan a table QR, browse,
            order, and pay — from their phone.
          </p>

          <div className="flex flex-col sm:flex-row gap-3 mt-4">
            <Link
              href="/r/maison/table/T1"
              className="bg-action text-white rounded-pill px-6 py-3 text-body hover:bg-focus transition-colors"
            >
              View demo diner menu
            </Link>

            {user ? (
              <Link
                href="/dashboard"
                className="border border-action text-action rounded-pill px-6 py-3 text-body hover:bg-action hover:text-white transition-colors"
              >
                Open dashboard
              </Link>
            ) : (
              <>
                <Link
                  href="/staff/sign-in"
                  className="border border-action text-action rounded-pill px-6 py-3 text-body hover:bg-action hover:text-white transition-colors"
                >
                  Waiter sign in
                </Link>
                <Link
                  href="/sign-in"
                  className="border border-hairline text-ink-80 rounded-pill px-6 py-3 text-body hover:bg-canvas hover:text-ink transition-colors"
                >
                  Owner sign in
                </Link>
              </>
            )}
          </div>

          {!user ? (
            <p className="text-caption text-ink-muted mt-2">
              Waiters are invited by the restaurant owner. Don&apos;t have
              an account yet?{" "}
              <Link href="/sign-up" className="text-action hover:underline">
                Create an owner account →
              </Link>
            </p>
          ) : (
            <p className="text-caption text-ink-muted mt-2">
              Demo menu uses the seeded Maison restaurant.
            </p>
          )}
        </div>
      </main>

      <footer className="px-6 sm:px-10 py-6 text-fine text-ink-muted">
        © Maison demo · Built with Next.js + Supabase
      </footer>
    </div>
  );
}
