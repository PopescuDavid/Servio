-- ============================================================
-- 0007_backfill_demo_portions.sql
--
-- One-shot backfill of `weight_grams` / `volume_ml` for the demo
-- restaurants (Maison, Aroma) so the diner UI can show portion info
-- right after 0005 lands, without forcing a destructive `db reset`.
--
-- * Strictly scoped to slugs 'maison' and 'aroma' — no risk of touching
--   other tenants' data once production restaurants exist.
-- * Idempotent: matched by (restaurant slug, item name); re-running
--   sets the same value.
-- * Only writes to rows where the matching column is still NULL, so a
--   later manual edit in Studio won't be silently overwritten by a
--   re-run.
-- * The seed.sql file already carries these same values for fresh
--   `db reset` runs; this migration only matters for already-populated
--   environments.
-- ============================================================

do $$
declare
  maison_id uuid;
  aroma_id  uuid;
begin
  select id into maison_id from public.restaurants where slug = 'maison';
  select id into aroma_id  from public.restaurants where slug = 'aroma';

  if maison_id is not null then
    -- Maison food: grams
    update public.items set weight_grams = 180 where restaurant_id = maison_id and name = 'Burrata'                    and weight_grams is null;
    update public.items set weight_grams = 120 where restaurant_id = maison_id and name = 'Tartar de ton'              and weight_grams is null;
    update public.items set weight_grams = 200 where restaurant_id = maison_id and name = 'Sfeclă coaptă'              and weight_grams is null;
    update public.items set weight_grams = 220 where restaurant_id = maison_id and name = 'Salată Boeuf'               and weight_grams is null;
    update public.items set weight_grams = 150 where restaurant_id = maison_id and name = 'Pâine de casă'              and weight_grams is null;
    update public.items set weight_grams = 350 where restaurant_id = maison_id and name = 'Antricot'                   and weight_grams is null;
    update public.items set weight_grams = 300 where restaurant_id = maison_id and name = 'Biban de mare'              and weight_grams is null;
    update public.items set weight_grams = 250 where restaurant_id = maison_id and name = 'Pappardelle'                and weight_grams is null;
    update public.items set weight_grams = 400 where restaurant_id = maison_id and name = 'Sarmale cu mămăligă'        and weight_grams is null;
    update public.items set weight_grams = 350 where restaurant_id = maison_id and name = 'Mămăligă cu brânză'         and weight_grams is null;
    update public.items set weight_grams = 320 where restaurant_id = maison_id and name = 'Mușchi de vită Wellington'  and weight_grams is null;
    update public.items set weight_grams = 140 where restaurant_id = maison_id and name = 'Tiramisu'                   and weight_grams is null;
    update public.items set weight_grams = 220 where restaurant_id = maison_id and name = 'Papanași'                   and weight_grams is null;
    update public.items set weight_grams = 130 where restaurant_id = maison_id and name = 'Fondant de ciocolată'       and weight_grams is null;

    -- Maison drinks: ml
    update public.items set volume_ml = 30  where restaurant_id = maison_id and name = 'Espresso'              and volume_ml is null;
    update public.items set volume_ml = 200 where restaurant_id = maison_id and name = 'Cappuccino'            and volume_ml is null;
    update public.items set volume_ml = 350 where restaurant_id = maison_id and name = 'Limonadă cu cimbrișor' and volume_ml is null;
    update public.items set volume_ml = 175 where restaurant_id = maison_id and name = 'Vin alb de casă'       and volume_ml is null;
    update public.items set volume_ml = 500 where restaurant_id = maison_id and name = 'Bere artizanală'       and volume_ml is null;
  end if;

  if aroma_id is not null then
    -- Aroma drinks: ml
    update public.items set volume_ml = 200 where restaurant_id = aroma_id and name = 'Flat white' and volume_ml is null;
    update public.items set volume_ml = 120 where restaurant_id = aroma_id and name = 'Cortado'    and volume_ml is null;
    update public.items set volume_ml = 250 where restaurant_id = aroma_id and name = 'Filter V60' and volume_ml is null;
    update public.items set volume_ml = 300 where restaurant_id = aroma_id and name = 'Chai latte' and volume_ml is null;

    -- Aroma bakes: grams
    update public.items set weight_grams =  80 where restaurant_id = aroma_id and name = 'Croissant'    and weight_grams is null;
    update public.items set weight_grams = 120 where restaurant_id = aroma_id and name = 'Banana bread' and weight_grams is null;
  end if;
end
$$;
