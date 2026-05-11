// Money formatting. All amounts stored as integer "bani" (or generic minor
// units for non-RON currencies). 1 RON = 100 bani.
//
// RON gets a hand-rolled "<n> lei" format because ICU's `currencyDisplay:
// "name"` returns the formal "lei românești" and `"symbol"` returns "RON" —
// neither matches Romanian customer expectations. Foreign currencies use
// the standard ICU currency formatter.
//
// Examples:
//   formatBani(1450, 'ron', 'ro-RO')  →  "14,50 lei"
//   formatBani(1450, 'eur', 'ro-RO')  →  "14,50 €"
//   formatBani(1450, 'usd', 'en-US')  →  "$14.50"

export function formatBani(
  bani: number,
  currency: string,
  locale: string
): string {
  if (currency === "ron") {
    const n = new Intl.NumberFormat(locale, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(bani / 100);
    return `${n} lei`;
  }
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: currency.toUpperCase(),
    minimumFractionDigits: 2,
  }).format(bani / 100);
}
