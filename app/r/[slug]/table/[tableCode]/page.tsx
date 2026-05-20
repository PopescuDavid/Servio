import { notFound } from "next/navigation";
import { cookies } from "next/headers";
import type { Metadata } from "next";

import { loadDinerMenu } from "@/lib/menu/load";
import { loadSessionBillBySlug } from "@/lib/orders/session-bill";
import { DinerMenu } from "./DinerMenu";

// Diner-side language toggle persists its choice in this cookie. We
// read it once per render and pass the resolved locale to the menu
// loader (server-side EN swap) and to LocaleProvider (client-side UI
// strings). When unset we fall through to the restaurant's configured
// `locale`, which is `ro-RO` for every restaurant in v1.
const LOCALE_COOKIE = "diner_locale";
function resolveLocale(restaurantLocale: string): string {
  const cookie = cookies().get(LOCALE_COOKIE)?.value;
  if (cookie === "en") return "en-US";
  if (cookie === "ro") return "ro-RO";
  return restaurantLocale;
}

export const dynamic = "force-dynamic";

type Params = { slug: string; tableCode: string };

// Per-restaurant PWA install icon for diners who tap "Add to Home
// Screen" on this page. Mirrors what the dashboard layout does for
// chelneri, but slug-scoped:
//
//   * `manifest` points at the slug-aware /api/manifest/r/[slug]
//     route so Android / Chrome read the right icon + name on
//     install.
//   * `icons.apple` overrides the root apple-touch-icon (the iOS
//     install path doesn't read the manifest) and points straight
//     at the restaurant's logo URL when set.
//
// If the restaurant has no logo, we leave icons unset so the root
// layout's default apple-touch-icon.png stays in effect via the
// metadata cascade.
// Light MIME hint from URL extension so stricter user agents don't
// skip the favicon when type and file don't line up. Same helper the
// /api/manifest endpoints use for manifest icons.
function mimeFromUrl(url: string): string {
  const lower = url.split("?")[0].toLowerCase();
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".webp")) return "image/webp";
  return "image/png";
}

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  // loadDinerMenu is wrapped in React's `cache()` so this call AND
  // the one in DinerPage below share a single DB roundtrip per
  // request — generateMetadata runs before the page, the result is
  // memoised, the page consumer gets it from cache.
  const restaurant = await loadDinerMenu(params.slug);
  // Title becomes the restaurant name so the diner's browser tab
  // reads "Maison" instead of the generic project default. Falls
  // back to root layout's title only when the slug is unknown.
  const base: Metadata = {
    manifest: `/api/manifest/r/${params.slug}`,
    ...(restaurant?.name ? { title: restaurant.name } : {}),
  };
  // Tab favicon goes through /api/favicon/r/[slug] which wraps the
  // logo in a white-padded SVG so dark-glyph / transparent wordmark
  // logos stay legible against any browser theme at the 16-32 px
  // favicon size. The route falls back to a typographic SVG with
  // the restaurant's initial when no logo is configured, so we
  // ALWAYS point at it. apple-touch-icon stays at the raw logo URL
  // when present — iOS handles its own home-screen framing and
  // sometimes rejects SVG apple-touch icons on older versions.
  return {
    ...base,
    icons: {
      icon: [{ url: `/api/favicon/r/${params.slug}`, type: "image/svg+xml" }],
      ...(restaurant?.logoUrl
        ? {
            apple: {
              url: restaurant.logoUrl,
              sizes: "180x180",
              type: mimeFromUrl(restaurant.logoUrl),
            },
          }
        : {}),
    },
  };
}

export default async function DinerPage({ params }: { params: Params }) {
  const { slug, tableCode } = params;

  // Two-phase load: fetch the canonical restaurant first to read its
  // configured locale (the default when the diner hasn't toggled),
  // resolve the effective locale from cookie+default, then re-load
  // the menu with that locale so the body renders in the right
  // language. The second call is free — `loadDinerMenu` is wrapped
  // in React `cache()` keyed on (slug, locale), so canonical-locale
  // pages reuse the first fetch verbatim, and EN pages bear one DB
  // roundtrip total. session-bill runs in parallel either way.
  const baseRestaurant = await loadDinerMenu(slug);
  if (!baseRestaurant) notFound();
  const locale = resolveLocale(baseRestaurant.locale);

  const [restaurant, sessionBill] = await Promise.all([
    locale === baseRestaurant.locale
      ? Promise.resolve(baseRestaurant)
      : loadDinerMenu(slug, locale),
    loadSessionBillBySlug(slug, tableCode, locale),
  ]);
  if (!restaurant) notFound();

  return (
    <DinerMenu
      restaurant={restaurant}
      tableCode={tableCode}
      sessionBill={sessionBill}
      locale={locale}
    />
  );
}
