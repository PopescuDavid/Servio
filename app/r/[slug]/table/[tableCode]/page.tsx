import { notFound } from "next/navigation";

import { loadDinerMenu } from "@/lib/menu/load";
import { loadSessionBillBySlug } from "@/lib/orders/session-bill";
import { DinerMenu } from "./DinerMenu";

export const dynamic = "force-dynamic";

type Params = { slug: string; tableCode: string };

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
