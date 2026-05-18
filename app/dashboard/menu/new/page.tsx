import Link from "next/link";
import { redirect } from "next/navigation";

import { MenuItemForm } from "@/components/dashboard/MenuItemForm";
import { getActiveMembership } from "@/lib/auth/current";
import { createItem } from "@/lib/dashboard/actions";
import { listCategoriesForRestaurant } from "@/lib/dashboard/menu";

export const dynamic = "force-dynamic";

const WRITE_ROLES = new Set(["owner", "manager"]);

export default async function NewItemPage() {
  const active = await getActiveMembership();
  if (!active) redirect("/dashboard/no-access");
  if (!WRITE_ROLES.has(active.role)) redirect("/dashboard");

  const categories = await listCategoriesForRestaurant(active.restaurant_id);
  // Without any category, the form has nothing to bind to. Bounce back to
  // /dashboard/menu where the empty-state CTA prompts adding the first one.
  if (categories.length === 0) redirect("/dashboard/menu");

  return (
    <div className="flex flex-col gap-6">
      <nav className="text-caption text-ink-muted">
        <Link href="/dashboard/menu" className="hover:underline">
          ← Înapoi la meniu
        </Link>
      </nav>
      <header>
        <p className="text-caption text-ink-muted uppercase tracking-wider">
          Adaugă produs
        </p>
        <h2 className="mt-1">Produs nou</h2>
      </header>
      <MenuItemForm
        mode="create"
        categories={categories}
        action={createItem}
      />
    </div>
  );
}
