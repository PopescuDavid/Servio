import { notFound } from "next/navigation";
import type { Metadata } from "next";

import { loadDinerMenu } from "@/lib/menu/load";
import { loadSessionBillBySlug } from "@/lib/orders/session-bill";
import { DinerMenu } from "./DinerMenu";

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
  const base: Metadata = {
    manifest: `/api/manifest/r/${params.slug}`,
  };
  if (!restaurant?.logoUrl) return base;
  // Both `icon` and `apple` are set so Next's shallow metadata merge
  // doesn't drop the root-layout favicon when overriding apple-touch
  // -icon. apple is what iOS Safari uses for Add-to-Home-Screen; icon
  // is the browser tab favicon + Android manifest fallback for
  // contexts that bypass the manifest entirely.
  return {
    ...base,
    icons: {
      icon: [{ url: restaurant.logoUrl, sizes: "any" }],
      apple: { url: restaurant.logoUrl, sizes: "180x180" },
    },
  };
}

export default async function DinerPage({ params }: { params: Params }) {
  const { slug, tableCode } = params;

  const [restaurant, sessionBill] = await Promise.all([
    loadDinerMenu(slug),
    loadSessionBillBySlug(slug, tableCode),
  ]);
  if (!restaurant) notFound();

  return (
    <DinerMenu
      restaurant={restaurant}
      tableCode={tableCode}
      sessionBill={sessionBill}
    />
  );
}
