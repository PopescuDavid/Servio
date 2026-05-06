-- ============================================================
-- 0002_rls.sql — helpers, public views, RLS enable + policies, grants.
--
-- Security model:
--   * Default-deny: RLS enabled on every public table; no matching policy = no access.
--   * Anon never queries base tables. Only `public_*` views are granted to anon.
--   * Helper functions live in the private `app` schema (not in PostgREST `db_schemas`).
--   * SECURITY DEFINER functions pin search_path = app, public, pg_catalog.
--   * Diner order writes go through the service-role server action — RLS bypassed there,
--     tenancy re-enforced in app code + tenant-match triggers from 0001_init.sql.
-- ============================================================

-- -----------------------------------------------------------------
-- Lock down the public schema for the `anon` role.
-- (`authenticated` keeps its default usage; per-table grants below.)
-- -----------------------------------------------------------------
revoke all on schema public from public;
revoke all privileges on all tables    in schema public from public;
revoke all privileges on all sequences in schema public from public;
revoke all privileges on all functions in schema public from public;

revoke all on schema public from anon;
revoke all privileges on all tables    in schema public from anon;
revoke all privileges on all sequences in schema public from anon;
revoke all privileges on all functions in schema public from anon;

-- Authenticated users get baseline schema usage; per-table grants follow.
grant usage on schema public to authenticated;

-- Anon needs USAGE on `public` so it can see the public_* views we grant below,
-- but it gets ZERO grants on the base tables.
grant usage on schema public to anon;

-- The `app` schema must NEVER be exposed via PostgREST. We do not grant USAGE
-- on it to anon/authenticated. Service-role / superuser usage only.
revoke all on schema app from public;
revoke all on schema app from anon;
revoke all on schema app from authenticated;

-- -----------------------------------------------------------------
-- Helper functions (in `app` schema)
-- -----------------------------------------------------------------

-- SHA-256 hash a raw token. Server actions hash the cookie before lookup.
create or replace function app.hash_token(raw bytea)
returns bytea
language sql
immutable
parallel safe
set search_path = app, public, extensions, pg_catalog
as $$
  select digest(raw, 'sha256');
$$;

-- Is auth.uid() a member of this restaurant?
create or replace function app.is_member_of(p_restaurant_id uuid)
returns boolean
language sql
stable
security definer
set search_path = app, public, pg_catalog
as $$
  select exists (
    select 1 from public.restaurant_members
    where restaurant_id = p_restaurant_id
      and user_id = auth.uid()
  );
$$;

-- Role of auth.uid() in this restaurant (NULL if not a member).
create or replace function app.member_role(p_restaurant_id uuid)
returns public.member_role
language sql
stable
security definer
set search_path = app, public, pg_catalog
as $$
  select role from public.restaurant_members
   where restaurant_id = p_restaurant_id
     and user_id = auth.uid()
   limit 1;
$$;

-- Does auth.uid() have any of the supplied roles in this restaurant?
create or replace function app.has_any_role(
  p_restaurant_id uuid,
  p_roles public.member_role[]
)
returns boolean
language sql
stable
security definer
set search_path = app, public, pg_catalog
as $$
  select exists (
    select 1 from public.restaurant_members
    where restaurant_id = p_restaurant_id
      and user_id = auth.uid()
      and role = any(p_roles)
  );
$$;

-- Bulk-expire active sessions whose expires_at has passed. Called by pg_cron.
create or replace function app.expire_old_sessions()
returns integer
language plpgsql
security definer
set search_path = app, public, pg_catalog
as $$
declare
  affected int;
begin
  with updated as (
    update public.table_sessions
       set status     = 'expired',
           closed_at  = now()
     where status     = 'active'
       and expires_at < now()
     returning 1
  )
  select count(*) into affected from updated;
  return coalesce(affected, 0);
end;
$$;

-- Append a row to audit_events. SECURITY DEFINER so callers don't need
-- direct INSERT on the table.
create or replace function app.audit(
  p_event_type    text,
  p_restaurant_id uuid,
  p_target_table  text,
  p_target_id     uuid,
  p_payload       jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = app, public, pg_catalog
as $$
declare
  new_id uuid;
begin
  insert into public.audit_events (
    restaurant_id, actor_user_id, event_type, target_table, target_id, payload
  ) values (
    p_restaurant_id, auth.uid(), p_event_type, p_target_table, p_target_id, p_payload
  )
  returning id into new_id;
  return new_id;
end;
$$;

-- Lock down EXECUTE on every helper. Re-grant explicitly.
revoke execute on function app.hash_token(bytea)                          from public, anon, authenticated;
revoke execute on function app.is_member_of(uuid)                         from public, anon, authenticated;
revoke execute on function app.member_role(uuid)                          from public, anon, authenticated;
revoke execute on function app.has_any_role(uuid, public.member_role[])   from public, anon, authenticated;
revoke execute on function app.expire_old_sessions()                      from public, anon, authenticated;
revoke execute on function app.audit(text, uuid, text, uuid, jsonb)       from public, anon, authenticated;

-- Re-grant to the only callers that should ever invoke them.
grant execute on function app.is_member_of(uuid)                          to authenticated;
grant execute on function app.member_role(uuid)                           to authenticated;
grant execute on function app.has_any_role(uuid, public.member_role[])    to authenticated;
grant execute on function app.audit(text, uuid, text, uuid, jsonb)        to authenticated, service_role;
grant execute on function app.expire_old_sessions()                       to service_role;
grant execute on function app.hash_token(bytea)                           to service_role;

-- -----------------------------------------------------------------
-- Enable RLS everywhere. Default-deny.
-- -----------------------------------------------------------------
alter table public.restaurants          enable row level security;
alter table public.restaurant_members   enable row level security;
alter table public.categories           enable row level security;
alter table public.items                enable row level security;
alter table public.item_options         enable row level security;
alter table public.item_option_choices  enable row level security;
alter table public.tables               enable row level security;
alter table public.table_sessions       enable row level security;
alter table public.orders               enable row level security;
alter table public.order_items          enable row level security;
alter table public.audit_events         enable row level security;

-- Force RLS even for table owners (so service_role still bypasses by being a
-- superuser-equivalent role with bypassrls = true, but no other role escapes).
alter table public.restaurants          force row level security;
alter table public.restaurant_members   force row level security;
alter table public.categories           force row level security;
alter table public.items                force row level security;
alter table public.item_options         force row level security;
alter table public.item_option_choices  force row level security;
alter table public.tables               force row level security;
alter table public.table_sessions       force row level security;
alter table public.orders               force row level security;
alter table public.order_items          force row level security;
alter table public.audit_events         force row level security;

-- -----------------------------------------------------------------
-- Authenticated grants on base tables. Anon gets NONE.
-- (RLS still gates the rows; grants only enable the operation type.)
-- -----------------------------------------------------------------
grant select         on public.restaurants         to authenticated;
grant update         on public.restaurants         to authenticated;
grant select, insert, update, delete on public.restaurant_members  to authenticated;
grant select, insert, update, delete on public.categories          to authenticated;
grant select, insert, update, delete on public.items               to authenticated;
grant select, insert, update, delete on public.item_options        to authenticated;
grant select, insert, update, delete on public.item_option_choices to authenticated;
grant select, insert, update, delete on public.tables              to authenticated;
grant select, insert, update, delete on public.table_sessions      to authenticated;
grant select, insert, update, delete on public.orders              to authenticated;
grant select, insert, update         on public.order_items         to authenticated;
grant select                          on public.audit_events       to authenticated;

-- ============================================================
-- RLS POLICIES
-- ============================================================

-- ----- restaurants ------------------------------------------------
-- Anon does not get base-table access — they read from public_restaurants view.
-- Authenticated members can SELECT their restaurants. Owners/managers can UPDATE.
-- INSERT/DELETE is service-role only (provisioning).
create policy restaurants_select_member
  on public.restaurants for select to authenticated
  using (app.is_member_of(id));

create policy restaurants_update_owner_manager
  on public.restaurants for update to authenticated
  using (app.has_any_role(id, array['owner','manager']::public.member_role[]))
  with check (app.has_any_role(id, array['owner','manager']::public.member_role[]));

-- ----- restaurant_members -----------------------------------------
create policy members_select_member
  on public.restaurant_members for select to authenticated
  using (app.is_member_of(restaurant_id));

create policy members_insert_owner
  on public.restaurant_members for insert to authenticated
  with check (app.has_any_role(restaurant_id, array['owner']::public.member_role[]));

create policy members_update_owner
  on public.restaurant_members for update to authenticated
  using (app.has_any_role(restaurant_id, array['owner']::public.member_role[]))
  with check (app.has_any_role(restaurant_id, array['owner']::public.member_role[]));

create policy members_delete_owner
  on public.restaurant_members for delete to authenticated
  using (app.has_any_role(restaurant_id, array['owner']::public.member_role[]));

-- ----- categories / items / options / option_choices --------------
-- Reads: any member of the restaurant.
-- Writes: owner + manager.
create policy categories_select_member
  on public.categories for select to authenticated
  using (app.is_member_of(restaurant_id));
create policy categories_write_owner_manager
  on public.categories for all to authenticated
  using (app.has_any_role(restaurant_id, array['owner','manager']::public.member_role[]))
  with check (app.has_any_role(restaurant_id, array['owner','manager']::public.member_role[]));

create policy items_select_member
  on public.items for select to authenticated
  using (app.is_member_of(restaurant_id));
create policy items_write_owner_manager
  on public.items for all to authenticated
  using (app.has_any_role(restaurant_id, array['owner','manager']::public.member_role[]))
  with check (app.has_any_role(restaurant_id, array['owner','manager']::public.member_role[]));

create policy item_options_select_member
  on public.item_options for select to authenticated
  using (app.is_member_of(restaurant_id));
create policy item_options_write_owner_manager
  on public.item_options for all to authenticated
  using (app.has_any_role(restaurant_id, array['owner','manager']::public.member_role[]))
  with check (app.has_any_role(restaurant_id, array['owner','manager']::public.member_role[]));

create policy item_option_choices_select_member
  on public.item_option_choices for select to authenticated
  using (app.is_member_of(restaurant_id));
create policy item_option_choices_write_owner_manager
  on public.item_option_choices for all to authenticated
  using (app.has_any_role(restaurant_id, array['owner','manager']::public.member_role[]))
  with check (app.has_any_role(restaurant_id, array['owner','manager']::public.member_role[]));

-- ----- tables -----------------------------------------------------
create policy tables_select_member
  on public.tables for select to authenticated
  using (app.is_member_of(restaurant_id));
create policy tables_write_owner_manager
  on public.tables for all to authenticated
  using (app.has_any_role(restaurant_id, array['owner','manager']::public.member_role[]))
  with check (app.has_any_role(restaurant_id, array['owner','manager']::public.member_role[]));

-- ----- table_sessions --------------------------------------------
-- Reads: any member.
-- Writes (open/close from the dashboard): owner, manager, waiter.
-- Diner-initiated opens (auto_open_on_scan mode) flow through service-role action.
create policy table_sessions_select_member
  on public.table_sessions for select to authenticated
  using (app.is_member_of(restaurant_id));
create policy table_sessions_insert_staff
  on public.table_sessions for insert to authenticated
  with check (app.has_any_role(restaurant_id, array['owner','manager','waiter']::public.member_role[]));
create policy table_sessions_update_staff
  on public.table_sessions for update to authenticated
  using (app.has_any_role(restaurant_id, array['owner','manager','waiter']::public.member_role[]))
  with check (app.has_any_role(restaurant_id, array['owner','manager','waiter']::public.member_role[]));
-- No DELETE policy on sessions — they're closed/expired, never deleted.

-- ----- orders -----------------------------------------------------
-- Reads: any member.
-- Writes from dashboard: owner, manager, waiter.
-- Diner-placed orders flow through the service-role server action.
-- Status transitions for kitchen/bar are done on order_items, not orders.
create policy orders_select_member
  on public.orders for select to authenticated
  using (app.is_member_of(restaurant_id));
create policy orders_insert_staff
  on public.orders for insert to authenticated
  with check (app.has_any_role(restaurant_id, array['owner','manager','waiter']::public.member_role[]));
create policy orders_update_staff
  on public.orders for update to authenticated
  using (app.has_any_role(restaurant_id, array['owner','manager','waiter']::public.member_role[]))
  with check (app.has_any_role(restaurant_id, array['owner','manager','waiter']::public.member_role[]));
-- No DELETE policy on orders — refunds set status='refunded'; deletion is forbidden.

-- ----- order_items -----------------------------------------------
-- Reads: any member.
-- Inserts: through the service-role action only (diner) or owner/manager/waiter.
-- Updates: owner/manager/waiter on any line; kitchen on station='kitchen';
--          bar on station='bar'.
create policy order_items_select_member
  on public.order_items for select to authenticated
  using (app.is_member_of(restaurant_id));

create policy order_items_insert_staff
  on public.order_items for insert to authenticated
  with check (app.has_any_role(restaurant_id, array['owner','manager','waiter']::public.member_role[]));

create policy order_items_update_staff_or_station
  on public.order_items for update to authenticated
  using (
    app.has_any_role(restaurant_id, array['owner','manager','waiter']::public.member_role[])
    or (station = 'kitchen' and app.member_role(restaurant_id) = 'kitchen')
    or (station = 'bar'     and app.member_role(restaurant_id) = 'bar')
  )
  with check (
    app.has_any_role(restaurant_id, array['owner','manager','waiter']::public.member_role[])
    or (station = 'kitchen' and app.member_role(restaurant_id) = 'kitchen')
    or (station = 'bar'     and app.member_role(restaurant_id) = 'bar')
  );

-- ----- audit_events ----------------------------------------------
-- Read: members of the restaurant. (Plus rows with NULL restaurant_id are
-- system-level and only visible to service_role via bypass.)
-- Write: only via app.audit() (SECURITY DEFINER) or service_role bypass.
create policy audit_events_select_member
  on public.audit_events for select to authenticated
  using (restaurant_id is not null and app.is_member_of(restaurant_id));
-- INSERT/UPDATE/DELETE: no policy → default-deny → only service_role + the
-- SECURITY DEFINER app.audit() function can write.

-- ============================================================
-- PUBLIC VIEWS for anon (diner) reads.
-- Views are SECURITY INVOKER so RLS still applies; we additionally do NOT
-- grant anon any base-table access. The view's WHERE clause filters to
-- published / available rows.
-- ============================================================

-- Helper: a single restaurant must be published for any of its menu data to leak.
create or replace view public.public_restaurants
with (security_invoker = true)
as
select
  id, slug, name, brand_mark, currency, locale, timezone,
  theme_overrides, session_mode, is_accepting_orders,
  business_hours, support_email, support_phone, address, city
from public.restaurants
where is_published = true;

create or replace view public.public_categories
with (security_invoker = true)
as
select
  c.id, c.restaurant_id, c.name, c.tagline, c.theme,
  c.hero_img_colors, c.image_url, c.position
from public.categories c
join public.restaurants r on r.id = c.restaurant_id
where r.is_published = true
  and c.is_active   = true;

create or replace view public.public_items
with (security_invoker = true)
as
select
  i.id, i.restaurant_id, i.category_id, i.name, i.description,
  i.price_bani, i.tag, i.image_url, i.img_colors, i.position, i.allergens
from public.items i
join public.restaurants r on r.id = i.restaurant_id
where r.is_published  = true
  and i.is_available  = true;

create or replace view public.public_item_options
with (security_invoker = true)
as
select
  o.id, o.item_id, o.name, o.kind, o.is_required, o.position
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
  ch.position, ch.is_default
from public.item_option_choices ch
join public.item_options o on o.id  = ch.item_option_id
join public.items i        on i.id  = o.item_id
join public.restaurants r  on r.id  = ch.restaurant_id
where r.is_published  = true
  and i.is_available  = true;

-- Because views are SECURITY INVOKER, anon needs RLS to permit reading the
-- underlying tables. Without a SELECT policy for anon the view returns 0 rows.
-- We add narrow SELECT-only RLS policies bound to the `anon` role.
create policy restaurants_anon_select_published
  on public.restaurants for select to anon
  using (is_published = true);

create policy categories_anon_select_published
  on public.categories for select to anon
  using (
    is_active = true
    and exists (select 1 from public.restaurants r
                 where r.id = restaurant_id and r.is_published = true)
  );

create policy items_anon_select_published
  on public.items for select to anon
  using (
    is_available = true
    and exists (select 1 from public.restaurants r
                 where r.id = restaurant_id and r.is_published = true)
  );

create policy item_options_anon_select_published
  on public.item_options for select to anon
  using (
    exists (select 1 from public.items i
              join public.restaurants r on r.id = i.restaurant_id
             where i.id = item_id
               and i.is_available = true
               and r.is_published = true)
  );

create policy item_option_choices_anon_select_published
  on public.item_option_choices for select to anon
  using (
    exists (select 1 from public.item_options o
              join public.items i       on i.id = o.item_id
              join public.restaurants r on r.id = i.restaurant_id
             where o.id = item_option_id
               and i.is_available = true
               and r.is_published = true)
  );

-- Grant SELECT on the public_* views to anon (only).
grant select on public.public_restaurants         to anon, authenticated;
grant select on public.public_categories          to anon, authenticated;
grant select on public.public_items               to anon, authenticated;
grant select on public.public_item_options        to anon, authenticated;
grant select on public.public_item_option_choices to anon, authenticated;

-- ============================================================
-- pg_cron: sweep expired sessions every minute.
-- Wrapped in DO block so the migration succeeds even on local stacks
-- where the pg_cron extension is unavailable.
-- ============================================================
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    -- Drop any prior schedule with the same name (idempotent re-runs).
    perform cron.unschedule(jobid)
       from cron.job where jobname = 'srm_expire_sessions';
    perform cron.schedule(
      'srm_expire_sessions',
      '* * * * *',
      $cron$ select app.expire_old_sessions(); $cron$
    );
  end if;
end;
$$;

-- ============================================================
-- End of 0002_rls.sql.
-- ============================================================
