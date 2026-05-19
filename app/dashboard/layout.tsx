import type { Metadata } from "next";

import { DashboardTopBar } from "@/components/dashboard/DashboardTopBar";
import { getActiveMembership } from "@/lib/auth/current";

// Per-layout metadata override so a chelner who installs the
// dashboard PWA gets THEIR restaurant's logo on the home screen,
// not the placeholder diamond from the static manifest. Two
// surfaces:
//
//   * `manifest` is the Android / Chrome install icon path. We
//     point it at /api/manifest/dashboard which reads the active
//     membership cookie and returns the right logo URL inline.
//   * `icons.apple` is what iOS Safari uses for "Add to Home
//     Screen" — it ignores the manifest icons entirely. We point
//     it straight at the restaurant's logo URL. If no logo has
//     been uploaded, we leave the field unset so the root layout's
//     default apple-touch-icon.png takes over via the metadata
//     cascade.
//
// Falling back gracefully: if the user isn't logged in (rare —
// /dashboard would redirect to /sign-in) or has no active
// membership, generateMetadata returns an empty object and the
// root layout's defaults stand.
export async function generateMetadata(): Promise<Metadata> {
  const active = await getActiveMembership();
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
  return {
    manifest: "/api/manifest/dashboard",
    ...(logoUrl
      ? {
          icons: {
            icon: [{ url: logoUrl, sizes: "any" }],
            apple: { url: logoUrl, sizes: "180x180" },
          },
        }
      : {}),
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
