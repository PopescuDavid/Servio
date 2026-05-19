// Dynamic PWA manifest for the diner side of a specific restaurant.
//
// Counterpart of /api/manifest/dashboard but slug-scoped instead of
// cookie-scoped: a diner who installs `/r/maison/table/T3` should
// see Maison's logo on their home screen, not a generic placeholder
// and not whichever restaurant the previous installer worked at.
//
// Reads from the anon `public_restaurants` view, so no auth is
// needed. A 404 slug yields the default fallback manifest rather
// than a 404 — the install flow shouldn't break just because a
// diner mistypes the URL.

import { NextResponse } from "next/server";

import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type Params = { slug: string };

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

// Same MIME inference helper as the dashboard route. Kept inline
// because it's a 4-line utility and adding a shared module just for
// this would invite over-abstraction.
function mimeFromUrl(url: string): string {
  const lower = url.split("?")[0].toLowerCase();
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".webp")) return "image/webp";
  return "image/png";
}

export async function GET(
  _req: Request,
  { params }: { params: Params }
) {
  const slug = params.slug;

  const supabase = createClient();
  const { data: rest } = await supabase
    .from("public_restaurants")
    .select("name, logo_url")
    .eq("slug", slug)
    .maybeSingle();

  const restaurantName = rest?.name ?? "Smart Restaurant";
  const logoUrl = rest?.logo_url ?? null;

  const icons = logoUrl
    ? [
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
    name: `${restaurantName} · Meniu`,
    short_name: restaurantName,
    description: "Meniul digital. Comandă direct de la masă.",
    // Scope is the slug-prefixed root so navigations inside the diner
    // app stay in the installed PWA scope. start_url defaults to the
    // restaurant homepage; if the diner installs from a table URL,
    // they're still landed on the restaurant when re-opening.
    start_url: `/r/${slug}`,
    scope: `/r/${slug}`,
    display: "standalone",
    orientation: "portrait",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    icons,
  };

  return NextResponse.json(manifest, {
    headers: {
      "Content-Type": "application/manifest+json",
      "Cache-Control": "public, max-age=60, s-maxage=300",
    },
  });
}
