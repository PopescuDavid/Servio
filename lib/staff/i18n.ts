// Staff-side string table for the waiter / floor view.
//
// Mirrors `lib/menu/i18n.ts` in shape: Romanian first since the v1
// staff is Romanian, English overlay so a foreign chelner can flip
// the same RO/EN toggle the diner sees. The locale comes from the
// `staff_locale` cookie (path `/dashboard/`) and is resolved on the
// server in the floor page, then threaded into client components as
// a plain `locale` prop.
//
// Scope: every dashboard surface where staff act on diner activity —
// floor (chelner), kitchen, bar — plus the push payloads fanned out
// to their devices. The dashboard top-bar reads from this table too.

const STRINGS = {
  "ro-RO": {
    // Page header
    floor_eyebrow: "Sala",
    // Notification feed
    requests_active: "Cereri active",
    none_active_title: "Nicio cerere activă. Totul e sub control.",
    none_active_hint: "Vei primi notificare aici și pe telefon când o masă cere ceva.",
    none_active_with_claimed_one: "%n comandă preluată de alți chelneri.",
    none_active_with_claimed_other: "%n comenzi preluate de alți chelneri.",
    claimed_by_others_suffix_one: "preluată de alt chelner",
    claimed_by_others_suffix_other: "preluate de alți chelneri",
    table: "Masa",
    new_order: "Comandă nouă",
    request_check: "Cere nota",
    item_count_one: "%n articol",
    item_count_other: "%n articole",
    payment_card: "card",
    payment_cash: "cash",
    claimed_by_me: "Preluat de tine",
    claimed_by_short: "Preluat de #%m",
    error_generic: "Eroare. Încearcă din nou.",
    take_action: "Preiau",
    hide_details: "Ascunde detalii",
    see_order: "Vezi comanda",
    payment_settled: "Plată finalizată",
    // Station group titles
    station_bar: "Bar",
    station_kitchen: "Bucătărie",
    drinks_first_food_after: "Bauturile întâi, apoi mâncarea.",
    // Station pill states
    station_ready_label: "%m gata",
    station_ready_hint: "apasă după ce servești",
    station_take_drinks_label: "Apasă · %m",
    station_take_drinks_hint: "când iei băuturile",
    station_pickup_hint: "de ridicat",
    station_preparing_hint: "pregătește",
    // Table tile + section heading
    floor_plan: "Plan de sală",
    no_tables_configured: "Nu există încă mese configurate.",
    seats_short: "%n",
    order_count_one: "%n comandă",
    order_count_other: "%n comenzi",
    // Action sheet
    close_aria: "Închide",
    session_no_orders: "Sesiune deschisă, fără comenzi încă",
    table_empty: "Masă goală",
    no_active_session: "Masa nu are sesiune activă. Diner-ul scanează QR-ul ca să comande.",
    confirm_payment: "Confirmă plata",
    release_table: "Eliberează masa (fără plată)",
    payment_after_first_order: "Confirmarea plății devine disponibilă după prima comandă.",
    cannot_close_unserved_prefix: "Nu poți închide masa încă:",
    cannot_close_unserved_suffix: ". Marchează totul „servit\" întâi.",
    unserved_ready_one: "%n articol de ridicat de la pass",
    unserved_ready_other: "%n articole de ridicat de la pass",
    unserved_preparing_one: "%n articol încă în pregătire",
    unserved_preparing_other: "%n articole încă în pregătire",
    checking_orders: "Se verifică starea comenzilor…",
    check_orders_failed: "Nu am putut verifica starea comenzilor. Reîncearcă.",
    confirm_settle_question:
      "Confirmi că nota de %m lei a fost plătită? Comenzile devin „plătite\" și masa se închide.",
    confirm_abandon_question:
      "Eliberezi masa fără să încasezi? Comenzile devin „anulate\" — folosește asta doar dacă grupul a plecat fără să plătească.",
    back: "Înapoi",
    confirm: "Confirm",
    processing: "Se procesează…",
    // Bill panel
    bill_loading: "Se încarcă detaliile…",
    bill_error: "Nu am putut încărca detaliile mesei. Încearcă să închizi și să redeschizi.",
    bill_section_title: "Detalii comandă",
    order_label: "Comanda",
    bill_subtotal: "Subtotal",
    bill_vat: "TVA",
    bill_service: "Service",
    bill_total: "Total",
    bill_orders_one: "%n comandă",
    bill_orders_other: "%n comenzi",
    bill_items_one: "%n articol",
    bill_items_other: "%n articole",
    // Item status badges
    item_status_preparing: "în pregătire",
    item_status_ready: "de ridicat",
    // Order status pills
    order_status_pending_payment: "în așteptare",
    order_status_paid: "plătită",
    order_status_preparing: "se pregătește",
    order_status_ready: "gata",
    order_status_served: "servit",
    // PushSetup widget
    push_checking: "verifică notificările…",
    push_unsupported: "push indisponibil",
    push_unsupported_title: "Acest browser nu suportă notificări push.",
    push_blocked: "notificări blocate",
    push_blocked_title: "Permisiunea pentru notificări este blocată în browser.",
    push_active: "Notificări active",
    push_active_title: "Dezactivează notificările pe acest dispozitiv",
    push_configuring: "se configurează…",
    push_enable: "Activează push",
    push_not_configured: "Notificările push nu sunt configurate pe server. Contactați administratorul.",
    // Language toggle
    language_aria: "Limbă",
    // Dashboard top-bar (visible on every /dashboard/* page). The
    // `staff_locale` cookie is scoped to `/dashboard/` so a waiter who
    // flips to EN on the floor keeps EN everywhere else they navigate.
    nav_summary: "Sumar",
    nav_floor: "Sala",
    nav_kitchen: "Bucătărie",
    nav_bar: "Bar",
    nav_menu: "Meniu",
    nav_settings: "Setări",
    nav_role_owner: "Proprietar",
    nav_role_manager: "Manager",
    nav_role_waiter: "Ospătar",
    nav_role_kitchen: "Bucătărie",
    nav_role_bar: "Bar",
    nav_signed_in_as: "Conectat ca",
    nav_sign_out: "Ieși din cont",
    nav_restaurant: "Restaurant",
    nav_role: "Rol",
    nav_active_restaurant: "Restaurant activ",
    nav_account_menu: "Meniu cont",
    nav_open_menu: "Deschide meniul",
    nav_close_menu: "Închide meniul",
    nav_main_nav: "Navigare principală",
    // Push notifications (rendered server-side when fanning out to the
    // chelner's device). Plural forms use the same %n / %m placeholders
    // as the rest of the table.
    push_check_title: "Masa %m cere nota",
    push_new_order_title: "Masa %m · Comandă nouă",
    push_station_ready_title: "Masa %m · %s GATA",
    push_items_total_one: "%n articol · %m lei",
    push_items_total_other: "%n articole · %m lei",
    push_items_ready_one: "%n articol · gata de servit",
    push_items_ready_other: "%n articole · gata de servit",
    push_order_count_one: "%n comandă",
    push_order_count_other: "%n comenzi",
    // Kitchen / Bar prep board (shared component KitchenLive).
    kds_prep_eyebrow: "Prep",
    kds_station_kitchen: "Bucătărie",
    kds_station_bar: "Bar",
    kds_active_orders_one: "%n comandă activă",
    kds_active_orders_other: "%n comenzi active",
    kds_none_active_title: "Nicio comandă activă. Totul e gata.",
    kds_none_active_hint:
      "Vei vedea aici fiecare comandă plasată de o masă, cu tot ce trebuie pregătit la %m.",
    kds_note_label: "Notă:",
    kds_ready_button: "GATA",
    kds_sending: "Trimit…",
    kds_items_count_one: "%n articol",
    kds_items_count_other: "%n articole",
    bar_no_staff_title: "Acest restaurant nu are barman dedicat.",
    bar_no_staff_hint:
      "Băuturile sunt servite de ospătar — comenzile pentru bar apar pe ecranul „Sala\", iar ospătarul le închide direct de acolo.",
  },
  "en-US": {
    floor_eyebrow: "Floor",
    requests_active: "Active requests",
    none_active_title: "No active requests. You're all caught up.",
    none_active_hint: "You'll get a notification here and on your phone when a table needs you.",
    none_active_with_claimed_one: "%n order claimed by another waiter.",
    none_active_with_claimed_other: "%n orders claimed by other waiters.",
    claimed_by_others_suffix_one: "claimed by another waiter",
    claimed_by_others_suffix_other: "claimed by other waiters",
    table: "Table",
    new_order: "New order",
    request_check: "Bill requested",
    item_count_one: "%n item",
    item_count_other: "%n items",
    payment_card: "card",
    payment_cash: "cash",
    claimed_by_me: "Claimed by you",
    claimed_by_short: "Claimed by #%m",
    error_generic: "Error. Try again.",
    take_action: "Take it",
    hide_details: "Hide details",
    see_order: "View order",
    payment_settled: "Payment settled",
    station_bar: "Bar",
    station_kitchen: "Kitchen",
    drinks_first_food_after: "Drinks first, food after.",
    station_ready_label: "%m ready",
    station_ready_hint: "tap after you serve it",
    station_take_drinks_label: "Tap · %m",
    station_take_drinks_hint: "when you grab the drinks",
    station_pickup_hint: "to pick up",
    station_preparing_hint: "preparing",
    floor_plan: "Floor plan",
    no_tables_configured: "No tables configured yet.",
    seats_short: "%n",
    order_count_one: "%n order",
    order_count_other: "%n orders",
    close_aria: "Close",
    session_no_orders: "Session open, no orders yet",
    table_empty: "Empty table",
    no_active_session: "This table has no active session. The diner scans the QR to start ordering.",
    confirm_payment: "Confirm payment",
    release_table: "Release table (no payment)",
    payment_after_first_order: "Payment confirmation becomes available after the first order.",
    cannot_close_unserved_prefix: "You can't close this table yet:",
    cannot_close_unserved_suffix: ". Mark everything \"served\" first.",
    unserved_ready_one: "%n item waiting at the pass",
    unserved_ready_other: "%n items waiting at the pass",
    unserved_preparing_one: "%n item still being prepared",
    unserved_preparing_other: "%n items still being prepared",
    checking_orders: "Checking order status…",
    check_orders_failed: "Couldn't check order status. Try again.",
    confirm_settle_question:
      "Confirm the %m lei bill was paid? Orders become \"paid\" and the table closes.",
    confirm_abandon_question:
      "Release the table without collecting payment? Orders become \"cancelled\" — only do this if the group left without paying.",
    back: "Back",
    confirm: "Confirm",
    processing: "Processing…",
    bill_loading: "Loading details…",
    bill_error: "Couldn't load table details. Try closing and reopening.",
    bill_section_title: "Order details",
    order_label: "Order",
    bill_subtotal: "Subtotal",
    bill_vat: "VAT",
    bill_service: "Service",
    bill_total: "Total",
    bill_orders_one: "%n order",
    bill_orders_other: "%n orders",
    bill_items_one: "%n item",
    bill_items_other: "%n items",
    item_status_preparing: "preparing",
    item_status_ready: "ready to pick up",
    order_status_pending_payment: "awaiting payment",
    order_status_paid: "paid",
    order_status_preparing: "preparing",
    order_status_ready: "ready",
    order_status_served: "served",
    push_checking: "checking notifications…",
    push_unsupported: "push unavailable",
    push_unsupported_title: "This browser doesn't support push notifications.",
    push_blocked: "notifications blocked",
    push_blocked_title: "Notification permission is blocked in the browser.",
    push_active: "Notifications on",
    push_active_title: "Disable notifications on this device",
    push_configuring: "configuring…",
    push_enable: "Enable push",
    push_not_configured: "Push notifications aren't configured on the server. Contact your admin.",
    language_aria: "Language",
    nav_summary: "Summary",
    nav_floor: "Floor",
    nav_kitchen: "Kitchen",
    nav_bar: "Bar",
    nav_menu: "Menu",
    nav_settings: "Settings",
    nav_role_owner: "Owner",
    nav_role_manager: "Manager",
    nav_role_waiter: "Waiter",
    nav_role_kitchen: "Kitchen",
    nav_role_bar: "Bar",
    nav_signed_in_as: "Signed in as",
    nav_sign_out: "Sign out",
    nav_restaurant: "Restaurant",
    nav_role: "Role",
    nav_active_restaurant: "Active restaurant",
    nav_account_menu: "Account menu",
    nav_open_menu: "Open menu",
    nav_close_menu: "Close menu",
    nav_main_nav: "Main navigation",
    push_check_title: "Table %m requesting bill",
    push_new_order_title: "Table %m · New order",
    push_station_ready_title: "Table %m · %s READY",
    push_items_total_one: "%n item · %m lei",
    push_items_total_other: "%n items · %m lei",
    push_items_ready_one: "%n item · Ready to serve",
    push_items_ready_other: "%n items · Ready to serve",
    push_order_count_one: "%n order",
    push_order_count_other: "%n orders",
    kds_prep_eyebrow: "Prep",
    kds_station_kitchen: "Kitchen",
    kds_station_bar: "Bar",
    kds_active_orders_one: "%n active order",
    kds_active_orders_other: "%n active orders",
    kds_none_active_title: "No active orders. All caught up.",
    kds_none_active_hint:
      "You'll see every order placed at a table here, with everything to prepare at the %m.",
    kds_note_label: "Note:",
    kds_ready_button: "READY",
    kds_sending: "Sending…",
    kds_items_count_one: "%n item",
    kds_items_count_other: "%n items",
    bar_no_staff_title: "This restaurant has no dedicated bartender.",
    bar_no_staff_hint:
      "Drinks are served by the waiter — bar orders appear on the \"Floor\" view and the waiter closes them from there.",
  },
} as const;

type AllKeys = keyof (typeof STRINGS)["ro-RO"];
export type StaffStringKey = Exclude<AllKeys, `${string}_one` | `${string}_other`>;
export type StaffPluralKey =
  | "none_active_with_claimed"
  | "claimed_by_others_suffix"
  | "item_count"
  | "order_count"
  | "bill_orders"
  | "bill_items"
  | "unserved_ready"
  | "unserved_preparing"
  | "push_items_total"
  | "push_items_ready"
  | "push_order_count"
  | "kds_active_orders"
  | "kds_items_count";

type LocaleKey = keyof typeof STRINGS;

function resolveLocale(locale: string): LocaleKey {
  if (locale in STRINGS) return locale as LocaleKey;
  const lang = locale.split("-")[0];
  for (const k of Object.keys(STRINGS) as LocaleKey[]) {
    if (k.startsWith(lang + "-")) return k;
  }
  return "ro-RO";
}

type Vars = { n?: number; m?: string; s?: string };

export interface StaffTranslator {
  (key: StaffStringKey, vars?: Vars): string;
  (key: StaffPluralKey, vars: { n: number; m?: string; s?: string }): string;
}

export function staffTranslator(locale: string): StaffTranslator {
  const table = STRINGS[resolveLocale(locale)];
  const fallback = STRINGS["ro-RO"];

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
      if (typeof vars.s === "string") raw = raw.replace("%s", vars.s);
    }
    return raw;
  };

  return fn as StaffTranslator;
}

export function isStaffEnLocale(locale: string): boolean {
  return locale.toLowerCase().startsWith("en");
}
