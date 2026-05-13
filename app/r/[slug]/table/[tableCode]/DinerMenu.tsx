"use client";

// Diner menu v2 — mobile-first orchestration. Owns search query, dietary
// filters, configurator open/edit state. Renders a compact, single-column
// (mobile) or two-column (≥640px) list of items grouped by category, with
// a sticky header, sticky category chip rail, optional search, optional
// dietary filters, and a floating order bar.

import { useMemo, useState } from "react";
import type { Item, Restaurant } from "@/lib/menu/types";
import { CartProvider, type CartLine } from "@/components/menu/CartProvider";
import { LocaleProvider, useLocale } from "@/components/menu/LocaleProvider";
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
import { OrderConfirmation } from "@/components/menu/OrderConfirmation";
import { RestaurantFooter } from "@/components/menu/RestaurantFooter";
import { AcceptingOrdersBanner } from "@/components/menu/AcceptingOrdersBanner";
import { MenuRealtimeRefresher } from "@/components/menu/MenuRealtimeRefresher";
import { RequestCheckButton } from "@/components/menu/RequestCheckButton";
import { useCart } from "@/components/menu/CartProvider";
import { placeOrder } from "@/lib/orders/place";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import type { SessionBill } from "@/lib/orders/session-bill";

type Props = {
  restaurant: Restaurant;
  tableCode: string;
  sessionBill: SessionBill | null;
};

// Build a DOM-safe section id from the category UUID. UUIDs are already
// DOM-safe, but Tailwind/CSS `id=` selectors don't love digits as the first
// char in a few legacy contexts — prefixing with `cat-` is cheap insurance
// and also makes the section ids self-describing in dev tools.
function sectionIdFor(categoryId: string): string {
  return `cat-${categoryId}`;
}

export function DinerMenu({ restaurant, tableCode, sessionBill }: Props) {
  return (
    <LocaleProvider locale={restaurant.locale} currency={restaurant.currency}>
      <CartProvider restaurantId={restaurant.id} tableCode={tableCode}>
        <Inner
          restaurant={restaurant}
          tableCode={tableCode}
          sessionBill={sessionBill}
        />
      </CartProvider>
    </LocaleProvider>
  );
}

// Split out so CartProvider's `useCart` is available inside (the OrderBar
// edit handler needs to grab the line and pass to ItemDetail).
function Inner({
  restaurant,
  tableCode,
  sessionBill,
}: {
  restaurant: Restaurant;
  tableCode: string;
  sessionBill: SessionBill | null;
}) {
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

  // Stable arrays so CategoryChipRail doesn't rebuild its IntersectionObserver
  // on every render. Identity changes only when the actual menu shape does.
  const chips = useMemo(
    () =>
      filteredCategories.map((c) => ({
        id: sectionIdFor(c.id),
        label: c.name,
        visibleCount: c.items.length,
      })),
    [filteredCategories]
  );
  const sectionIds = useMemo(() => chips.map((c) => c.id), [chips]);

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
      <MenuRealtimeRefresher
        restaurantId={restaurant.id}
        initialMenuVersion={restaurant.menuVersion}
      />

      {/* Banner sits above the sticky header so it never overlaps it. Diners
          can still scroll past it; the chip rail + header remain sticky. */}
      {orderingDisabled ? <AcceptingOrdersBanner /> : null}

      <RestaurantHeader
        brandMark={restaurant.brandMark}
        searchOpen={searchOpen}
        onToggleSearch={() => {
          setSearchOpen((x) => !x);
          if (searchOpen) setQuery("");
        }}
        rightSlot={
          <RequestCheckButton
            slug={restaurant.slug}
            tableCode={tableCode}
            taxRateBps={restaurant.taxRateBps}
            serviceChargeBps={restaurant.serviceChargeBps}
            acceptsCard={restaurant.acceptsCard}
            acceptsCash={restaurant.acceptsCash}
            sessionBill={sessionBill}
          />
        }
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

      <main className="max-w-grid mx-auto px-4 sm:px-6 pb-32">
        {restaurant.categories.length === 0 ? (
          <EmptyMenu />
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
                id={sectionIdFor(cat.id)}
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

      <OrderPlacement
        slug={restaurant.slug}
        tableCode={tableCode}
        taxRateBps={restaurant.taxRateBps}
        minOrderBani={restaurant.minOrderBani}
        serviceChargeBps={restaurant.serviceChargeBps}
        orderingDisabled={orderingDisabled}
        onEditLine={openEditor}
      />
    </>
  );
}

// -----------------------------------------------------------------
// OrderPlacement
//
// Lives inside <CartProvider> so it can read the cart and clear it after a
// successful submit. Owns the placeOrder call, the OrderBar pending/error
// state, the OrderConfirmation toast, and the cart reset.
// -----------------------------------------------------------------

function OrderPlacement({
  slug,
  tableCode,
  taxRateBps,
  minOrderBani,
  serviceChargeBps,
  orderingDisabled,
  onEditLine,
}: {
  slug: string;
  tableCode: string;
  taxRateBps: number;
  minOrderBani: number;
  serviceChargeBps: number;
  orderingDisabled: boolean;
  onEditLine: (index: number, line: CartLine) => void;
}) {
  const { items, clear } = useCart();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<{
    itemCount: number;
    totalBani: number;
  } | null>(null);

  const onPlace = () => {
    if (pending) return;
    setError(null);
    const lines = items.map((line) => ({
      itemId: line.itemId,
      quantity: line.quantity,
      choiceIds: line.selections.map((s) => s.choiceId),
    }));
    startTransition(async () => {
      try {
        const result = await placeOrder({ slug, tableCode, lines });
        if (result.ok) {
          setConfirmation({
            itemCount: result.itemCount,
            totalBani: result.totalBani,
          });
          clear();
          // Pull a fresh session bill from the server so the header's "Cere
          // nota" button (and any future BillBar) reflects the new totals.
          router.refresh();
        } else {
          setError(result.message);
        }
      } catch {
        setError("Conexiune slabă. Încearcă din nou.");
      }
    });
  };

  return (
    <>
      {confirmation ? (
        <OrderConfirmation
          itemCount={confirmation.itemCount}
          totalBani={confirmation.totalBani}
          onDismiss={() => setConfirmation(null)}
        />
      ) : null}
      <OrderBar
        disabled={orderingDisabled}
        taxRateBps={taxRateBps}
        minOrderBani={minOrderBani}
        serviceChargeBps={serviceChargeBps}
        onEdit={onEditLine}
        onPlace={onPlace}
        placing={pending}
        errorMessage={error}
      />
    </>
  );
}

function EmptyMenu() {
  const { t } = useLocale();
  return (
    <div className="py-24 px-6 text-center text-ink-muted">
      {t("menu_coming_soon")}
    </div>
  );
}

function EmptyResults({ onClear }: { onClear: () => void }) {
  const { t } = useLocale();
  return (
    <div className="py-24 px-6 text-center text-ink-muted flex flex-col items-center gap-3">
      <span>{t("empty_results")}</span>
      <button
        onClick={onClear}
        className="text-action text-body hover:underline"
      >
        {t("reset_filters")}
      </button>
    </div>
  );
}
