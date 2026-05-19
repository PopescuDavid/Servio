// Dynamic PWA manifest for the staff dashboard.
//
// Why a route instead of the static public/manifest.webmanifest:
// "Add to Home Screen" on a chelner's phone has to install with
// THEIR restaurant's logo and name — not the generic Smart
// Restaurant fallback. The manifest is what Chrome / Android read
// to pick the home-screen icon; the apple-touch-icon link tag in
// the dashboard layout's metadata handles the same job on iOS.
//
// Cookie-aware: reads the active membership server-side. If the
// chelner isn't authenticated yet (manifest can be requested
// before login completes), we degrade to the default placeholder
// icons so the install prompt never breaks. Once they log in and
// re-install, the next manifest fetch picks up the restaurant
// logo.

import { NextResponse } from "next/server";

import { getActiveMembership } from "@/lib/auth/current";

// force-dynamic so the cookie-based membership lookup never gets
// frozen at build time.
export const dynamic = "force-dynamic";

const STATIC_ICONS = [
  {
    src: "/icon-192.png",
    sizes: "192x192",
    type: "image/png",
    purpose: "any",
  },
  {
    src: "/icon-512.png",
    sizes: "512x512",
    type: "image/png",
    purpose: "any",
  },
  {
    src: "/icon-512.png",
    sizes: "512x512",
    type: "image/png",
    purpose: "maskable",
  },
];

// Best-effort MIME inference from the URL's extension. The upload
// path always writes one of jpg/png/webp (lib/dashboard/settings-
// actions.ts uses an allow-list), so we just need to pick the
// right type for the manifest entry — browsers tolerate a generic
// "image/png" but a correct type avoids edge-case install prompts.
function mimeFromUrl(url: string): string {
  const lower = url.split("?")[0].toLowerCase();
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".webp")) return "image/webp";
  return "image/png";
}

export async function GET() {
  const active = await getActiveMembership();
  const logoUrl = active?.restaurant.logo_url ?? null;
  const restaurantName = active?.restaurant.name ?? "Smart Restaurant";

  const icons = logoUrl
    ? [
        // Same URL declared at both common sizes so Chrome / Android
        // pick something reasonable for the install prompt + home
        // screen rendering regardless of the source image's actual
        // pixel dimensions. The browser scales as needed.
        {
          src: logoUrl,
          sizes: "192x192",
          type: mimeFromUrl(logoUrl),
          purpose: "any",
        },
        {
          src: logoUrl,
          sizes: "512x512",
          type: mimeFromUrl(logoUrl),
          purpose: "any",
        },
      ]
    : STATIC_ICONS;

  const manifest = {
    name: `${restaurantName} · Sala`,
    short_name: restaurantName,
    description: "Dashboard pentru chelneri — notificări live de la mese.",
    start_url: "/dashboard/floor",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#1d1d1f",
    theme_color: "#1d1d1f",
    icons,
  };

  return NextResponse.json(manifest, {
    headers: {
      // The spec-correct Content-Type. Chrome accepts application/json
      // too, but iOS and some Android browsers are stricter.
      "Content-Type": "application/manifest+json",
      // Short browser cache, longer CDN/edge cache. The manifest
      // updates the moment a logo is replaced (revalidatePath in
      // the upload action covers /dashboard) so a fresh chelner
      // installing immediately after upload sees the new logo.
      "Cache-Control": "public, max-age=60, s-maxage=300",
    },
  });
}
