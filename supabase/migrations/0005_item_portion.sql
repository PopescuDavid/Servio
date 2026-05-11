-- ============================================================
-- 0005_item_portion.sql
--
-- Adds portion metadata to menu items so diners know what they're buying.
--   * weight_grams  — gramaj for food (e.g. 220 g, 1,2 kg). Nullable.
--   * volume_ml     — capacity for drinks (e.g. 250 ml, 0,5 l). Nullable.
--
-- Constraints:
--   * Either / or, never both — a "food + drink combo" should be modelled as
--     two items, not one row that claims to be both.
--   * Positive only, with sane upper bounds to catch data-entry typos.
--
-- Multi-tenant: columns live on `public.items`, which already carries
-- restaurant_id + the tenant-match trigger from 0001_init.sql. No new
-- policies, no new grants — anon already has SELECT on items (0003) and
-- reads through the SECURITY INVOKER view below.
-- ============================================================

alter table public.items
  add column if not exists weight_grams integer null,
  add column if not exists volume_ml    integer null;

-- Drop-and-recreate the constraints so re-running the migration is safe.
alter table public.items drop constraint if exists items_weight_grams_check;
alter table public.items drop constraint if exists items_volume_ml_check;
alter table public.items drop constraint if exists items_portion_exclusive_check;

alter table public.items
  add constraint items_weight_grams_check
    check (weight_grams is null or (weight_grams > 0 and weight_grams <= 100000));

alter table public.items
  add constraint items_volume_ml_check
    check (volume_ml is null or (volume_ml > 0 and volume_ml <= 50000));

alter table public.items
  add constraint items_portion_exclusive_check
    check (weight_grams is null or volume_ml is null);

-- Extend the anon-facing menu view with the new columns. SECURITY INVOKER
-- preserved; the view's row-set is unchanged (still gated by is_published +
-- is_available joins).
create or replace view public.public_items
with (security_invoker = true)
as
select
  i.id, i.restaurant_id, i.category_id, i.name, i.description,
  i.price_bani, i.tag, i.image_url, i.img_colors, i.position, i.allergens,
  i.weight_grams, i.volume_ml
from public.items i
join public.restaurants r on r.id = i.restaurant_id
where r.is_published  = true
  and i.is_available  = true;

grant select on public.public_items to anon, authenticated;
