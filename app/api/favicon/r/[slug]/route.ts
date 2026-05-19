// Dynamic favicon for the diner side of a specific restaurant.
//
// Counterpart of /api/favicon/dashboard but slug-scoped instead
// of cookie-scoped. See that file's header for the full rationale
// — TL;DR a 16-32 px tab favicon can't fit a wordmark logo
// readably, so every restaurant gets a single bold serif initial
// on a dark squircle. The full uploaded logo still ships in the
// hero + sticky bar + PWA install icon, where the pixel budget
// supports it.

import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type Params = { slug: string };

function pickInitial(name: string): string {
  for (const ch of name) {
    if (/\p{L}|\p{N}/u.test(ch)) return ch.toUpperCase();
  }
  return "?";
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function letterFavicon(initial: string): string {
  const ch = escapeXml(initial);
  return (
    `<?xml version="1.0" encoding="UTF-8"?>` +
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">` +
    `<rect width="64" height="64" rx="12" ry="12" fill="#1d1d1f"/>` +
    `<text x="32" y="32" text-anchor="middle" dominant-baseline="central" ` +
    `font-family="Georgia,'Times New Roman',serif" font-size="42" font-weight="700" fill="#ffffff">${ch}</text>` +
    `</svg>`
  );
}

const SVG_HEADERS = {
  "Content-Type": "image/svg+xml; charset=utf-8",
  "Cache-Control": "public, max-age=3600, s-maxage=86400",
};

export async function GET(
  _req: Request,
  { params }: { params: Params }
) {
  const slug = params.slug;

  const supabase = createClient();
  const { data: rest } = await supabase
    .from("public_restaurants")
    .select("name")
    .eq("slug", slug)
    .maybeSingle();

  const restaurantName = rest?.name ?? "Smart Restaurant";
  return new Response(letterFavicon(pickInitial(restaurantName)), {
    headers: SVG_HEADERS,
  });
}
