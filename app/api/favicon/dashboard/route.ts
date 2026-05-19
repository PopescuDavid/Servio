// Dynamic favicon for the staff dashboard.
//
// Why we don't render the uploaded logo image here even though
// we have it: browser tab favicons render at 16-32 px. A wordmark
// logo ("due fratelli", "Maison & Co.") scaled to 16 px reads as
// an indistinct smudge — no amount of background padding fixes
// the fact that text content drops below readable size at that
// scale. Every consumer-grade platform that ships per-tenant
// favicons solves this the same way: render a single bold letter
// on a branded background. Gmail does it (M), Stripe (S), Vercel
// (▲), GitHub (the octocat icon). The letter approach reads
// crisply at 16 px AND scales up cleanly for bookmark / pinned
// tab contexts.
//
// The full logo still ships in the visible chrome (hero, sticky
// header, dashboard top bar) and as the PWA install icon — those
// surfaces have the pixel budget for a wordmark. The favicon is
// the only place where the universal letter design wins.
//
// Per-restaurant theming: dark background (#1d1d1f, matches the
// app's ink palette) + white serif initial. Identical visual
// signature across all restaurants so the brand is the letter +
// the silhouette, not the chrome itself. Restaurants without an
// active membership fall back to "?" so the route never 500s.

import { getActiveMembership } from "@/lib/auth/current";

export const dynamic = "force-dynamic";

// Pick a single character that represents the restaurant in the
// tab. We deliberately read from the name field rather than
// `brand_mark` because brand_mark can be a decorator string
// ("◆ Maison") or contain emojis / symbols that don't render
// readably at favicon scale. Strip leading non-letters defensively
// — a restaurant named "  Maison" or "&Maison" still picks "M".
function pickInitial(name: string): string {
  for (const ch of name) {
    if (/\p{L}|\p{N}/u.test(ch)) return ch.toUpperCase();
  }
  return "?";
}

// XML-escape the few characters that matter inside SVG text. The
// restaurant name is owner-supplied so we can't trust it to be
// already-safe; "<" "&" break the SVG document if injected raw.
function escapeXml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function letterFavicon(initial: string): string {
  const ch = escapeXml(initial);
  // dominant-baseline="central" + y=32 centers the letter on the
  // 64-px canvas without depending on per-font baseline metrics
  // (different SVG renderers handle baseline math differently;
  // central is the most consistent across Chrome / Safari /
  // Firefox / iOS).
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
  // 1 h browser cache so a rename / new restaurant takes effect
  // quickly; longer edge cache because the response varies only
  // by the active-membership cookie.
  "Cache-Control": "public, max-age=3600, s-maxage=86400",
};

export async function GET() {
  const active = await getActiveMembership();
  const restaurantName = active?.restaurant.name ?? "Smart Restaurant";
  return new Response(letterFavicon(pickInitial(restaurantName)), {
    headers: SVG_HEADERS,
  });
}
