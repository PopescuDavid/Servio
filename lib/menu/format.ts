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

// Portion display. Returns null when neither value is set so callers can
// skip rendering. Grams >= 1000 promote to kg with one decimal; the same
// applies to ml -> l. Units are locale-neutral (g/kg/ml/l are international
// SI), only the decimal separator changes via Intl.
//
// Examples (locale = ro-RO):
//   formatPortion({ weightGrams: 220 })  -> "220 g"
//   formatPortion({ weightGrams: 1200 }) -> "1,2 kg"
//   formatPortion({ volumeMl: 250 })     -> "250 ml"
//   formatPortion({ volumeMl: 1500 })    -> "1,5 l"
//   formatPortion({})                    -> null
export function formatPortion(
  portion: { weightGrams?: number | null; volumeMl?: number | null },
  locale: string
): string | null {
  const { weightGrams, volumeMl } = portion;
  if (weightGrams && weightGrams > 0) {
    if (weightGrams >= 1000) {
      const n = new Intl.NumberFormat(locale, {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      }).format(weightGrams / 1000);
      return `${n} kg`;
    }
    return `${weightGrams} g`;
  }
  if (volumeMl && volumeMl > 0) {
    if (volumeMl >= 1000) {
      const n = new Intl.NumberFormat(locale, {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      }).format(volumeMl / 1000);
      return `${n} l`;
    }
    return `${volumeMl} ml`;
  }
  return null;
}
