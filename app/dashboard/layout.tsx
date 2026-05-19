import type { Metadata } from "next";

import { DashboardTopBar } from "@/components/dashboard/DashboardTopBar";
import { getActiveMembership } from "@/lib/auth/current";

// Per-layout metadata override so a chelner who installs the
// dashboard PWA gets THEIR restaurant's logo on the home screen,
// not the placeholder diamond from the static manifest. Three
// surfaces:
//
//   * `manifest` is the Android / Chrome install icon path. We
//     point it at /api/manifest/dashboard which reads the active
//     membership cookie and returns the right logo URL inline.
//   * `icons.icon` is the browser tab favicon. We declare it at
//     32×32 AND 192×192 with the same logo URL so browsers pick
//     it for both the tab strip and bookmark contexts — `sizes:
//     "any"` was getting deprioritised in favour of the root
//     layout's specifically-sized PNGs.
//   * `icons.apple` is what iOS Safari uses for "Add to Home
//     Screen" — it ignores the manifest icons entirely.
//
// Falling back gracefully: if the user isn't logged in (rare —
// /dashboard would redirect to /sign-in) or has no active
// membership, generateMetadata returns an empty object and the
// root layout's defaults stand.

// Light helper to give browsers a type hint that matches the actual
// stored extension. Stricter user agents skip an <link rel="icon">
// when the type doesn't line up with the file. Same logic the
// /api/manifest endpoints use for manifest icons.
function mimeFromUrl(url: string): string {
  const lower = url.split("?")[0].toLowerCase();
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".webp")) return "image/webp";
  return "image/png";
}

export async function generateMetadata(): Promise<Metadata> {
  const active = await getActiveMembership();
  const restaurantName = active?.restaurant.name ?? null;
  const logoUrl = active?.restaurant.logo_url ?? null;

  // Next.js merges metadata fields shallow-ly — setting `icons` here
  // REPLACES the root layout's icons entirely instead of merging.
  // That's why both `icon` (browser tab favicon, manifest fallback)
  // AND `apple` (iOS Add-to-Home-Screen) get the logo URL when
  // present; without setting `icon` we'd lose the root's defaults
  // on every /dashboard/* page.
  //
  // When the restaurant has no uploaded logo, we leave `icons`
  // undefined so the root layout's static defaults take over via
  // the cascade — chelner installs with the placeholder diamond,
  // owner can upgrade by uploading a logo + re-installing the PWA.
  //
  // `title` becomes the restaurant name itself so the browser tab
  // reads "Maison" instead of the project default "Smart Restaurant
  // Menu" — the chelner knows at a glance which tenant they're
  // working in. Falls back to undefined (root layout's title) when
  // no active membership exists.
  // Tab favicon goes through /api/favicon/dashboard rather than the
  // raw logo URL: that endpoint wraps the logo in a white-padded
  // SVG so dark-glyph / transparent wordmark logos stay legible
  // against any browser theme at the 16-32 px favicon size. The
  // route falls back to a restaurant-initial typographic SVG if no
  // logo is configured, so we ALWAYS point at it (no `if logoUrl`
  // branch needed for icon.icon).
  //
  // apple-touch-icon still points at the raw logo when present —
  // iOS Add-to-Home-Screen handles its own square framing, and
  // iOS doesn't always honor SVG apple-touch-icons cleanly on
  // older versions. Restaurants without a logo get the root
  // layout's default apple-touch-icon.png via the metadata
  // cascade.
  return {
    manifest: "/api/manifest/dashboard",
    ...(restaurantName ? { title: restaurantName } : {}),
    icons: {
      icon: [{ url: "/api/favicon/dashboard", type: "image/svg+xml" }],
      ...(logoUrl
        ? {
            apple: {
              url: logoUrl,
              sizes: "180x180",
              type: mimeFromUrl(logoUrl),
            },
          }
        : {}),
    },
  };
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-parchment">
      <DashboardTopBar />
      <main className="px-4 sm:px-6 lg:px-10 py-6 sm:py-10 lg:py-12 max-w-grid mx-auto">
        {children}
      </main>
    </div>
  );
}
