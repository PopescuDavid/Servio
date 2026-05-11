// Ranked list of menu items by revenue. Shared by the "top sellers" and
// "needs attention" panels on the overview page.
//
// Two compact columns per row: units sold, revenue. Profit is only shown
// when it's known for every line in the list (otherwise the column would
// be mostly em-dashes).

import { formatBani } from "@/lib/menu/format";
import type { ItemRow } from "@/lib/dashboard/analytics";

type Props = {
  title: string;
  subtitle?: string;
  items: ItemRow[];
  // "needs attention" lists render differently — softer color, no rank #
  // (because rank-1 of "least sold" isn't a brag).
  tone?: "positive" | "neutral";
  currency?: string;
  locale?: string;
  emptyText: string;
};

export function ItemRankList({
  title,
  subtitle,
  items,
  tone = "neutral",
  currency = "ron",
  locale = "ro-RO",
  emptyText,
}: Props) {
  const showProfit = items.every((i) => i.profitBani != null);

  return (
    <div className="bg-canvas border border-hairline rounded-md p-5 flex flex-col gap-3">
      <header>
        <h3 className="text-tagline font-display font-semibold">{title}</h3>
        {subtitle ? (
          <p className="text-fine text-ink-muted">{subtitle}</p>
        ) : null}
      </header>

      {items.length === 0 ? (
        <p className="text-caption text-ink-muted">{emptyText}</p>
      ) : (
        <ul className="flex flex-col">
          {items.map((it, i) => (
            <li
              key={`${it.itemId ?? "x"}-${i}`}
              className="flex items-center gap-3 py-2.5 border-t border-divider first:border-t-0 min-w-0"
            >
              <span
                className={`text-fine w-5 text-right tabular-nums ${
                  tone === "positive"
                    ? "text-action font-semibold"
                    : "text-ink-muted"
                }`}
              >
                {i + 1}
              </span>
              <div className="flex-1 min-w-0">
                <p className="text-body text-ink truncate">{it.name}</p>
                <p className="text-fine text-ink-muted">
                  {it.unitsSold} {it.unitsSold === 1 ? "unitate" : "unități"}
                </p>
              </div>
              <div className="text-right">
                <p className="text-caption font-semibold tabular-nums">
                  {formatBani(it.revenueBani, currency, locale)}
                </p>
                {showProfit ? (
                  <p className="text-fine text-ink-muted tabular-nums">
                    profit: {formatBani(it.profitBani ?? 0, currency, locale)}
                  </p>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
