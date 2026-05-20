// Minimal locale-aware string table for diner-facing UI.
//
// Romanian-first since v1 is for restaurants in Romania. English is a
// fallback for restaurants that configure `locale = 'en-*'` later.

const STRINGS = {
  "ro-RO": {
    order_now: "Comandă",
    add_to_order: "Adaugă în comandă",
    save_changes: "Salvează modificările",
    place_order: "Plasează comanda",
    total: "Total",
    subtotal: "Subtotal",
    vat: "TVA",
    contains: "Conține",
    required: "Obligatoriu",
    sign_in: "Conectare",
    view_bag: "Vezi comanda",
    order_arrow: "Comandă →",
    learn_more: "Detalii",
    menu_coming_soon: "Meniul vine în curând.",
    not_accepting_orders: "Restaurantul nu acceptă comenzi momentan.",
    not_accepting_orders_sub: "Poți răsfoi meniul, dar nu poți plasa comandă.",
    item_one: "%n articol",
    item_other: "%n articole",
    extra: "Extra",
    error_title: "Nu am putut încărca meniul.",
    error_retry: "Reîncearcă",
    pick_an_option: "Alege o opțiune",
    search_placeholder: "Caută în meniu…",
    search_no_results: "Nimic găsit.",
    clear_filters: "Resetează filtrele",
    filter_vegetarian: "Vegetarian",
    filter_vegan: "Vegan",
    filter_gluten_free: "Fără gluten",
    filter_dairy_free: "Fără lactate",
    table_label: "Masa",
    min_order_below: "Minim %m lei pentru a comanda",
    increase: "Adaugă unul",
    decrease: "Scoate unul",
    remove: "Elimină",
    edit: "Modifică",
    your_order: "Comanda ta",
    close: "Închide",
    quantity: "Cantitate",
    add_more: "Mai adaugă",
    open_search: "Caută",
    empty_results: "Nimic găsit.",
    reset_filters: "Resetează filtrele",
    welcome_eyebrow: "Bun venit la",
    hero_subtitle: "Răsfoiește meniul în voie, comandă de la masă și plătește când ești gata.",
    menu_eyebrow: "Meniul",
    filters: "Filtre",
    all_categories: "Toate",
    section_eyebrow: "Categoria",
    popular: "Popular",
    no_results_hint: "Încearcă un alt termen sau resetează filtrele.",
    order_placed: "Comanda plasată",
    allergen_gluten: "Gluten",
    allergen_dairy: "Lactate",
    allergen_eggs: "Ouă",
    allergen_nuts: "Fructe oleaginoase",
    allergen_peanuts: "Arahide",
    allergen_soy: "Soia",
    allergen_fish: "Pește",
    allergen_shellfish: "Crustacee",
    allergen_sesame: "Susan",
    allergen_mustard: "Muștar",
    allergen_celery: "Țelină",
    allergen_sulphites: "Sulfiți",
    allergen_lupin: "Lupin",
    allergen_molluscs: "Moluște",
    // RequestCheckButton (sticky-header "Cere nota" sheet)
    request_check_button: "Cere nota",
    my_check: "Nota mea",
    no_orders_yet: "Nu ai plasat nicio comandă încă.",
    no_orders_yet_hint: "Adaugă produse în coș și apasă „Plasează comanda”.",
    order_number: "Comanda",
    subtotal_excl_vat: "Subtotal (fără TVA)",
    service: "Service",
    paying_with: "Plătești cu",
    pay_with_card: "Card",
    pay_with_cash: "Cash",
    note_optional: "Mențiune (opțional)",
    note_placeholder: "ex. „Două facturi separate”",
    sending: "Se trimite…",
    sent_check: "Trimis ✓",
    place_order_first: "Plasează o comandă mai întâi",
    weak_connection: "Conexiune slabă. Reîncearcă.",
    order_one: "%n comandă",
    order_other: "%n comenzi",
    // Footer
    served_with_care: "Servit cu plăcere",
  },
  "en-US": {
    order_now: "Order now",
    add_to_order: "Add to order",
    save_changes: "Save changes",
    place_order: "Place order",
    total: "Total",
    subtotal: "Subtotal",
    vat: "VAT",
    contains: "Contains",
    required: "Required",
    sign_in: "Sign in",
    view_bag: "View bag",
    order_arrow: "Order →",
    learn_more: "Learn more",
    menu_coming_soon: "Menu coming soon.",
    not_accepting_orders: "We aren't taking orders right now.",
    not_accepting_orders_sub: "You can browse the menu, but ordering is paused.",
    item_one: "%n item",
    item_other: "%n items",
    extra: "Extras",
    error_title: "Couldn't load the menu.",
    error_retry: "Try again",
    pick_an_option: "Pick an option",
    search_placeholder: "Search the menu…",
    search_no_results: "Nothing found.",
    clear_filters: "Clear filters",
    filter_vegetarian: "Vegetarian",
    filter_vegan: "Vegan",
    filter_gluten_free: "Gluten-free",
    filter_dairy_free: "Dairy-free",
    table_label: "Table",
    min_order_below: "Minimum order %m lei",
    increase: "Add one",
    decrease: "Remove one",
    remove: "Remove",
    edit: "Edit",
    your_order: "Your order",
    close: "Close",
    quantity: "Quantity",
    add_more: "Add more",
    open_search: "Search",
    empty_results: "Nothing found.",
    reset_filters: "Clear filters",
    welcome_eyebrow: "Welcome to",
    hero_subtitle: "Browse the menu, order from your table and pay whenever you're ready.",
    menu_eyebrow: "The menu",
    filters: "Filters",
    all_categories: "All",
    section_eyebrow: "Section",
    popular: "Popular",
    no_results_hint: "Try a different term or clear the filters.",
    order_placed: "Order placed",
    allergen_gluten: "Gluten",
    allergen_dairy: "Dairy",
    allergen_eggs: "Eggs",
    allergen_nuts: "Tree nuts",
    allergen_peanuts: "Peanuts",
    allergen_soy: "Soy",
    allergen_fish: "Fish",
    allergen_shellfish: "Shellfish",
    allergen_sesame: "Sesame",
    allergen_mustard: "Mustard",
    allergen_celery: "Celery",
    allergen_sulphites: "Sulphites",
    allergen_lupin: "Lupin",
    allergen_molluscs: "Molluscs",
    // RequestCheckButton
    request_check_button: "Request bill",
    my_check: "My bill",
    no_orders_yet: "You haven't placed any orders yet.",
    no_orders_yet_hint: "Add items to your cart and tap “Place order”.",
    order_number: "Order",
    subtotal_excl_vat: "Subtotal (excl. VAT)",
    service: "Service",
    paying_with: "Paying with",
    pay_with_card: "Card",
    pay_with_cash: "Cash",
    note_optional: "Note (optional)",
    note_placeholder: "e.g. “Two separate bills”",
    sending: "Sending…",
    sent_check: "Sent ✓",
    place_order_first: "Place an order first",
    weak_connection: "Weak connection. Try again.",
    order_one: "%n order",
    order_other: "%n orders",
    // Footer
    served_with_care: "Served with care",
  },
} as const;

type AllKeys = keyof (typeof STRINGS)["ro-RO"];
export type StringKey = Exclude<AllKeys, `${string}_one` | `${string}_other`>;
// Plural roots declared explicitly. Add new ones when introducing
// a `<key>_one` / `<key>_other` pair to STRINGS.
export type PluralKey = "item" | "order";

type LocaleKey = keyof typeof STRINGS;

function resolveLocale(locale: string): LocaleKey {
  if (locale in STRINGS) return locale as LocaleKey;
  const lang = locale.split("-")[0];
  for (const k of Object.keys(STRINGS) as LocaleKey[]) {
    if (k.startsWith(lang + "-")) return k;
  }
  return "en-US";
}

type Vars = { n?: number; m?: string };

export interface Translator {
  (key: StringKey, vars?: Vars): string;
  (key: PluralKey, vars: { n: number; m?: string }): string;
}

export function translator(locale: string): Translator {
  const table = STRINGS[resolveLocale(locale)];
  const fallback = STRINGS["en-US"];

  const fn = (key: string, vars?: Vars): string => {
    let raw: string;
    if (vars && typeof vars.n === "number") {
      const k = (vars.n === 1 ? `${key}_one` : `${key}_other`) as AllKeys;
      raw =
        (table as Record<string, string>)[k] ??
        (fallback as Record<string, string>)[k] ??
        key;
    } else {
      raw =
        (table as Record<string, string>)[key] ??
        (fallback as Record<string, string>)[key] ??
        key;
    }
    if (vars) {
      if (typeof vars.n === "number") raw = raw.replace("%n", String(vars.n));
      if (typeof vars.m === "string") raw = raw.replace("%m", vars.m);
    }
    return raw;
  };

  return fn as Translator;
}
