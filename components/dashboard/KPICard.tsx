// One KPI card. Three of these sit in a row on the overview page.
//
// Renders a value, a label, and an optional pct delta vs the previous
// period. The pct is null when the previous period was zero — we render an
// em-dash instead of a misleading "+infinity %".

import { formatBani } from "@/lib/menu/format";

type Props = {
  label: string;
  // For revenue / AOV cards we pass a bani amount + currency; for "orders"
  // we pass a plain number via `valueText`. Keeping both paths means the
  // card doesn't have to know what kind of metric it's showing.
  valueBani?: number;
  valueText?: string;
  currency?: string;
  locale?: string;
  deltaPct: number | null;
  hint?: string;
};

export function KPICard({
  label,
  valueBani,
  valueText,
  currency = "ron",
  locale = "ro-RO",
  deltaPct,
  hint,
}: Props) {
  const display =
    valueText ??
    (valueBani != null ? formatBani(valueBani, currency, locale) : "—");

  return (
    <div className="bg-canvas border border-hairline rounded-md p-5 flex flex-col gap-2 min-w-0">
      <span className="text-caption text-ink-muted uppercase tracking-wider">
        {label}
      </span>
      <span className="text-display-md font-display font-semibold truncate">
        {display}
      </span>
      <div className="flex items-baseline gap-2 mt-auto">
        <DeltaPill deltaPct={deltaPct} />
        {hint ? (
          <span className="text-fine text-ink-muted">{hint}</span>
        ) : null}
      </div>
    </div>
  );
}

function DeltaPill({ deltaPct }: { deltaPct: number | null }) {
  if (deltaPct == null) {
    return (
      <span className="text-fine text-ink-muted">— față de ieri</span>
    );
  }
  const positive = deltaPct >= 0;
  const formatted =
    (positive ? "+" : "") +
    new Intl.NumberFormat("ro-RO", { maximumFractionDigits: 0 }).format(
      deltaPct
    ) +
    "%";
  return (
    <span
      className={`text-fine px-2 py-0.5 rounded-pill ${
        positive
          ? "bg-action/10 text-action"
          : "bg-[#fef0ee] text-[#b8331d]"
      }`}
    >
      {formatted} vs ieri
    </span>
  );
}
