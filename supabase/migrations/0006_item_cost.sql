-- ============================================================
-- 0006_item_cost.sql
--
-- Adds `cost_bani` to menu items so the owner dashboard can show
-- gross profit / margin per item (not just revenue).
--
-- * cost_bani: integer minor units, nullable. NULL = cost unknown,
--   so profit calculations on that item are skipped rather than
--   defaulting to 100% margin.
-- * Constraint: 0 <= cost_bani <= 10_000_000 (max 100,000 RON unit cost —
--   sanity bound, no real menu item costs more than this).
-- * NOT exposed via `public_items` view — cost is owner-internal data,
--   diners never see it. The anon view is unchanged.
-- ============================================================

alter table public.items
  add column if not exists cost_bani integer null;

alter table public.items drop constraint if exists items_cost_check;
alter table public.items
  add constraint items_cost_check
    check (cost_bani is null or (cost_bani >= 0 and cost_bani <= 10000000));
