-- 0035_seed_option_en_translations.sql
--
-- One-off backfill of EN translations for every option group and
-- choice seeded for Maison + Aroma in supabase/seed.sql. Same shape
-- as 0033 (which did this for categories + items): each UPDATE scopes
-- by (restaurant_id, parent_name, option_or_choice_name) so re-runs
-- are idempotent and a future RO rename in the dashboard simply
-- "loses" the seeded translation rather than overwriting an
-- owner-typed value.
--
-- Two option groups in Maison are both named "Mărime" (Pappardelle +
-- Espresso). Disambiguating by parent item is mandatory — without it
-- the Espresso "Standard" / "Mare" choices and the Pappardelle
-- "Simplu" / "Dublu" choices would cross-pollinate via the joined
-- update. Each statement carries the item-name filter on its join.
--
-- The dashboard editor for options doesn't exist yet; when it lands,
-- owner edits in the form take precedence over this migration (which
-- never re-runs once applied).

-- ============================================================
-- Maison
-- ============================================================

-- Option group names
with r as (select id from public.restaurants where slug = 'maison' limit 1)
update public.item_options o
set name_en = v.name_en
from r,
  public.items i,
  (values
    ('Pappardelle',         'Mărime',    'Size'),
    ('Burrata',             'Extra',     'Extras'),
    ('Antricot',            'Gătire',    'Doneness'),
    ('Mămăligă cu brânză',  'Adaos',     'Add-on'),
    ('Espresso',            'Mărime',    'Size'),
    ('Espresso',            'Lapte',     'Milk'),
    ('Vin alb de casă',     'Cantitate', 'Quantity')
  ) as v(item_name, opt_name, name_en)
where o.restaurant_id = r.id
  and i.id = o.item_id
  and i.restaurant_id = r.id
  and i.name = v.item_name
  and o.name = v.opt_name;

-- Option choice labels — Pappardelle / Mărime
with r as (select id from public.restaurants where slug = 'maison' limit 1)
update public.item_option_choices ch
set label_en = v.label_en
from r,
  public.item_options o,
  public.items i,
  (values
    ('Standard', 'Standard'),
    ('Mare',     'Large')
  ) as v(label_ro, label_en)
where ch.restaurant_id = r.id
  and o.id = ch.item_option_id
  and i.id = o.item_id
  and i.name = 'Pappardelle'
  and o.name = 'Mărime'
  and ch.label = v.label_ro;

-- Burrata / Extra
with r as (select id from public.restaurants where slug = 'maison' limit 1)
update public.item_option_choices ch
set label_en = v.label_en
from r,
  public.item_options o,
  public.items i,
  (values
    ('Ulei de busuioc extra', 'Extra basil oil'),
    ('Anșoa',                 'Anchovy')
  ) as v(label_ro, label_en)
where ch.restaurant_id = r.id
  and o.id = ch.item_option_id
  and i.id = o.item_id
  and i.name = 'Burrata'
  and o.name = 'Extra'
  and ch.label = v.label_ro;

-- Antricot / Gătire
with r as (select id from public.restaurants where slug = 'maison' limit 1)
update public.item_option_choices ch
set label_en = v.label_en
from r,
  public.item_options o,
  public.items i,
  (values
    ('În sânge',     'Rare'),
    ('Mediu rar',    'Medium rare'),
    ('Mediu',        'Medium'),
    ('Mediu bine',   'Medium well'),
    ('Bine făcut',   'Well done')
  ) as v(label_ro, label_en)
where ch.restaurant_id = r.id
  and o.id = ch.item_option_id
  and i.id = o.item_id
  and i.name = 'Antricot'
  and o.name = 'Gătire'
  and ch.label = v.label_ro;

-- Mămăligă cu brânză / Adaos
with r as (select id from public.restaurants where slug = 'maison' limit 1)
update public.item_option_choices ch
set label_en = v.label_en
from r,
  public.item_options o,
  public.items i,
  (values
    ('Ou ochi extra', 'Extra fried egg'),
    ('Jumări extra',  'Extra pork rinds')
  ) as v(label_ro, label_en)
where ch.restaurant_id = r.id
  and o.id = ch.item_option_id
  and i.id = o.item_id
  and i.name = 'Mămăligă cu brânză'
  and o.name = 'Adaos'
  and ch.label = v.label_ro;

-- Espresso / Mărime
with r as (select id from public.restaurants where slug = 'maison' limit 1)
update public.item_option_choices ch
set label_en = v.label_en
from r,
  public.item_options o,
  public.items i,
  (values
    ('Simplu', 'Single'),
    ('Dublu',  'Double')
  ) as v(label_ro, label_en)
where ch.restaurant_id = r.id
  and o.id = ch.item_option_id
  and i.id = o.item_id
  and i.name = 'Espresso'
  and o.name = 'Mărime'
  and ch.label = v.label_ro;

-- Espresso / Lapte
with r as (select id from public.restaurants where slug = 'maison' limit 1)
update public.item_option_choices ch
set label_en = v.label_en
from r,
  public.item_options o,
  public.items i,
  (values
    ('Fără lapte',     'No milk'),
    ('Lapte de vacă',  'Cow''s milk'),
    ('Lapte de ovăz',  'Oat milk')
  ) as v(label_ro, label_en)
where ch.restaurant_id = r.id
  and o.id = ch.item_option_id
  and i.id = o.item_id
  and i.name = 'Espresso'
  and o.name = 'Lapte'
  and ch.label = v.label_ro;

-- Vin alb de casă / Cantitate
with r as (select id from public.restaurants where slug = 'maison' limit 1)
update public.item_option_choices ch
set label_en = v.label_en
from r,
  public.item_options o,
  public.items i,
  (values
    ('Pahar 175ml',  '175ml glass'),
    ('Carafă 500ml', '500ml carafe'),
    ('Sticlă 750ml', '750ml bottle')
  ) as v(label_ro, label_en)
where ch.restaurant_id = r.id
  and o.id = ch.item_option_id
  and i.id = o.item_id
  and i.name = 'Vin alb de casă'
  and o.name = 'Cantitate'
  and ch.label = v.label_ro;

-- ============================================================
-- Aroma
-- ============================================================

-- Option group name — Flat white / Lapte
with r as (select id from public.restaurants where slug = 'aroma' limit 1)
update public.item_options o
set name_en = 'Milk'
from r,
  public.items i
where o.restaurant_id = r.id
  and i.id = o.item_id
  and i.restaurant_id = r.id
  and i.name = 'Flat white'
  and o.name = 'Lapte';

-- Option choice labels — Flat white / Lapte
with r as (select id from public.restaurants where slug = 'aroma' limit 1)
update public.item_option_choices ch
set label_en = v.label_en
from r,
  public.item_options o,
  public.items i,
  (values
    ('Lapte de vacă',    'Cow''s milk'),
    ('Lapte de ovăz',    'Oat milk'),
    ('Lapte de migdale', 'Almond milk'),
    ('Lapte de soia',    'Soy milk')
  ) as v(label_ro, label_en)
where ch.restaurant_id = r.id
  and o.id = ch.item_option_id
  and i.id = o.item_id
  and i.name = 'Flat white'
  and o.name = 'Lapte'
  and ch.label = v.label_ro;
