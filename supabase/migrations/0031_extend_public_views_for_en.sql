-- 0031_extend_public_views_for_en.sql
--
-- Surface the new `_en` translation columns through the anon-facing
-- menu views. Migration 0030 added the columns on `categories` and
-- `items`, but `public_categories` / `public_items` explicitly list
-- their columns (not `select *`), so the diner read path never saw
-- them. Re-issue the views with the new columns appended.
--
-- SECURITY INVOKER preserved. Same is_published / is_active / is_available
-- join filters as before — no row-set change.

create or replace view public.public_categories
with (security_invoker = true)
as
select
  c.id, c.restaurant_id, c.name, c.tagline, c.theme,
  c.hero_img_colors, c.image_url, c.position,
  c.name_en, c.tagline_en
from public.categories c
join public.restaurants r on r.id = c.restaurant_id
where r.is_published = true
  and c.is_active   = true;

create or replace view public.public_items
with (security_invoker = true)
as
select
  i.id, i.restaurant_id, i.category_id, i.name, i.description,
  i.price_bani, i.tag, i.image_url, i.img_colors, i.position, i.allergens,
  i.weight_grams, i.volume_ml,
  i.name_en, i.description_en
from public.items i
join public.restaurants r on r.id = i.restaurant_id
where r.is_published  = true
  and i.is_available  = true;

grant select on public.public_categories to anon, authenticated;
grant select on public.public_items      to anon, authenticated;
