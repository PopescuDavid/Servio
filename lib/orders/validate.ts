// Pure validation + recomputation helpers for placeOrder.
//
// No I/O — all DB lookups are performed by the caller, then the resolved
// rows are handed to these helpers. Keeps the action testable and lets us
// fail fast on shape problems before any DB query runs.

import "server-only";

export const MAX_LINES_PER_ORDER = 50;
export const MAX_QUANTITY_PER_LINE = 99;

export type IncomingLine = {
  itemId: string;
  quantity: number;
  choiceIds: string[];
};

export type ItemRow = {
  id: string;
  name: string;
  price_bani: number;
  station: "kitchen" | "bar";
  is_available: boolean;
  restaurant_id: string;
};

export type OptionRow = {
  id: string;
  item_id: string;
  name: string;
  // kind = 'single' means the diner picks at most one choice (radio).
  // kind = 'multi'  allows zero or more (checkboxes).
  kind: "single" | "multi";
  // is_required forces at least one selection from this group.
  is_required: boolean;
};

// Distinguishes "this item can't be ordered" from "you submitted an
// invalid option set for it". The former wants the diner to remove the
// line; the latter wants them to reopen the configurator and reconfigure.
export type RejectionReason =
  | "missing"
  | "cross_tenant"
  | "unavailable"
  | "invalid_choice"
  | "duplicate_choice"
  | "missing_required_option"
  | "single_select_violated";

export type RejectedLine = {
  itemId: string;
  reason: RejectionReason;
};

const OPTION_REASONS = new Set<RejectionReason>([
  "invalid_choice",
  "duplicate_choice",
  "missing_required_option",
  "single_select_violated",
]);

export function isOptionRejection(r: RejectedLine): boolean {
  return OPTION_REASONS.has(r.reason);
}

export type ChoiceRow = {
  id: string;
  item_option_id: string;
  label: string;
  price_delta_bani: number;
};

export type ValidatedLine = {
  itemId: string;
  name: string;
  station: "kitchen" | "bar";
  unitPriceBani: number;
  quantity: number;
  lineTotalBani: number;
  selections: Array<{
    optionId: string;
    optionName: string;
    choiceId: string;
    choiceLabel: string;
    priceDeltaBani: number;
  }>;
};

export type OrderTotals = {
  // gross = sum of VAT-inclusive line totals (what the diner sees in the cart)
  grossBani: number;
  // subtotal = gross minus VAT
  subtotalBani: number;
  // VAT extracted from gross (since menu prices are VAT-inclusive)
  taxBani: number;
  // service charge on top of gross
  serviceChargeBani: number;
  // total paid = gross + service = subtotal + tax + service (matches orders.total CHECK)
  totalBani: number;
};

// Shape-only validation. Throws a friendly error string on failure.
export function validateCartShape(lines: unknown): IncomingLine[] {
  if (!Array.isArray(lines)) {
    throw new Error("Coșul lipsește.");
  }
  if (lines.length === 0) {
    throw new Error("Coșul e gol.");
  }
  if (lines.length > MAX_LINES_PER_ORDER) {
    throw new Error(`Maximum ${MAX_LINES_PER_ORDER} produse pe comandă.`);
  }
  const out: IncomingLine[] = [];
  for (const raw of lines) {
    if (!raw || typeof raw !== "object") {
      throw new Error("Coș invalid.");
    }
    const r = raw as Record<string, unknown>;
    const itemId = typeof r.itemId === "string" ? r.itemId : "";
    const quantity = typeof r.quantity === "number" ? r.quantity : 0;
    const choiceIds = Array.isArray(r.choiceIds)
      ? r.choiceIds.filter((c): c is string => typeof c === "string")
      : [];
    if (!isUuid(itemId)) {
      throw new Error("Produs invalid.");
    }
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY_PER_LINE) {
      throw new Error(`Cantitatea trebuie să fie între 1 și ${MAX_QUANTITY_PER_LINE}.`);
    }
    for (const cid of choiceIds) {
      if (!isUuid(cid)) throw new Error("Opțiune invalidă.");
    }
    out.push({ itemId, quantity, choiceIds });
  }
  return out;
}

function isUuid(v: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
}

// Recompute server-side. Returns the validated lines (with prices recomputed
// from the DB) and a `rejected` array of cart lines whose item is unavailable,
// cross-tenant, or whose options are missing/duplicated/over-picked.
// Callers decide how to surface the rejection — see isOptionRejection.
export function recomputeLines(
  cart: IncomingLine[],
  itemsById: Map<string, ItemRow>,
  optionsByItem: Map<string, OptionRow[]>,
  choicesByOption: Map<string, ChoiceRow[]>,
  restaurantId: string
): { validated: ValidatedLine[]; rejected: RejectedLine[] } {
  const validated: ValidatedLine[] = [];
  const rejected: RejectedLine[] = [];

  for (const line of cart) {
    const item = itemsById.get(line.itemId);
    if (!item) {
      rejected.push({ itemId: line.itemId, reason: "missing" });
      continue;
    }
    if (item.restaurant_id !== restaurantId) {
      // Cross-tenant cart line — refuse loudly. This is a misuse, not a UX issue.
      rejected.push({ itemId: line.itemId, reason: "cross_tenant" });
      continue;
    }
    if (!item.is_available) {
      rejected.push({ itemId: line.itemId, reason: "unavailable" });
      continue;
    }

    // No duplicate choiceIds in the same line. For multi-select groups, the
    // UI only emits each box-checked id once; a duplicate here means a
    // tampered client trying to double-charge an add-on by repeating it.
    if (new Set(line.choiceIds).size !== line.choiceIds.length) {
      rejected.push({ itemId: line.itemId, reason: "duplicate_choice" });
      continue;
    }

    // Validate every choiceId belongs to one of this item's option groups.
    const itemOptions = optionsByItem.get(line.itemId) ?? [];
    const optionIds = new Set(itemOptions.map((o) => o.id));
    const selections: ValidatedLine["selections"] = [];
    let badChoice = false;
    for (const choiceId of line.choiceIds) {
      let foundOption: OptionRow | null = null;
      let foundChoice: ChoiceRow | null = null;
      for (const opt of itemOptions) {
        const choices = choicesByOption.get(opt.id) ?? [];
        const c = choices.find((x) => x.id === choiceId);
        if (c) {
          foundOption = opt;
          foundChoice = c;
          break;
        }
      }
      if (!foundOption || !foundChoice || !optionIds.has(foundOption.id)) {
        badChoice = true;
        break;
      }
      selections.push({
        optionId: foundOption.id,
        optionName: foundOption.name,
        choiceId: foundChoice.id,
        choiceLabel: foundChoice.label,
        priceDeltaBani: foundChoice.price_delta_bani,
      });
    }
    if (badChoice) {
      rejected.push({ itemId: line.itemId, reason: "invalid_choice" });
      continue;
    }

    // Enforce per-group rules:
    //   is_required → at least one selection from the group
    //   kind=single → at most one selection from the group
    // The configurator is the UX gate; this is the server's truth.
    const countByOption = new Map<string, number>();
    for (const s of selections) {
      countByOption.set(s.optionId, (countByOption.get(s.optionId) ?? 0) + 1);
    }
    let groupViolation: RejectionReason | null = null;
    for (const opt of itemOptions) {
      const count = countByOption.get(opt.id) ?? 0;
      if (opt.is_required && count === 0) {
        groupViolation = "missing_required_option";
        break;
      }
      if (opt.kind === "single" && count > 1) {
        groupViolation = "single_select_violated";
        break;
      }
    }
    if (groupViolation) {
      rejected.push({ itemId: line.itemId, reason: groupViolation });
      continue;
    }

    const extras = selections.reduce((acc, s) => acc + s.priceDeltaBani, 0);
    const unitPriceBani = item.price_bani + extras;
    const lineTotalBani = unitPriceBani * line.quantity;

    validated.push({
      itemId: line.itemId,
      name: item.name,
      station: item.station,
      unitPriceBani,
      quantity: line.quantity,
      lineTotalBani,
      selections,
    });
  }

  return { validated, rejected };
}

// Totals math. Menu prices are VAT-inclusive (Romanian convention), so:
//   gross = sum of line totals (VAT incl.)
//   tax (TVA) is EXTRACTED from gross at the rate `taxRateBps`
//   subtotal = gross - tax
//   service is computed on gross at `serviceChargeBps`
//   total paid = gross + service
// This matches the schema CHECK `total = subtotal + service + tax`:
//   subtotal + service + tax = (gross - tax) + service + tax = gross + service ✓
export function computeOrderTotals(
  validated: ValidatedLine[],
  taxRateBps: number,
  serviceChargeBps: number
): OrderTotals {
  const grossBani = validated.reduce((acc, l) => acc + l.lineTotalBani, 0);
  const taxBani = Math.round((grossBani * taxRateBps) / (10000 + taxRateBps));
  const subtotalBani = grossBani - taxBani;
  const serviceChargeBani =
    serviceChargeBps > 0
      ? Math.round((grossBani * serviceChargeBps) / 10000)
      : 0;
  const totalBani = subtotalBani + taxBani + serviceChargeBani;
  return { grossBani, subtotalBani, taxBani, serviceChargeBani, totalBani };
}
