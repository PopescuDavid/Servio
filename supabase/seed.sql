-- ============================================================
-- seed.sql — Demo restaurants (Bucharest)
--
-- Two tenants:
--   * "maison" — refined dining; staff_open_required; full menu
--   * "aroma"  — coffee shop;   auto_open_on_scan;   small menu
--
-- Idempotent AND owner-binding-safe:
--   * Restaurant rows are UPSERTED (never deleted).
--   * Menu child tables (categories, items, options, choices, tables) are
--     wiped scoped by restaurant_id and re-inserted.
--   * The `restaurant_members` rows that bind your user to Maison/Aroma
--     survive re-runs. This matters because deleting a restaurant would
--     trigger `guard_last_owner` on cascade and also nuke your owner row.
--
-- Owner accounts are NOT created here. Sign up via the auth UI, then run
-- the bootstrap SQL at the bottom of this file to bind your user as owner
-- of both demo restaurants. After that, you can re-run this seed any time
-- without losing your bindings.
-- ============================================================

do $seed$
declare
  maison_id        uuid;
  aroma_id         uuid;
  cat_starters     uuid;
  cat_mains        uuid;
  cat_desserts     uuid;
  cat_drinks       uuid;
  cat_aroma_coffee uuid;
  cat_aroma_bakes  uuid;
  item_burrata     uuid;
  item_pappardelle uuid;
  item_ribeye      uuid;
  item_mamaliga    uuid;
  item_espresso    uuid;
  item_house_wine  uuid;
  item_aroma_flat  uuid;
  size_grp         uuid;
  extras_grp       uuid;
  doneness_grp     uuid;
  egg_grp          uuid;
  coffee_size_grp  uuid;
  milk_grp         uuid;
  wine_size_grp    uuid;
  aroma_milk_grp   uuid;
begin
  ---------------------------------------------------------------
  -- TENANT 1 — Maison (full-service restaurant, staff_open_required)
  -- Upsert restaurant row (preserves restaurant_members).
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
    'Strada Dianei 4', 'București',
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
  on conflict (slug) do update set
    name = excluded.name,
    brand_mark = excluded.brand_mark,
    address = excluded.address,
    city = excluded.city,
    support_email = excluded.support_email,
    support_phone = excluded.support_phone,
    business_hours = excluded.business_hours,
    session_mode = excluded.session_mode,
    session_default_minutes = excluded.session_default_minutes,
    is_published = excluded.is_published,
    is_accepting_orders = excluded.is_accepting_orders,
    accepts_card = excluded.accepts_card,
    accepts_cash = excluded.accepts_cash
  returning id into maison_id;

  ---------------------------------------------------------------
  -- Wipe Maison's menu data (preserves restaurants + restaurant_members)
  ---------------------------------------------------------------
  -- order_items + orders cascade from items only if there are any; in dev
  -- there usually aren't. Restrict-FK from orders to table_sessions means
  -- we must also avoid orphaning. For safety, wipe orders too.
  delete from public.order_items         where restaurant_id = maison_id;
  delete from public.orders              where restaurant_id = maison_id;
  delete from public.table_sessions      where restaurant_id = maison_id;
  delete from public.item_option_choices where restaurant_id = maison_id;
  delete from public.item_options        where restaurant_id = maison_id;
  delete from public.items               where restaurant_id = maison_id;
  delete from public.categories          where restaurant_id = maison_id;
  delete from public.tables              where restaurant_id = maison_id;

  ---------------------------------------------------------------
  -- Categories — alternating tile themes
  ---------------------------------------------------------------
  insert into public.categories (restaurant_id, name, tagline, theme, hero_img_colors, position) values
    (maison_id, 'Aperitive', 'Începuturi delicate, arome curajoase.', 'light',     array['#f9e4c8','#f5b97e'], 1),
    (maison_id, 'Feluri principale', 'Pe lemne. Simplu, perfect.',    'dark',      array['#3a2018','#7a3a20'], 2),
    (maison_id, 'Deserturi', 'Făcute proaspăt în fiecare dimineață.',  'parchment', array['#fce4d8','#d8a098'], 3),
    (maison_id, 'Băuturi', 'Selecții locale și clasice.',              'light',     array['#cfe1e8','#7a9fb0'], 4);

  select id into cat_starters from public.categories where restaurant_id = maison_id and name = 'Aperitive';
  select id into cat_mains    from public.categories where restaurant_id = maison_id and name = 'Feluri principale';
  select id into cat_desserts from public.categories where restaurant_id = maison_id and name = 'Deserturi';
  select id into cat_drinks   from public.categories where restaurant_id = maison_id and name = 'Băuturi';

  ---------------------------------------------------------------
  -- Items (prices in bani; 100 bani = 1 RON)
  ---------------------------------------------------------------
  -- Aperitive (kitchen)
  insert into public.items (restaurant_id, category_id, name, description, price_bani, tag, img_colors, station, position, allergens, weight_grams, volume_ml) values
    (maison_id, cat_starters, 'Burrata',
     'Roșii heirloom, ulei de busuioc, sare de mare.',
     6500, 'De sezon', array['#fff8e1','#f4d28a'], 'kitchen', 1,
     array['dairy']::text[], 180, null),
    (maison_id, cat_starters, 'Tartar de ton',
     'Avocado, yuzu, susan.',
     8500, null, array['#fde2c8','#e88a5a'], 'kitchen', 2,
     array['fish','sesame']::text[], 120, null),
    (maison_id, cat_starters, 'Sfeclă coaptă',
     'Feta bătută, fistic, mentă.',
     5500, 'Vegetarian', array['#f4c0c8','#a83a4a'], 'kitchen', 3,
     array['dairy','nuts']::text[], 200, null),
    (maison_id, cat_starters, 'Salată Boeuf',
     'Maioneză de casă, murături, vită fiartă lent.',
     4800, null, array['#e8e4b8','#a8a070'], 'kitchen', 4,
     array['eggs','mustard','celery']::text[], 220, null),
    (maison_id, cat_starters, 'Pâine de casă',
     'Unt presat, sare Maldon.',
     1500, null, array['#e8d4a8','#a87830'], 'kitchen', 5,
     array['gluten','dairy']::text[], 150, null),

    -- Feluri principale (kitchen)
    (maison_id, cat_mains, 'Antricot',
     'Maturat 30 zile, unt cu măduvă.',
     19500, 'Alegerea bucătarului', array['#5a2a18','#a04020'], 'kitchen', 1,
     array['dairy']::text[], 350, null),
    (maison_id, cat_mains, 'Biban de mare',
     'Fenicul, măsline, lămâie confiată.',
     14500, null, array['#e8e8d8','#b8c0a8'], 'kitchen', 2,
     array['fish']::text[], 300, null),
    (maison_id, cat_mains, 'Pappardelle',
     'Ragu de miel, gătit 12 ore.',
     10500, null, array['#f9c784','#e07040'], 'kitchen', 3,
     array['gluten','eggs']::text[], 250, null),
    (maison_id, cat_mains, 'Sarmale cu mămăligă',
     'Foi de varză murată, smântână de fermă.',
     7800, 'Tradițional', array['#c8b078','#785020'], 'kitchen', 4,
     array['dairy','eggs']::text[], 400, null),
    (maison_id, cat_mains, 'Mămăligă cu brânză',
     'Brânză de burduf, ou ochi, jumări.',
     5500, null, array['#f4d878','#a87830'], 'kitchen', 5,
     array['dairy','eggs']::text[], 350, null),
    -- One unavailable item to verify the public_items view filter
    (maison_id, cat_mains, 'Mușchi de vită Wellington',
     'Foietaj, duxelles de ciuperci, sos demi-glace.',
     22000, null, array['#3a2010','#8a4020'], 'kitchen', 6,
     array['gluten','eggs','dairy']::text[], 320, null),

    -- Deserturi (kitchen)
    (maison_id, cat_desserts, 'Tiramisu',
     'Espresso, mascarpone, cacao.',
     3800, null, array['#e8c8a8','#8a5028'], 'kitchen', 1,
     array['dairy','eggs','gluten']::text[], 140, null),
    (maison_id, cat_desserts, 'Papanași',
     'Smântână, dulceață de afine, brânză dulce.',
     4200, 'Preferatul casei', array['#e8d8c0','#a05050'], 'kitchen', 2,
     array['dairy','eggs','gluten']::text[], 220, null),
    (maison_id, cat_desserts, 'Fondant de ciocolată',
     'Caramel sărat, înghețată de vanilie.',
     4500, null, array['#5a3020','#2a1810'], 'kitchen', 3,
     array['dairy','eggs','gluten']::text[], 130, null),

    -- Băuturi (bar station — proves bar routing for KDS later)
    (maison_id, cat_drinks, 'Espresso',
     'Boabe single origin, prăjire italiană.',
     1200, null, array['#3a1f10','#1a0f08'], 'bar', 1, array[]::text[], null, 30),
    (maison_id, cat_drinks, 'Cappuccino',
     'Lapte aburit, spumă densă.',
     1500, null, array['#c8a878','#5a3a20'], 'bar', 2, array['dairy']::text[], null, 200),
    (maison_id, cat_drinks, 'Limonadă cu cimbrișor',
     'Stoarsă pe loc, ușor dulce.',
     1800, 'Vegan', array['#e8f0c0','#a8c050'], 'bar', 3, array[]::text[], null, 350),
    (maison_id, cat_drinks, 'Vin alb de casă',
     'Fetească regală, sec, rece.',
     2500, null, array['#f4e8c0','#c8a850'], 'bar', 4, array['sulphites']::text[], null, 175),
    (maison_id, cat_drinks, 'Bere artizanală',
     'IPA local, 6.2%.',
     2200, null, array['#f4c878','#a87020'], 'bar', 5, array['gluten']::text[], null, 500);

  -- Hide one item (tests the view filter)
  update public.items set is_available = false
   where restaurant_id = maison_id and name = 'Mușchi de vită Wellington';

  -- Capture ids needed for options
  select id into item_burrata     from public.items where restaurant_id = maison_id and name = 'Burrata';
  select id into item_pappardelle from public.items where restaurant_id = maison_id and name = 'Pappardelle';
  select id into item_ribeye      from public.items where restaurant_id = maison_id and name = 'Antricot';
  select id into item_mamaliga    from public.items where restaurant_id = maison_id and name = 'Mămăligă cu brânză';
  select id into item_espresso    from public.items where restaurant_id = maison_id and name = 'Espresso';
  select id into item_house_wine  from public.items where restaurant_id = maison_id and name = 'Vin alb de casă';

  ---------------------------------------------------------------
  -- Option groups + choices (Maison)
  ---------------------------------------------------------------
  insert into public.item_options (item_id, restaurant_id, name, kind, is_required, position) values
    (item_pappardelle, maison_id, 'Mărime', 'single', true, 1)
    returning id into size_grp;
  insert into public.item_option_choices (item_option_id, restaurant_id, label, price_delta_bani, position, is_default) values
    (size_grp, maison_id, 'Standard', 0,    1, true),
    (size_grp, maison_id, 'Mare',     1500, 2, false);

  insert into public.item_options (item_id, restaurant_id, name, kind, is_required, position) values
    (item_burrata, maison_id, 'Extra', 'multi', false, 1)
    returning id into extras_grp;
  insert into public.item_option_choices (item_option_id, restaurant_id, label, price_delta_bani, position, is_default) values
    (extras_grp, maison_id, 'Ulei de busuioc extra', 500,  1, false),
    (extras_grp, maison_id, 'Anșoa',                  1000, 2, false);

  insert into public.item_options (item_id, restaurant_id, name, kind, is_required, position) values
    (item_ribeye, maison_id, 'Gătire', 'single', true, 1)
    returning id into doneness_grp;
  insert into public.item_option_choices (item_option_id, restaurant_id, label, price_delta_bani, position, is_default) values
    (doneness_grp, maison_id, 'În sânge',      0, 1, false),
    (doneness_grp, maison_id, 'Mediu rar',     0, 2, true),
    (doneness_grp, maison_id, 'Mediu',         0, 3, false),
    (doneness_grp, maison_id, 'Mediu bine',    0, 4, false),
    (doneness_grp, maison_id, 'Bine făcut',    0, 5, false);

  insert into public.item_options (item_id, restaurant_id, name, kind, is_required, position) values
    (item_mamaliga, maison_id, 'Adaos', 'multi', false, 1)
    returning id into egg_grp;
  insert into public.item_option_choices (item_option_id, restaurant_id, label, price_delta_bani, position, is_default) values
    (egg_grp, maison_id, 'Ou ochi extra', 400, 1, false),
    (egg_grp, maison_id, 'Jumări extra',  600, 2, false);

  insert into public.item_options (item_id, restaurant_id, name, kind, is_required, position) values
    (item_espresso, maison_id, 'Mărime', 'single', true,  1)
    returning id into coffee_size_grp;
  insert into public.item_option_choices (item_option_id, restaurant_id, label, price_delta_bani, position, is_default) values
    (coffee_size_grp, maison_id, 'Simplu', 0,   1, true),
    (coffee_size_grp, maison_id, 'Dublu',  500, 2, false);

  insert into public.item_options (item_id, restaurant_id, name, kind, is_required, position) values
    (item_espresso, maison_id, 'Lapte', 'single', false, 2)
    returning id into milk_grp;
  insert into public.item_option_choices (item_option_id, restaurant_id, label, price_delta_bani, position, is_default) values
    (milk_grp, maison_id, 'Fără lapte',     0,   1, true),
    (milk_grp, maison_id, 'Lapte de vacă',  300, 2, false),
    (milk_grp, maison_id, 'Lapte de ovăz',  500, 3, false);

  insert into public.item_options (item_id, restaurant_id, name, kind, is_required, position) values
    (item_house_wine, maison_id, 'Cantitate', 'single', true, 1)
    returning id into wine_size_grp;
  insert into public.item_option_choices (item_option_id, restaurant_id, label, price_delta_bani, position, is_default) values
    (wine_size_grp, maison_id, 'Pahar 175ml',   0,    1, true),
    (wine_size_grp, maison_id, 'Carafă 500ml', 2500, 2, false),
    (wine_size_grp, maison_id, 'Sticlă 750ml', 4000, 3, false);

  ---------------------------------------------------------------
  -- Tables (Maison) — mixed seating
  ---------------------------------------------------------------
  insert into public.tables (restaurant_id, code, label, seats) values
    (maison_id, 'T1', 'Geam 1',   2),
    (maison_id, 'T2', 'Geam 2',   2),
    (maison_id, 'T3', 'Centru A', 4),
    (maison_id, 'T4', 'Centru B', 4),
    (maison_id, 'T5', 'Cabină',   6),
    (maison_id, 'T6', 'Grădină',  8),
    (maison_id, 'B1', 'Bar 1',    2),
    (maison_id, 'B2', 'Bar 2',    2);

  ---------------------------------------------------------------
  -- TENANT 2 — Aroma (coffee shop, auto_open_on_scan)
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
    'aroma', 'Aroma', '☕︎ Aroma',
    'ron', 'ro-RO', 'Europe/Bucharest', 'RO',
    900, null,
    'Strada Smârdan 18', 'București',
    'buna@aroma.cafe', '+40 21 555 0188',
    jsonb_build_object(
      'mon', jsonb_build_array(jsonb_build_object('open','07:30','close','21:00')),
      'tue', jsonb_build_array(jsonb_build_object('open','07:30','close','21:00')),
      'wed', jsonb_build_array(jsonb_build_object('open','07:30','close','21:00')),
      'thu', jsonb_build_array(jsonb_build_object('open','07:30','close','21:00')),
      'fri', jsonb_build_array(jsonb_build_object('open','07:30','close','22:00')),
      'sat', jsonb_build_array(jsonb_build_object('open','08:00','close','22:00')),
      'sun', jsonb_build_array(jsonb_build_object('open','08:00','close','20:00'))
    ),
    'auto_open_on_scan', 30,
    1500, 0,
    true, true,
    true, true
  )
  on conflict (slug) do update set
    name = excluded.name,
    brand_mark = excluded.brand_mark,
    address = excluded.address,
    city = excluded.city,
    support_email = excluded.support_email,
    support_phone = excluded.support_phone,
    business_hours = excluded.business_hours,
    session_mode = excluded.session_mode,
    session_default_minutes = excluded.session_default_minutes,
    min_order_bani = excluded.min_order_bani,
    is_published = excluded.is_published,
    is_accepting_orders = excluded.is_accepting_orders,
    accepts_card = excluded.accepts_card,
    accepts_cash = excluded.accepts_cash
  returning id into aroma_id;

  ---------------------------------------------------------------
  -- Wipe Aroma's menu data
  ---------------------------------------------------------------
  delete from public.order_items         where restaurant_id = aroma_id;
  delete from public.orders              where restaurant_id = aroma_id;
  delete from public.table_sessions      where restaurant_id = aroma_id;
  delete from public.item_option_choices where restaurant_id = aroma_id;
  delete from public.item_options        where restaurant_id = aroma_id;
  delete from public.items               where restaurant_id = aroma_id;
  delete from public.categories          where restaurant_id = aroma_id;
  delete from public.tables              where restaurant_id = aroma_id;

  insert into public.categories (restaurant_id, name, tagline, theme, hero_img_colors, position) values
    (aroma_id, 'Cafea',    'Boabe locale, prăjite săptămânal.',          'parchment', array['#e8d4b8','#8a5a30'], 1),
    (aroma_id, 'Bake-uri', 'Făcute la cuptor în fiecare dimineață.',      'light',     array['#f4e0c8','#c8a070'], 2);

  select id into cat_aroma_coffee from public.categories where restaurant_id = aroma_id and name = 'Cafea';
  select id into cat_aroma_bakes  from public.categories where restaurant_id = aroma_id and name = 'Bake-uri';

  insert into public.items (restaurant_id, category_id, name, description, price_bani, tag, img_colors, station, position, allergens, weight_grams, volume_ml) values
    (aroma_id, cat_aroma_coffee, 'Flat white',  'Espresso dublu, microspumă fină.',     1800, null,           array['#c8a878','#5a3a20'], 'bar',     1, array['dairy']::text[], null, 200),
    (aroma_id, cat_aroma_coffee, 'Cortado',     'Espresso + lapte în părți egale.',     1600, null,           array['#c8a070','#5a3818'], 'bar',     2, array['dairy']::text[], null, 120),
    (aroma_id, cat_aroma_coffee, 'Filter V60',  'Boabe single origin, schimbate săptămânal.', 1700, 'Single origin', array['#a87830','#5a3010'], 'bar', 3, array[]::text[], null, 250),
    (aroma_id, cat_aroma_coffee, 'Chai latte',  'Mix de casă, lapte aburit.',           1900, null,           array['#d8a868','#8a5a30'], 'bar',     4, array['dairy']::text[], null, 300),
    (aroma_id, cat_aroma_bakes,  'Croissant',   'Foietaj cu unt, copt la 07:00.',       1200, null,           array['#f4e0a8','#c89048'], 'kitchen', 1, array['gluten','dairy','eggs']::text[], 80, null),
    (aroma_id, cat_aroma_bakes,  'Banana bread','Cu nucă pecan, fără gluten.',          1500, 'Fără gluten',  array['#e8c890','#a86838'], 'kitchen', 2, array['eggs','nuts']::text[], 120, null);

  select id into item_aroma_flat from public.items where restaurant_id = aroma_id and name = 'Flat white';
  insert into public.item_options (item_id, restaurant_id, name, kind, is_required, position) values
    (item_aroma_flat, aroma_id, 'Lapte', 'single', false, 1)
    returning id into aroma_milk_grp;
  insert into public.item_option_choices (item_option_id, restaurant_id, label, price_delta_bani, position, is_default) values
    (aroma_milk_grp, aroma_id, 'Lapte de vacă',    0,   1, true),
    (aroma_milk_grp, aroma_id, 'Lapte de ovăz',    400, 2, false),
    (aroma_milk_grp, aroma_id, 'Lapte de migdale', 400, 3, false),
    (aroma_milk_grp, aroma_id, 'Lapte de soia',    300, 4, false);

  insert into public.tables (restaurant_id, code, label, seats) values
    (aroma_id, 'A1', 'Vitrină 1', 2),
    (aroma_id, 'A2', 'Vitrină 2', 2),
    (aroma_id, 'A3', 'Comună',    6),
    (aroma_id, 'A4', 'Terasă 1',  4),
    (aroma_id, 'A5', 'Terasă 2',  4);

  raise notice 'Seed complete: Maison = %, Aroma = %', maison_id, aroma_id;
end
$seed$;

-- ============================================================
-- One-time owner bootstrap (run separately after signing up).
-- Replace the email and run in the SQL Editor:
--
--   insert into public.restaurant_members (restaurant_id, user_id, role)
--   select r.id, u.id, 'owner'
--     from public.restaurants r, auth.users u
--    where r.slug in ('maison','aroma') and u.email = 'you@example.com'
--   on conflict (restaurant_id, user_id) do nothing;
--
-- ============================================================
