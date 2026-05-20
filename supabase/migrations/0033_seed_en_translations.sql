-- 0033_seed_en_translations.sql
--
-- One-off bulk-translate the v1 seed data (Maison + Aroma) into
-- English so foreign diners who land on /r/maison or /r/aroma can read
-- the entire menu in EN immediately, without the owner having to type
-- every translation. After this migration the columns are no longer
-- empty for those two restaurants.
--
-- Translations are scoped by `WHERE restaurant_id = ... AND name = ...`
-- so re-running the migration is idempotent and survives any future
-- name edit (mismatched name → row skipped, no overwrite).
--
-- New restaurants get their EN columns from the dashboard form on
-- save, exactly as before. This migration only touches Maison + Aroma.
-- If the owner later edits a row's EN translation in the dashboard,
-- their edit wins (the migration doesn't run again).

-- ---------- Maison -------------------------------------------------------

with r as (select id from public.restaurants where slug = 'maison' limit 1)
update public.categories c
set name_en = v.name_en,
    tagline_en = v.tagline_en
from r,
  (values
    ('Aperitive',          'Starters',        'Delicate openings, bold flavours.'),
    ('Băuturi',            'Drinks',          'Local picks and classics.'),
    ('Feluri principale',  'Main courses',    'Wood-fired. Simple, perfect.'),
    ('Deserturi',          'Desserts',        'Made fresh every morning.')
  ) as v(name_ro, name_en, tagline_en)
where c.restaurant_id = r.id
  and c.name = v.name_ro;

with r as (select id from public.restaurants where slug = 'maison' limit 1)
update public.items i
set name_en = v.name_en,
    description_en = v.description_en,
    tag_en = v.tag_en
from r,
  (values
    -- Aperitive
    ('Burrata',                    'Burrata',                       'Heirloom tomatoes, basil oil, sea salt.',                 'Seasonal'),
    ('Tartar de ton',              'Tuna tartare',                  'Avocado, yuzu, sesame.',                                  NULL),
    ('Sfeclă coaptă',              'Roasted beetroot',              'Whipped feta, pistachios, mint.',                         'Vegetarian'),
    ('Salată Boeuf',               'Beef salad',                    'House-made mayonnaise, pickles, slow-cooked beef.',       NULL),
    ('Pâine de casă',              'House-made bread',              'Hand-churned butter, Maldon salt.',                       NULL),
    -- Băuturi
    ('Espresso',                   'Espresso',                      'Single-origin beans, Italian roast.',                      NULL),
    ('Cappuccino',                 'Cappuccino',                    'Steamed milk, dense foam.',                                NULL),
    ('Limonadă cu cimbrișor',      'Thyme lemonade',                'Fresh-squeezed, lightly sweet.',                           'Vegan'),
    ('Vin alb de casă',            'House white wine',              'Fetească Regală, dry, chilled.',                           NULL),
    ('Bere artizanală',            'Craft beer',                    'Local IPA, 6.2%.',                                         NULL),
    -- Feluri principale
    ('Antricot',                   'Ribeye steak',                  '30-day aged, bone-marrow butter.',                         'Chef''s pick'),
    ('Biban de mare',              'Sea bass',                      'Fennel, olives, preserved lemon.',                         NULL),
    ('Pappardelle',                'Pappardelle',                   'Lamb ragù, slow-cooked 12 hours.',                         NULL),
    ('Sarmale cu mămăligă',        'Sarmale with polenta',          'Sour-cabbage rolls, farm sour cream.',                     'Traditional'),
    ('Mămăligă cu brânză',         'Polenta with cheese',           'Sheep''s milk cheese, fried egg, pork rinds.',             NULL),
    ('Mușchi de vită Wellington',  'Beef Wellington',               'Puff pastry, mushroom duxelles, demi-glace.',              NULL),
    -- Deserturi
    ('Tiramisu',                   'Tiramisu',                      'Espresso, mascarpone, cocoa.',                             NULL),
    ('Papanași',                   'Papanași (Romanian doughnuts)', 'Sour cream, blueberry jam, sweet cheese.',                 'House favourite'),
    ('Fondant de ciocolată',       'Chocolate fondant',             'Salted caramel, vanilla ice cream.',                       NULL)
  ) as v(name_ro, name_en, description_en, tag_en)
where i.restaurant_id = r.id
  and i.name = v.name_ro;

-- ---------- Aroma --------------------------------------------------------

with r as (select id from public.restaurants where slug = 'aroma' limit 1)
update public.categories c
set name_en = v.name_en,
    tagline_en = v.tagline_en
from r,
  (values
    ('Cafea',     'Coffee', 'Local beans, roasted weekly.'),
    ('Bake-uri',  'Bakes',  'Baked fresh every morning.')
  ) as v(name_ro, name_en, tagline_en)
where c.restaurant_id = r.id
  and c.name = v.name_ro;

with r as (select id from public.restaurants where slug = 'aroma' limit 1)
update public.items i
set name_en = v.name_en,
    description_en = v.description_en,
    tag_en = v.tag_en
from r,
  (values
    -- Cafea
    ('Flat white',     'Flat white',     'Double espresso, fine microfoam.',          NULL),
    ('Cortado',        'Cortado',        'Espresso and milk in equal parts.',         NULL),
    ('Filter V60',     'V60 pour-over',  'Single-origin beans, rotated weekly.',      'Single origin'),
    ('Chai latte',     'Chai latte',     'House blend, steamed milk.',                NULL),
    -- Bake-uri
    ('Croissant',      'Croissant',      'Butter laminated, baked at 7 a.m.',         NULL),
    ('Banana bread',   'Banana bread',   'With pecans, gluten-free.',                 'Gluten-free')
  ) as v(name_ro, name_en, description_en, tag_en)
where i.restaurant_id = r.id
  and i.name = v.name_ro;
