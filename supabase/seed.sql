-- ============================================================
-- seed.sql — Maison demo restaurant (Bucharest)
--
-- Idempotent: re-running wipes Maison and re-inserts. Other tenants are
-- untouched. Wrapped in a single PL/pgSQL DO block so it runs identically
-- under psql, `supabase db execute`, the SQL Editor, or psycopg.
--
-- Owner accounts are NOT created here (no auth.users seeded). Sign up via
-- the auth UI in a later spec, then INSERT a restaurant_members row binding
-- that user to Maison as 'owner'.
-- ============================================================

do $seed$
declare
  maison_id        uuid;
  cat_starters     uuid;
  cat_mains        uuid;
  cat_desserts     uuid;
  item_burrata     uuid;
  item_pappardelle uuid;
  size_grp         uuid;
  extras_grp       uuid;
begin
  ---------------------------------------------------------------
  -- Wipe any prior Maison data so this script is rerunnable.
  ---------------------------------------------------------------
  delete from public.restaurants where slug = 'maison';

  ---------------------------------------------------------------
  -- Restaurant
  ---------------------------------------------------------------
  insert into public.restaurants (
    slug, name, brand_mark,
    currency, locale, timezone, country_code,
    tax_rate_bps, tax_id,
    address, city, support_email, support_phone,
    business_hours,
    session_mode, session_default_minutes,
    min_order_bani, service_charge_bps,
    accepts_card, accepts_cash,
    is_published, is_accepting_orders
  ) values (
    'maison', 'Maison', '◆ Maison',
    'ron', 'ro-RO', 'Europe/Bucharest', 'RO',
    900, 'RO12345678',
    'Strada Dianei 4', 'Bucuresti',
    'salut@maison.ro', '+40 21 555 0123',
    jsonb_build_object(
      'mon', jsonb_build_array(jsonb_build_object('open','12:00','close','23:00')),
      'tue', jsonb_build_array(jsonb_build_object('open','12:00','close','23:00')),
      'wed', jsonb_build_array(jsonb_build_object('open','12:00','close','23:00')),
      'thu', jsonb_build_array(jsonb_build_object('open','12:00','close','23:00')),
      'fri', jsonb_build_array(jsonb_build_object('open','12:00','close','00:30')),
      'sat', jsonb_build_array(jsonb_build_object('open','12:00','close','00:30')),
      'sun', jsonb_build_array(jsonb_build_object('open','12:00','close','22:00'))
    ),
    'staff_open_required', 15,
    0, 0,
    true, true,
    true, true
  )
  returning id into maison_id;

  ---------------------------------------------------------------
  -- Categories
  ---------------------------------------------------------------
  insert into public.categories (
    restaurant_id, name, tagline, theme, hero_img_colors, position
  ) values
    (maison_id, 'Starters', 'Light beginnings, bold flavours.', 'light',
       array['#f9e4c8','#f5b97e'], 1),
    (maison_id, 'Mains',    'Wood-fired. Simply perfect.',     'dark',
       array['#3a2018','#7a3a20'], 2),
    (maison_id, 'Desserts', 'Made fresh each morning.',        'parchment',
       array['#fce4d8','#d8a098'], 3);

  select id into cat_starters from public.categories
    where restaurant_id = maison_id and name = 'Starters';
  select id into cat_mains    from public.categories
    where restaurant_id = maison_id and name = 'Mains';
  select id into cat_desserts from public.categories
    where restaurant_id = maison_id and name = 'Desserts';

  ---------------------------------------------------------------
  -- Items (prices in bani; 100 bani = 1 RON)
  ---------------------------------------------------------------
  -- Starters
  insert into public.items (
    restaurant_id, category_id, name, description, price_bani, tag,
    img_colors, station, position, allergens
  ) values
    (maison_id, cat_starters, 'Burrata',
     'Heirloom tomato, basil oil, sea salt.',
     6500, 'Seasonal', array['#fff8e1','#f4d28a'], 'kitchen', 1,
     array['dairy']::text[]),

    (maison_id, cat_starters, 'Tuna tartare',
     'Avocado, yuzu, sesame.',
     8500, null, array['#fde2c8','#e88a5a'], 'kitchen', 2,
     array['fish','sesame']::text[]),

    (maison_id, cat_starters, 'Wood-roasted beets',
     'Whipped feta, pistachio, mint.',
     5500, null, array['#f4c0c8','#a83a4a'], 'kitchen', 3,
     array['dairy','nuts']::text[]),

    -- Mains
    (maison_id, cat_mains, 'Ribeye',
     '30-day aged, bone marrow butter.',
     19500, 'Chef''s pick', array['#5a2a18','#a04020'], 'kitchen', 1,
     array['dairy']::text[]),

    (maison_id, cat_mains, 'Sea bass',
     'Fennel, olive, preserved lemon.',
     14500, null, array['#e8e8d8','#b8c0a8'], 'kitchen', 2,
     array['fish']::text[]),

    (maison_id, cat_mains, 'Pappardelle',
     'Slow-roasted lamb ragù, twelve hours.',
     10500, null, array['#f9c784','#e07040'], 'kitchen', 3,
     array['gluten','eggs']::text[]),

    -- Desserts
    (maison_id, cat_desserts, 'Tiramisu',
     'Espresso, mascarpone, cocoa.',
     3800, null, array['#e8c8a8','#8a5028'], 'kitchen', 1,
     array['dairy','eggs','gluten']::text[]),

    (maison_id, cat_desserts, 'Lemon tart',
     'Crème fraîche, candied zest.',
     3500, null, array['#fff4c0','#f0c850'], 'kitchen', 2,
     array['dairy','eggs','gluten']::text[]),

    (maison_id, cat_desserts, 'Chocolate fondant',
     'Salted caramel, vanilla bean ice cream.',
     4200, 'House favourite', array['#5a3020','#2a1810'], 'kitchen', 3,
     array['dairy','eggs','gluten']::text[]);

  select id into item_burrata     from public.items
    where restaurant_id = maison_id and name = 'Burrata';
  select id into item_pappardelle from public.items
    where restaurant_id = maison_id and name = 'Pappardelle';

  ---------------------------------------------------------------
  -- Option groups + choices
  --   Pappardelle: Size (single, required) — Regular / Large +1500 bani.
  --   Burrata:     Extras (multi, optional) — Basil oil / Anchovies.
  ---------------------------------------------------------------
  insert into public.item_options (
    item_id, restaurant_id, name, kind, is_required, position
  ) values (
    item_pappardelle, maison_id, 'Size', 'single', true, 1
  ) returning id into size_grp;

  insert into public.item_option_choices (
    item_option_id, restaurant_id, label, price_delta_bani, position, is_default
  ) values
    (size_grp, maison_id, 'Regular', 0,    1, true),
    (size_grp, maison_id, 'Large',   1500, 2, false);

  insert into public.item_options (
    item_id, restaurant_id, name, kind, is_required, position
  ) values (
    item_burrata, maison_id, 'Extras', 'multi', false, 1
  ) returning id into extras_grp;

  insert into public.item_option_choices (
    item_option_id, restaurant_id, label, price_delta_bani, position, is_default
  ) values
    (extras_grp, maison_id, 'Extra basil oil', 500,  1, false),
    (extras_grp, maison_id, 'Anchovies',       1000, 2, false);

  ---------------------------------------------------------------
  -- Tables
  ---------------------------------------------------------------
  insert into public.tables (restaurant_id, code, label, seats) values
    (maison_id, 'T1', 'Window 1', 2),
    (maison_id, 'T2', 'Window 2', 2),
    (maison_id, 'T3', 'Center A', 4),
    (maison_id, 'T4', 'Center B', 4),
    (maison_id, 'T5', 'Booth',    6),
    (maison_id, 'T6', 'Garden',   8);

  raise notice 'Seed complete: Maison id = %', maison_id;
end
$seed$;

-- ============================================================
-- Verification queries — run in the SQL editor or psql:
--   select id, slug, name, currency, is_published from public.restaurants where slug = 'maison';
--   select count(*) from public.categories c
--     join public.restaurants r on r.id = c.restaurant_id where r.slug = 'maison';  -- 3
--   select count(*) from public.items i
--     join public.restaurants r on r.id = i.restaurant_id where r.slug = 'maison';  -- 9
--   select count(*) from public.tables t
--     join public.restaurants r on r.id = t.restaurant_id where r.slug = 'maison';  -- 6
-- Anon test (uses anon key + public_* views):
--   select * from public.public_restaurants where slug = 'maison';                  -- 1 row
-- ============================================================
