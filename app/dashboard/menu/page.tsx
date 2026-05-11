import Link from "next/link";
import { redirect } from "next/navigation";

import { AvailabilityToggle } from "@/components/dashboard/AvailabilityToggle";
import { getActiveMembership } from "@/lib/auth/current";
import { listMenu } from "@/lib/dashboard/menu";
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

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-caption text-ink-muted uppercase tracking-wider">
            Meniu
          </p>
          <h2 className="mt-1">Produse</h2>
          <p className="text-caption text-ink-muted mt-1">
            {totalItems} produse în {categories.length} categorii
          </p>
        </div>
        <Link
          href="/dashboard/menu/new"
          className="inline-flex items-center gap-2 bg-ink text-white text-caption font-medium px-4 h-10 rounded-pill hover:bg-ink/90"
        >
          + Adaugă produs
        </Link>
      </header>

      {categories.length === 0 ? (
        <div className="bg-canvas border border-hairline rounded-md p-6 text-ink-80">
          Acest restaurant nu are încă nicio categorie. Adaugă o categorie din
          baza de date înainte de a crea produse.
        </div>
      ) : null}

      <div className="flex flex-col gap-8">
        {categories.map((cat) => (
          <section key={cat.id}>
            <h3 className="text-tagline font-display font-semibold mb-3">
              {cat.name}
              <span className="text-caption text-ink-muted ml-2 font-normal">
                {cat.items.length} produse
              </span>
            </h3>

            {cat.items.length === 0 ? (
              <p className="text-caption text-ink-muted italic">
                Nicio intrare în această categorie.
              </p>
            ) : (
              <ul className="flex flex-col bg-canvas border border-hairline rounded-md divide-y divide-divider">
                {cat.items.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center gap-4 px-4 sm:px-5 py-3 min-w-0"
                  >
                    <div className="flex-1 min-w-0">
                      <Link
                        href={`/dashboard/menu/${item.id}`}
                        className="text-body text-ink truncate block hover:underline"
                      >
                        {item.name}
                      </Link>
                      <p className="text-fine text-ink-muted truncate">
                        {item.description || "Fără descriere"}
                      </p>
                    </div>

                    <div className="hidden sm:flex flex-col items-end shrink-0 w-24">
                      <span className="text-caption font-semibold tabular-nums">
                        {formatBani(item.priceBani, currency, locale)}
                      </span>
                      {item.costBani != null ? (
                        <span className="text-fine text-ink-muted tabular-nums">
                          cost: {formatBani(item.costBani, currency, locale)}
                        </span>
                      ) : (
                        <span className="text-fine text-ink-muted">
                          cost: —
                        </span>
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
                      className="hidden sm:inline text-caption text-action hover:underline shrink-0"
                    >
                      Editează
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
