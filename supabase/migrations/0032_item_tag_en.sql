-- 0032_item_tag_en.sql
--
-- Adds the third diner-translatable column on items: `tag_en`. The
-- spec previously deferred this (tags are short, often universal),
-- but in practice common Romanian tags like "De sezon" / "Tradițional"
-- / "Alegerea bucătarului" don't survive the language flip and look
-- jarring on an otherwise English menu. Nullable text, same
-- conventions as the other `_en` columns:
--
--   * NULL = not translated; diner-side falls back to RO.
--   * Empty / whitespace input from the dashboard normalises to NULL.
--   * Public `items` view is re-issued to expose the column to anon.

alter table public.items
  add column if not exists tag_en text;

create or replace view public.public_items
with (security_invoker = true)
as
select
  i.id, i.restaurant_id, i.category_id, i.name, i.description,
  i.price_bani, i.tag, i.image_url, i.img_colors, i.position, i.allergens,
  i.weight_grams, i.volume_ml,
  i.name_en, i.description_en, i.tag_en
from public.items i
join public.restaurants r on r.id = i.restaurant_id
where r.is_published  = true
  and i.is_available  = true;

grant select on public.public_items to anon, authenticated;
