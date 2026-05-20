-- 0034_options_en_columns.sql
--
-- Closes the last RO-only gap on the diner menu: option group names
-- ("Mărime", "Lapte", "Extra", …) and option choice labels ("Fără
-- lapte", "Lapte de vacă", "Anșoa", …). 0030 added _en for items +
-- categories; this migration applies the same pattern to options.
--
-- Why nullable text (no defaults, no NOT NULL):
--   NULL = "not translated yet" so the loader's pickEn helper falls
--   back to canonical RO. The whitespace → NULL normalisation will
--   matter once a dashboard editor lands; until then, only seed /
--   manual SQL touches these columns.
--
-- The public_* views explicitly list columns (not select *) so they
-- must be re-issued to expose the new columns. SECURITY INVOKER and
-- the is_published / is_available join filters are preserved — no
-- row-set change.

alter table public.item_options
  add column if not exists name_en text;

alter table public.item_option_choices
  add column if not exists label_en text;

create or replace view public.public_item_options
with (security_invoker = true)
as
select
  o.id, o.item_id, o.name, o.kind, o.is_required, o.position,
  o.name_en
from public.item_options o
join public.items i       on i.id = o.item_id
join public.restaurants r on r.id = o.restaurant_id
where r.is_published  = true
  and i.is_available  = true;

create or replace view public.public_item_option_choices
with (security_invoker = true)
as
select
  ch.id, ch.item_option_id, ch.label, ch.price_delta_bani,
  ch.position, ch.is_default,
  ch.label_en
from public.item_option_choices ch
join public.item_options o on o.id  = ch.item_option_id
join public.items i        on i.id  = o.item_id
join public.restaurants r  on r.id  = ch.restaurant_id
where r.is_published  = true
  and i.is_available  = true;

grant select on public.public_item_options        to anon, authenticated;
grant select on public.public_item_option_choices to anon, authenticated;
