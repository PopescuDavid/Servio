import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { DeleteItemButton } from "@/components/dashboard/DeleteItemButton";
import { ItemImageUploader } from "@/components/dashboard/ItemImageUploader";
import { MenuItemForm } from "@/components/dashboard/MenuItemForm";
import { getActiveMembership } from "@/lib/auth/current";
import { updateItem } from "@/lib/dashboard/actions";
import {
  getItemById,
  listCategoriesForRestaurant,
} from "@/lib/dashboard/menu";

export const dynamic = "force-dynamic";

const WRITE_ROLES = new Set(["owner", "manager"]);

export default async function EditItemPage({
  params,
}: {
  params: { id: string };
}) {
  const active = await getActiveMembership();
  if (!active) redirect("/dashboard/no-access");
  if (!WRITE_ROLES.has(active.role)) redirect("/dashboard");

  const [item, categories] = await Promise.all([
    getItemById(active.restaurant_id, params.id),
    listCategoriesForRestaurant(active.restaurant_id),
  ]);

  if (!item) notFound();

  return (
    <div className="flex flex-col gap-6">
      <nav>
        <Link
          href="/dashboard/menu"
          className="inline-flex items-center gap-2 h-10 px-4 rounded-pill border border-hairline bg-canvas text-ink text-caption font-medium no-underline hover:bg-parchment active:scale-[0.97] transition-colors"
        >
          <ArrowLeft size={16} strokeWidth={2} />
          Înapoi la meniu
        </Link>
      </nav>
      <header>
        <p className="text-caption text-ink-muted uppercase tracking-wider">
          Editează produs
        </p>
        <h2 className="mt-1">{item.name}</h2>
      </header>
      <MenuItemForm
        mode="edit"
        categories={categories}
        action={updateItem}
        item={item}
      />

      <section className="pt-6 mt-4 border-t border-hairline flex flex-col gap-3">
        <h3 className="text-tagline font-display font-semibold">Imagine</h3>
        <ItemImageUploader
          itemId={item.id}
          itemName={item.name}
          imageUrl={item.imageUrl}
        />
      </section>

      <div className="pt-6 mt-4 border-t border-hairline">
        <DeleteItemButton id={item.id} name={item.name} />
        <p className="text-fine text-ink-muted mt-2">
          Ștergerea elimină produsul din meniu, dar nu modifică istoricul
          comenzilor deja plasate.
        </p>
      </div>
    </div>
  );
}
