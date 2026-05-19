// UI-shaped types for the diner menu.
//
// These are intentionally decoupled from the raw DB row shape (snake_case,
// nullable everything) so the React components stay clean. Mapping from
// `public_*` views to these shapes happens in `loadDinerMenu`.

import type { Database } from "@/lib/database.types";

export type TileTheme = Database["public"]["Enums"]["tile_theme"];
export type OptionKind = Database["public"]["Enums"]["option_kind"];
export type SessionMode = Database["public"]["Enums"]["session_mode"];

export type ItemOptionChoice = {
  id: string;
  label: string;
  priceDeltaBani: number;
  isDefault: boolean;
};

export type ItemOption = {
  id: string;
  name: string;
  kind: OptionKind;
  isRequired: boolean;
  choices: ItemOptionChoice[];
};

export type Item = {
  id: string;
  categoryId: string;
  name: string;
  description: string;
  priceBani: number;
  tag: string | null;
  imageUrl: string | null;
  imgColors: [string, string];
  allergens: string[];
  // Portion: an item is either food (grams) or drink (ml). DB CHECK forbids
  // both being set, so the UI never has to disambiguate.
  weightGrams: number | null;
  volumeMl: number | null;
  options: ItemOption[];
};

export type Category = {
  id: string;
  name: string;
  tagline: string;
  theme: TileTheme;
  heroImgColors: [string, string];
  imageUrl: string | null;
  items: Item[];
};

export type Restaurant = {
  id: string;
  slug: string;
  name: string;
  brandMark: string;
  // Public URL of the uploaded restaurant logo, or null when the owner
  // hasn't uploaded one. The header falls back to the single-letter
  // brandMark in that case so the diner UI never shows a broken image.
  logoUrl: string | null;
  currency: string;
  locale: string;
  sessionMode: SessionMode;
  isAcceptingOrders: boolean;
  taxRateBps: number;
  minOrderBani: number;
  serviceChargeBps: number;
  acceptsCard: boolean;
  acceptsCash: boolean;
  supportEmail: string | null;
  supportPhone: string | null;
  address: string | null;
  city: string | null;
  // Monotonic counter bumped by DB triggers on every menu mutation. The
  // diner client uses this as a realtime "did the menu change?" signal.
  menuVersion: number;
  categories: Category[];
};
