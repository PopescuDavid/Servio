-- ============================================================
-- 0008_menu_realtime.sql
--
-- Live menu sync: when the owner mutates any menu row, the diner's open
-- page should reflect the change within ~1s without a manual refresh.
--
-- Design:
--   * `restaurants.menu_version` is a monotonic counter, bumped by triggers
--     on every mutation to items / categories / item_options /
--     item_option_choices for that restaurant.
--   * The diner subscribes to UPDATE on `restaurants` filtered by id.
--     `restaurants` is anon-visible (is_published = true) regardless of
--     individual item availability, which is why we route the signal
--     through it rather than subscribing to the menu tables directly —
--     when `items.is_available` flips to false, anon would never see that
--     CDC event (RLS filters the post-row).
--   * `restaurants` is added to the `supabase_realtime` publication so
--     the anon client actually receives the events.
-- ============================================================

alter table public.restaurants
  add column if not exists menu_version bigint not null default 0;

-- ------------------------------------------------------------
-- Bumper: a SECURITY DEFINER function so triggers running under any role
-- (service_role inserts, authenticated owner updates) can write to
-- restaurants.menu_version without needing direct UPDATE grants.
-- search_path is pinned for safety.
-- ------------------------------------------------------------
create or replace function app.bump_menu_version(p_restaurant_id uuid)
returns void
language sql
security definer
set search_path = app, public, pg_catalog
as $$
  update public.restaurants
     set menu_version = menu_version + 1
   where id = p_restaurant_id;
$$;

revoke execute on function app.bump_menu_version(uuid) from public, anon, authenticated;
-- Only the trigger function (running with table-owner privileges) and
-- service_role need to call this.
grant execute on function app.bump_menu_version(uuid) to service_role;

-- ------------------------------------------------------------
-- Trigger function. Pulls the restaurant_id from new (insert/update) or
-- old (delete) and bumps. Stays SECURITY DEFINER so it can write even if
-- the originating session lacks UPDATE on restaurants directly.
-- ------------------------------------------------------------
create or replace function app.t_bump_menu_version()
returns trigger
language plpgsql
security definer
set search_path = app, public, pg_catalog
as $$
declare
  rid uuid;
begin
  if tg_op = 'DELETE' then
    rid := old.restaurant_id;
  else
    rid := new.restaurant_id;
  end if;
  if rid is not null then
    perform app.bump_menu_version(rid);
  end if;
  return null; -- AFTER trigger; return value ignored.
end;
$$;

-- Idempotent re-create of each trigger.
drop trigger if exists items_bump_menu_version on public.items;
drop trigger if exists categories_bump_menu_version on public.categories;
drop trigger if exists item_options_bump_menu_version on public.item_options;
drop trigger if exists item_option_choices_bump_menu_version on public.item_option_choices;

create trigger items_bump_menu_version
  after insert or update or delete on public.items
  for each row execute function app.t_bump_menu_version();

create trigger categories_bump_menu_version
  after insert or update or delete on public.categories
  for each row execute function app.t_bump_menu_version();

create trigger item_options_bump_menu_version
  after insert or update or delete on public.item_options
  for each row execute function app.t_bump_menu_version();

create trigger item_option_choices_bump_menu_version
  after insert or update or delete on public.item_option_choices
  for each row execute function app.t_bump_menu_version();

-- ------------------------------------------------------------
-- Expose menu_version through the anon-facing public_restaurants view so
-- the diner can hydrate its initial value (used by MenuRealtimeRefresher
-- to ignore stale CDC events that arrive after page load).
-- ------------------------------------------------------------
create or replace view public.public_restaurants
with (security_invoker = true)
as
select
  id, slug, name, brand_mark, currency, locale, timezone,
  theme_overrides, session_mode, is_accepting_orders,
  business_hours, support_email, support_phone, address, city,
  accepts_card, accepts_cash,
  tax_rate_bps, min_order_bani, service_charge_bps,
  menu_version
from public.restaurants
where is_published = true;

grant select on public.public_restaurants to anon, authenticated;

-- ------------------------------------------------------------
-- Add restaurants to the supabase_realtime publication so anon
-- subscribers receive CDC events. Guarded so reruns are safe.
-- ------------------------------------------------------------
do $$
begin
  if exists (
    select 1 from pg_publication where pubname = 'supabase_realtime'
  ) then
    if not exists (
      select 1
        from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'restaurants'
    ) then
      execute 'alter publication supabase_realtime add table public.restaurants';
    end if;
  end if;
end;
$$;
