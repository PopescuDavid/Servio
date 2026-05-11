import { notFound } from "next/navigation";

import { loadDinerMenu } from "@/lib/menu/load";
import { DinerMenu } from "./DinerMenu";

// Dynamic per-request render. The menu changes from the dashboard; ISR is a
// future optimization (revalidate on menu CRUD via on-demand revalidation
// when that spec lands).
export const dynamic = "force-dynamic";

type Params = { slug: string; tableCode: string };

export default async function DinerPage({ params }: { params: Params }) {
  const { slug, tableCode } = params;

  const restaurant = await loadDinerMenu(slug);
  // `null` means the slug is unknown OR the restaurant is unpublished —
  // both surface as 404 (no enumeration leak between the two).
  if (!restaurant) notFound();

  // `tableCode` is currently a display string only. Real validation lands
  // with the table-session spec (next), where unknown codes will show
  // "Ask staff to open your table" in `staff_open_required` mode.
  return <DinerMenu restaurant={restaurant} tableCode={tableCode} />;
}
