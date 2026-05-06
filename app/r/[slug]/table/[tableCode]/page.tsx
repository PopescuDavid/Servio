import { notFound } from "next/navigation";
import { MOCK_RESTAURANT } from "@/lib/mock-menu";
import { DinerMenu } from "./DinerMenu";

type Params = { slug: string; tableCode: string };

export default function DinerPage({ params }: { params: Params }) {
  const { slug, tableCode } = params;

  // For the skeleton: only the mock restaurant exists. Real lookup +
  // table-session validation lands with the auth/data feature.
  if (slug !== MOCK_RESTAURANT.slug) notFound();

  return <DinerMenu restaurant={MOCK_RESTAURANT} tableCode={tableCode} />;
}
