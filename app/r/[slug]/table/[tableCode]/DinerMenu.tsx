"use client";

// Diner menu v2 — mobile-first orchestration. Owns search query, dietary
// filters, configurator open/edit state. Renders a compact, single-column
// (mobile) or two-column (≥640px) list of items grouped by category, with
// a sticky header, sticky category chip rail, optional search, optional
// dietary filters, and a floating order bar.

import { useMemo, useState } from "react";
import type { Item, Restaurant } from "@/lib/menu/types";
import { CartProvider, type CartLine } from "@/components/menu/CartProvider";
import { LocaleProvider } from "@/components/menu/LocaleProvider";
import { RestaurantHeader } from "@/components/menu/RestaurantHeader";
import { CategoryChipRail } from "@/components/menu/CategoryChipRail";
import { SearchInput, normalizeForSearch } from "@/components/menu/SearchInput";
import {
  DietaryFilters,
  FILTER_PREDICATES,
  type DietaryFilter,
} from "@/components/menu/DietaryFilters";
import { ItemRow } from "@/components/menu/ItemRow";
import { ItemDetail } from "@/components/menu/ItemDetail";
import { OrderBar } from "@/components/menu/OrderBar";
import { RestaurantFooter } from "@/components/menu/RestaurantFooter";
import { AcceptingOrdersBanner } from "@/components/menu/AcceptingOrdersBanner";

type Props = {
  restaurant: Restaurant;
  tableCode: string;
};

function slugify(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function DinerMenu({ restaurant, tableCode }: Props) {
  return (
    <LocaleProvider locale={restaurant.locale} currency={restaurant.currency}>
      <CartProvider restaurantId={restaurant.id} tableCode={tableCode}>
        <Inner restaurant={restaurant} tableCode={tableCode} />
      </CartProvider>
    </LocaleProvider>
  );
}

// Split out so CartProvider's `useCart` is available inside (the OrderBar
// edit handler needs to grab the line and pass to ItemDetail).
function Inner({ restaurant, tableCode }: Props) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<DietaryFilter[]>([]);
  const [selectedItem, setSelectedItem] = useState<Item | null>(null);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editingLine, setEditingLine] = useState<CartLine | null>(null);

  const orderingDisabled = !restaurant.isAcceptingOrders;
  const normalizedQuery = query.trim() ? normalizeForSearch(query) : null;

  // Precompute filtered items per category.
  const filteredCategories = useMemo(() => {
    return restaurant.categories.map((cat) => {
      const filteredItems = cat.items.filter((item) => {
        if (normalizedQuery) {
          const haystack = [item.name, item.description, item.tag ?? ""]
            .map(normalizeForSearch)
            .join(" ");
          if (!haystack.includes(normalizedQuery)) return false;
        }
        if (filters.length > 0) {
          if (!filters.some((f) => FILTER_PREDICATES[f](item))) return false;
        }
        return true;
      });
      return { ...cat, items: filteredItems };
    });
  }, [restaurant.categories, normalizedQuery, filters]);

  const allItems = useMemo(
    () => restaurant.categories.flatMap((c) => c.items),
    [restaurant.categories]
  );

  const chips = filteredCategories.map((c) => ({
    id: slugify(c.name),
    label: c.name,
    visibleCount: c.items.length,
  }));
  const sectionIds = chips.map((c) => c.id);

  const totalVisible = filteredCategories.reduce(
    (acc, c) => acc + c.items.length,
    0
  );

  const toggleFilter = (f: DietaryFilter) =>
    setFilters((xs) => (xs.includes(f) ? xs.filter((x) => x !== f) : [...xs, f]));

  const openConfigurator = (item: Item) => {
    setSelectedItem(item);
    setEditingIndex(null);
    setEditingLine(null);
  };

  const openEditor = (index: number, line: CartLine) => {
    const item = allItems.find((x) => x.id === line.itemId);
    if (!item) return;
    setSelectedItem(item);
    setEditingIndex(index);
    setEditingLine(line);
  };

  const closeConfigurator = () => {
    setSelectedItem(null);
    setEditingIndex(null);
    setEditingLine(null);
  };

  return (
    <>
      <RestaurantHeader
        brandMark={restaurant.brandMark}
        tableCode={tableCode}
        searchOpen={searchOpen}
        onToggleSearch={() => {
          setSearchOpen((x) => !x);
          if (searchOpen) setQuery("");
        }}
      />

      <CategoryChipRail chips={chips} sectionIds={sectionIds} />

      {searchOpen ? (
        <SearchInput
          value={query}
          onChange={setQuery}
          onClose={() => {
            setSearchOpen(false);
            setQuery("");
          }}
        />
      ) : null}

      <DietaryFilters
        active={filters}
        onToggle={toggleFilter}
        allItems={allItems}
      />

      {orderingDisabled ? <AcceptingOrdersBanner /> : null}

      <main className="max-w-grid mx-auto px-4 sm:px-6 pb-32">
        {restaurant.categories.length === 0 ? (
          <EmptyMenu locale={restaurant.locale} />
        ) : totalVisible === 0 ? (
          <EmptyResults
            onClear={() => {
              setQuery("");
              setFilters([]);
              setSearchOpen(false);
            }}
          />
        ) : (
          filteredCategories.map((cat) =>
            cat.items.length === 0 ? null : (
              <section
                key={cat.id}
                id={slugify(cat.name)}
                style={{ scrollMarginTop: "120px" }}
                className="pt-6 sm:pt-8"
              >
                <div className="mb-1">
                  <h2 className="text-display-md text-ink font-semibold">
                    {cat.name}
                  </h2>
                  {cat.tagline ? (
                    <p className="text-caption text-ink-muted mt-0.5">
                      {cat.tagline}
                    </p>
                  ) : null}
                </div>
                <ul className="divide-y divide-hairline sm:grid sm:grid-cols-2 sm:divide-y-0 sm:gap-x-8">
                  {cat.items.map((item) => (
                    <li
                      key={item.id}
                      className="sm:border-b sm:border-hairline last:sm:border-b-0"
                    >
                      <ItemRow item={item} onOpen={openConfigurator} />
                    </li>
                  ))}
                </ul>
              </section>
            )
          )
        )}
      </main>

      <RestaurantFooter
        restaurantName={restaurant.name}
        supportEmail={restaurant.supportEmail}
        supportPhone={restaurant.supportPhone}
        address={restaurant.address}
        city={restaurant.city}
      />

      <ItemDetail
        key={
          selectedItem
            ? `${selectedItem.id}::${editingIndex ?? "new"}`
            : "none"
        }
        item={selectedItem}
        editingIndex={editingIndex}
        initialLine={editingLine}
        onClose={closeConfigurator}
      />

      <OrderBar
        disabled={orderingDisabled}
        taxRateBps={restaurant.taxRateBps}
        minOrderBani={restaurant.minOrderBani}
        serviceChargeBps={restaurant.serviceChargeBps}
        onEdit={openEditor}
      />
    </>
  );
}

function EmptyMenu({ locale }: { locale: string }) {
  const msg = locale.startsWith("ro")
    ? "Meniul vine în curând."
    : "Menu coming soon.";
  return <div className="py-24 px-6 text-center text-ink-muted">{msg}</div>;
}

function EmptyResults({ onClear }: { onClear: () => void }) {
  return (
    <div className="py-24 px-6 text-center text-ink-muted flex flex-col items-center gap-3">
      <span>Nimic găsit.</span>
      <button
        onClick={onClear}
        className="text-action text-body hover:underline"
      >
        Resetează filtrele
      </button>
    </div>
  );
}
