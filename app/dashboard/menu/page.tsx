import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronRight, Plus } from "lucide-react";

import { AvailabilityToggle } from "@/components/dashboard/AvailabilityToggle";
import { AddCategoryButton } from "@/components/dashboard/CategorySection";
import { CategoryList } from "@/components/dashboard/CategoryList";
import { getActiveMembership } from "@/lib/auth/current";
import { listMenu, type MenuItemRow } from "@/lib/dashboard/menu";
import { formatBani } from "@/lib/menu/format";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const WRITE_ROLES = new Set(["owner", "manager"]);

export default async function MenuListPage() {
  const active = await getActiveMembership();
  if (!active) redirect("/dashboard/no-access");
  if (!WRITE_ROLES.has(active.role)) redirect("/dashboard");

  const supabase = createClient();
  const { data: rest } = await supabase
    .from("restaurants")
    .select("currency, locale")
    .eq("id", active.restaurant_id)
    .maybeSingle();
  const currency = rest?.currency ?? "ron";
  const locale = rest?.locale ?? "ro-RO";

  const categories = await listMenu(active.restaurant_id);
  const totalItems = categories.reduce((s, c) => s + c.items.length, 0);
  const hasCategories = categories.length > 0;

  // Pre-render each category's body server-side and hand it to the client
  // CategoryList as a stable ReactNode. Reordering the parent then moves
  // the already-rendered DOM instead of remounting it — images and toggle
  // states survive the swap, no flash.
  const sections = categories.map((cat) => ({
    id: cat.id,
    name: cat.name,
    tagline: cat.tagline,
    nameEn: cat.nameEn,
    taglineEn: cat.taglineEn,
    itemCount: cat.items.length,
    content:
      cat.items.length === 0 ? (
        <p className="text-caption text-ink-muted italic">
          Nicio intrare în această categorie încă.
          <Link
            href="/dashboard/menu/new"
            className="ml-2 text-action hover:underline"
          >
            Adaugă primul produs →
          </Link>
        </p>
      ) : (
        <ItemsList items={cat.items} currency={currency} locale={locale} />
      ),
  }));

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-caption text-ink-muted uppercase tracking-wider">
            Meniu
          </p>
          <h2 className="mt-1">Produse</h2>
          <p className="text-caption text-ink-muted mt-1">
            {totalItems} {totalItems === 1 ? "produs" : "produse"} în{" "}
            {categories.length}{" "}
            {categories.length === 1 ? "categorie" : "categorii"}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <AddCategoryButton variant="ghost" />
          {hasCategories ? (
            <Link
              href="/dashboard/menu/new"
              className="inline-flex items-center gap-1.5 bg-ink text-white text-caption font-medium px-4 h-10 rounded-pill hover:bg-ink/90"
            >
              <Plus size={16} strokeWidth={2} />
              Adaugă produs
            </Link>
          ) : null}
        </div>
      </header>

      {!hasCategories ? (
        <EmptyState />
      ) : (
        <>
          <CategoryList sections={sections} />
          {/* Repeat the "add category" trigger at the bottom — on long
              menus the top button scrolls out of reach and owners would
              otherwise have to scroll back up. */}
          <div className="flex justify-center pt-2">
            <AddCategoryButton variant="ghost" />
          </div>
        </>
      )}
    </div>
  );
}

function ItemsList({
  items,
  currency,
  locale,
}: {
  items: MenuItemRow[];
  currency: string;
  locale: string;
}) {
  return (
    <ul className="flex flex-col bg-canvas border border-hairline rounded-md divide-y divide-divider">
      {items.map((item) => (
        <li
          key={item.id}
          className="flex items-center gap-3 sm:gap-4 px-3 sm:px-5 py-3 min-w-0"
        >
          <Link
            href={`/dashboard/menu/${item.id}`}
            className="flex-1 min-w-0 -my-1 py-1 group flex items-center gap-3"
          >
            <div className="flex-1 min-w-0">
              <span className="text-body text-ink truncate block group-hover:underline">
                {item.name}
              </span>
              <span className="text-fine text-ink-muted truncate block">
                {item.description || "Fără descriere"}
              </span>
              {/* Mobile-only price line — desktop has its own column on the
                  right. Without this, owners on phones couldn't see prices
                  at a glance. */}
              <span className="sm:hidden text-caption font-semibold text-ink tabular-nums mt-0.5 block">
                {formatBani(item.priceBani, currency, locale)}
                {item.costBani != null ? (
                  <span className="text-fine text-ink-muted font-normal ml-2">
                    cost {formatBani(item.costBani, currency, locale)}
                  </span>
                ) : null}
              </span>
            </div>
          </Link>

          <div className="hidden sm:flex flex-col items-end shrink-0 w-24">
            <span className="text-caption font-semibold tabular-nums">
              {formatBani(item.priceBani, currency, locale)}
            </span>
            {item.costBani != null ? (
              <span className="text-fine text-ink-muted tabular-nums">
                cost: {formatBani(item.costBani, currency, locale)}
              </span>
            ) : (
              <span className="text-fine text-ink-muted">cost: —</span>
            )}
          </div>

          <div className="shrink-0">
            <AvailabilityToggle
              id={item.id}
              isAvailable={item.isAvailable}
            />
          </div>

          <Link
            href={`/dashboard/menu/${item.id}`}
            aria-label={`Editează ${item.name}`}
            className="shrink-0 inline-flex items-center justify-center h-9 sm:px-4 px-2 rounded-pill border border-action/30 bg-action/5 text-action text-caption font-semibold no-underline hover:bg-action/10 hover:border-action/50 active:scale-[0.97] transition-colors gap-0.5"
          >
            <span className="hidden sm:inline">Editează</span>
            <ChevronRight
              size={18}
              strokeWidth={1.75}
              className="sm:hidden text-action"
            />
          </Link>
        </li>
      ))}
    </ul>
  );
}

// Empty state shown when a fresh restaurant opens /dashboard/menu before
// adding any category. Replaces the prior "create from SQL" copy that was
// blocking onboarding.
function EmptyState() {
  return (
    <div className="bg-canvas border border-dashed border-hairline rounded-lg p-8 sm:p-10 text-center flex flex-col items-center gap-3">
      <h3 className="text-tagline font-display font-semibold">
        Începe prin a adăuga o categorie
      </h3>
      <p className="text-body text-ink-80 max-w-md">
        Categoriile sunt secțiunile meniului tău — ex.{" "}
        <span className="italic">Aperitive</span>,{" "}
        <span className="italic">Feluri principale</span>,{" "}
        <span className="italic">Băuturi</span>. După prima categorie poți
        începe să adaugi produse.
      </p>
      <div className="mt-2">
        <AddCategoryButton variant="primary" />
      </div>
    </div>
  );
}
