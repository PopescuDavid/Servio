"use client";

import { useState } from "react";
import type { MenuItem, Restaurant } from "@/lib/mock-menu";
import { CartProvider } from "@/components/menu/CartProvider";
import { GlobalNav } from "@/components/menu/GlobalNav";
import { SubNav } from "@/components/menu/SubNav";
import { MenuTile } from "@/components/menu/MenuTile";
import { ItemCard } from "@/components/menu/ItemCard";
import { ItemDetail } from "@/components/menu/ItemDetail";
import { OrderBar } from "@/components/menu/OrderBar";
import { Footer } from "@/components/menu/Footer";

export function DinerMenu({ restaurant, tableCode }: { restaurant: Restaurant; tableCode: string }) {
  const [activeCategory, setActiveCategory] = useState<string>(restaurant.categories[0].name);
  const [selected, setSelected] = useState<MenuItem | null>(null);

  return (
    <CartProvider>
      <GlobalNav brandMark={restaurant.brandMark} links={restaurant.navLinks} />

      <main id="top" className="pt-nav">
        <SubNav
          category={`Table ${tableCode}`}
          links={restaurant.navLinks}
          activeLink={activeCategory}
          onLinkClick={setActiveCategory}
        />

        {restaurant.categories.map((cat) => (
          <section key={cat.id} id={cat.id}>
            <MenuTile
              theme={cat.theme}
              headline={cat.name}
              tagline={cat.tagline}
              imgColors={cat.heroImgColors}
              onOrder={() => setSelected(cat.items[0])}
            />
            <div
              className={
                cat.theme === "parchment" ? "bg-parchment" : cat.theme === "dark" ? "bg-tile-2" : "bg-canvas"
              }
            >
              <div className="max-w-grid mx-auto grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6 px-10 pb-section">
                {cat.items.map((item) => (
                  <ItemCard key={item.id} item={item} onSelect={setSelected} />
                ))}
              </div>
            </div>
          </section>
        ))}

        <Footer restaurantName={restaurant.name} />
      </main>

      <ItemDetail item={selected} onClose={() => setSelected(null)} />
      <OrderBar />
    </CartProvider>
  );
}
