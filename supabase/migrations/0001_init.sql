-- ============================================================
-- 0001_init.sql — Smart Restaurant Menu, initial schema (Romania v1)
--
-- All money columns use integer "_bani". 1 RON = 100 bani. No floats anywhere.
-- This file: extensions, schemas, enums, tables, indexes, CHECKs,
--            updated_at trigger function, tenant-match guard triggers,
--            last-owner protection, append-only audit guard.
-- RLS, helper functions, public views, and grants live in 0002_rls.sql.
-- ============================================================

-- Extensions ---------------------------------------------------------
create extension if not exists pgcrypto;   -- gen_random_uuid, digest
create extension if not exists citext;     -- case-insensitive text

-- Private schema for helper functions (NOT exposed via PostgREST) ----
create schema if not exists app;

-- Enums --------------------------------------------------------------
create type public.member_role       as enum ('owner','manager','waiter','kitchen','bar');
create type public.session_status    as enum ('active','closed','expired','abandoned');
create type public.session_mode      as enum ('auto_open_on_scan','staff_open_required');
create type public.tile_theme        as enum ('light','parchment','dark');
create type public.station           as enum ('kitchen','bar');
create type public.order_status      as enum ('pending_payment','paid','preparing','ready','served','cancelled','refunded');
create type public.order_item_status as enum ('pending','preparing','ready','served','cancelled');
create type public.option_kind       as enum ('single','multi');

-- updated_at trigger function ----------------------------------------
create or replace function app.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ============================================================
-- restaurants — tenant root
-- ============================================================
create table public.restaurants (
  id                       uuid primary key default gen_random_uuid(),
  slug                     citext not null unique,
  name                     text not null,
  brand_mark               text not null default '',
  currency                 text not null default 'ron',
  locale                   text not null default 'ro-RO',
  timezone                 text not null default 'Europe/Bucharest',
  country_code             text not null default 'RO',
  tax_rate_bps             integer not null default 900,
  tax_id                   text,
  address                  text,
  city                     text,
  support_email            citext,
  support_phone            text,
  business_hours           jsonb not null default '{}'::jsonb,
  session_mode             public.session_mode not null default 'staff_open_required',
  session_default_minutes  integer not null default 15,
  min_order_bani           integer not null default 0,
  service_charge_bps       integer not null default 0,
  accepts_card             boolean not null default true,
  accepts_cash             boolean not null default true,
  is_published             boolean not null default false,
  is_accepting_orders      boolean not null default true,
  theme_overrides          jsonb not null default '{}'::jsonb,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),
  constraint restaurants_name_len           check (char_length(name) between 1 and 120),
  constraint restaurants_slug_format        check (slug ~ '^[a-z0-9-]{2,40}$'),
  constraint restaurants_currency_check     check (currency in ('ron','eur','usd')),
  constraint restaurants_country_code_check check (country_code ~ '^[A-Z]{2}$'),
  constraint restaurants_tax_rate_check     check (tax_rate_bps between 0 and 10000),
  constraint restaurants_session_minutes_check check (session_default_minutes between 10 and 120),
  constraint restaurants_service_charge_check  check (service_charge_bps between 0 and 2500),
  constraint restaurants_min_order_check       check (min_order_bani >= 0),
  constraint restaurants_payment_method_check  check (accepts_card or accepts_cash)
);

create trigger restaurants_set_updated_at
  before update on public.restaurants
  for each row execute function app.set_updated_at();

-- Block changing a restaurant's currency while non-cancelled orders exist.
create or replace function app.guard_restaurant_currency_change()
returns trigger
language plpgsql
as $$
begin
  if new.currency = old.currency then
    return new;
  end if;
  if exists (
    select 1 from public.orders
     where restaurant_id = new.id
       and status not in ('cancelled', 'refunded')
  ) then
    raise exception
      'cannot change currency of a restaurant with non-cancelled/refunded orders';
  end if;
  return new;
end;
$$;
-- Trigger attached AFTER the orders table exists (see end of file).

-- ============================================================
-- restaurant_members — user ↔ restaurant ↔ role
-- ============================================================
create table public.restaurant_members (
  id            uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  user_id       uuid references auth.users(id) on delete set null,
  role          public.member_role not null,
  created_by    uuid references auth.users(id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (restaurant_id, user_id)
);

create index restaurant_members_user_id_idx
  on public.restaurant_members(user_id);
create index restaurant_members_restaurant_id_role_idx
  on public.restaurant_members(restaurant_id, role);

create trigger restaurant_members_set_updated_at
  before update on public.restaurant_members
  for each row execute function app.set_updated_at();

-- Last-owner protection: every restaurant must always retain at least one owner.
create or replace function app.guard_last_owner()
returns trigger
language plpgsql
as $$
declare
  remaining_owners int;
  affected_restaurant uuid;
begin
  if tg_op = 'DELETE' then
    if old.role <> 'owner' then
      return old;
    end if;
    affected_restaurant := old.restaurant_id;
  elsif tg_op = 'UPDATE' then
    if old.role = 'owner'
       and (new.role <> 'owner' or new.restaurant_id <> old.restaurant_id) then
      affected_restaurant := old.restaurant_id;
    else
      return new;
    end if;
  end if;

  select count(*) into remaining_owners
    from public.restaurant_members
   where restaurant_id = affected_restaurant
     and role = 'owner'
     and id <> coalesce(old.id, new.id);

  if remaining_owners = 0 then
    raise exception 'restaurant % must always have at least one owner',
      affected_restaurant;
  end if;

  return coalesce(new, old);
end;
$$;

create trigger restaurant_members_last_owner_guard
  before update or delete on public.restaurant_members
  for each row execute function app.guard_last_owner();

-- ============================================================
-- categories — menu sections
-- ============================================================
create table public.categories (
  id              uuid primary key default gen_random_uuid(),
  restaurant_id   uuid not null references public.restaurants(id) on delete cascade,
  name            text not null,
  tagline         text not null default '',
  theme           public.tile_theme not null default 'light',
  hero_img_colors text[] not null default '{}',
  image_url       text,
  position        integer not null default 0,
  is_active       boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint categories_name_len check (char_length(name) between 1 and 80),
  constraint categories_hero_colors_len check (
    array_length(hero_img_colors, 1) is null or array_length(hero_img_colors, 1) = 2
  )
);

create index categories_restaurant_id_position_idx
  on public.categories(restaurant_id, position);

create trigger categories_set_updated_at
  before update on public.categories
  for each row execute function app.set_updated_at();

-- ============================================================
-- items — dishes / drinks
-- ============================================================
create table public.items (
  id            uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  category_id   uuid not null references public.categories(id) on delete cascade,
  name          text not null,
  description   text not null default '',
  price_bani    integer not null,
  tag           text,
  image_url     text,
  img_colors    text[] not null default '{}',
  station       public.station not null default 'kitchen',
  is_available  boolean not null default true,
  position      integer not null default 0,
  allergens     text[] not null default '{}',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint items_name_len check (char_length(name) between 1 and 120),
  constraint items_price_check check (price_bani >= 0),
  constraint items_img_colors_len check (
    array_length(img_colors, 1) is null or array_length(img_colors, 1) = 2
  ),
  constraint items_allergens_check check (
    allergens <@ array[
      'gluten','dairy','eggs','nuts','peanuts','soy','fish','shellfish',
      'sesame','mustard','celery','sulphites','lupin','molluscs'
    ]::text[]
  )
);

create index items_restaurant_id_category_id_position_idx
  on public.items(restaurant_id, category_id, position);
create index items_restaurant_id_is_available_idx
  on public.items(restaurant_id, is_available);

create trigger items_set_updated_at
  before update on public.items
  for each row execute function app.set_updated_at();

-- Tenant-match guard: item.restaurant_id must equal category.restaurant_id.
create or replace function app.guard_item_category_tenant()
returns trigger
language plpgsql
as $$
declare cat_restaurant uuid;
begin
  select restaurant_id into cat_restaurant
    from public.categories where id = new.category_id;
  if cat_restaurant is null then
    raise exception 'category % does not exist', new.category_id;
  end if;
  if cat_restaurant <> new.restaurant_id then
    raise exception
      'item.restaurant_id (%) does not match category.restaurant_id (%)',
      new.restaurant_id, cat_restaurant;
  end if;
  return new;
end;
$$;

create trigger items_tenant_check
  before insert or update of restaurant_id, category_id on public.items
  for each row execute function app.guard_item_category_tenant();

-- ============================================================
-- item_options — option group on an item
-- ============================================================
create table public.item_options (
  id            uuid primary key default gen_random_uuid(),
  item_id       uuid not null references public.items(id) on delete cascade,
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  name          text not null,
  kind          public.option_kind not null default 'single',
  is_required   boolean not null default false,
  position      integer not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint item_options_name_len check (char_length(name) between 1 and 80)
);

create index item_options_item_id_position_idx
  on public.item_options(item_id, position);

create trigger item_options_set_updated_at
  before update on public.item_options
  for each row execute function app.set_updated_at();

create or replace function app.guard_item_option_tenant()
returns trigger
language plpgsql
as $$
declare item_restaurant uuid;
begin
  select restaurant_id into item_restaurant
    from public.items where id = new.item_id;
  if item_restaurant is null then
    raise exception 'item % does not exist', new.item_id;
  end if;
  if item_restaurant <> new.restaurant_id then
    raise exception
      'item_option.restaurant_id (%) does not match item.restaurant_id (%)',
      new.restaurant_id, item_restaurant;
  end if;
  return new;
end;
$$;

create trigger item_options_tenant_check
  before insert or update of restaurant_id, item_id on public.item_options
  for each row execute function app.guard_item_option_tenant();

-- ============================================================
-- item_option_choices — individual option choices
-- ============================================================
create table public.item_option_choices (
  id               uuid primary key default gen_random_uuid(),
  item_option_id   uuid not null references public.item_options(id) on delete cascade,
  restaurant_id    uuid not null references public.restaurants(id) on delete cascade,
  label            text not null,
  price_delta_bani integer not null default 0,
  position         integer not null default 0,
  is_default       boolean not null default false,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint item_option_choices_label_len check (char_length(label) between 1 and 80)
);

create index item_option_choices_item_option_id_position_idx
  on public.item_option_choices(item_option_id, position);

create trigger item_option_choices_set_updated_at
  before update on public.item_option_choices
  for each row execute function app.set_updated_at();

create or replace function app.guard_item_option_choice_tenant()
returns trigger
language plpgsql
as $$
declare opt_restaurant uuid;
begin
  select restaurant_id into opt_restaurant
    from public.item_options where id = new.item_option_id;
  if opt_restaurant is null then
    raise exception 'item_option % does not exist', new.item_option_id;
  end if;
  if opt_restaurant <> new.restaurant_id then
    raise exception
      'item_option_choice.restaurant_id (%) does not match item_option.restaurant_id (%)',
      new.restaurant_id, opt_restaurant;
  end if;
  return new;
end;
$$;

create trigger item_option_choices_tenant_check
  before insert or update of restaurant_id, item_option_id on public.item_option_choices
  for each row execute function app.guard_item_option_choice_tenant();

-- ============================================================
-- tables — physical tables
-- ============================================================
create table public.tables (
  id            uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  code          citext not null,
  label         text,
  seats         integer not null default 2,
  is_active     boolean not null default true,
  qr_revision   integer not null default 1,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (restaurant_id, code),
  constraint tables_code_format check (code ~ '^[A-Za-z0-9-]{1,16}$'),
  constraint tables_seats_check check (seats > 0 and seats <= 50),
  constraint tables_qr_revision_check check (qr_revision >= 1)
);

create trigger tables_set_updated_at
  before update on public.tables
  for each row execute function app.set_updated_at();

-- ============================================================
-- table_sessions — diner session at a table
--   token_hash = sha256(raw 32-byte token). Raw token is never persisted.
-- ============================================================
create table public.table_sessions (
  id                 uuid primary key default gen_random_uuid(),
  restaurant_id      uuid not null references public.restaurants(id) on delete cascade,
  table_id           uuid not null references public.tables(id) on delete cascade,
  token_hash         bytea not null unique,
  status             public.session_status not null default 'active',
  mode               public.session_mode not null,
  opened_by          uuid references auth.users(id) on delete set null,
  opened_at          timestamptz not null default now(),
  expires_at         timestamptz not null,
  last_activity_at   timestamptz not null default now(),
  closed_at          timestamptz,
  closed_by          uuid references auth.users(id) on delete set null,
  client_user_agent  text,
  client_ip          inet,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  constraint table_sessions_expires_after_open
    check (expires_at > opened_at),
  constraint table_sessions_closed_consistency check (
    (status in ('closed','expired','abandoned') and closed_at is not null)
    or (status = 'active' and closed_at is null)
  ),
  constraint table_sessions_staff_required check (
    mode <> 'staff_open_required' or opened_by is not null
  )
);

-- One active session per table.
create unique index table_sessions_one_active_per_table_idx
  on public.table_sessions(table_id) where status = 'active';
-- Sweeper path: find active sessions whose expiry has passed.
create index table_sessions_active_expiry_idx
  on public.table_sessions(status, expires_at) where status = 'active';
-- Dashboard query path.
create index table_sessions_restaurant_status_idx
  on public.table_sessions(restaurant_id, status);
create index table_sessions_table_idx
  on public.table_sessions(table_id);

create trigger table_sessions_set_updated_at
  before update on public.table_sessions
  for each row execute function app.set_updated_at();

create or replace function app.guard_table_session_tenant()
returns trigger
language plpgsql
as $$
declare tbl_restaurant uuid;
begin
  select restaurant_id into tbl_restaurant
    from public.tables where id = new.table_id;
  if tbl_restaurant is null then
    raise exception 'table % does not exist', new.table_id;
  end if;
  if tbl_restaurant <> new.restaurant_id then
    raise exception
      'table_session.restaurant_id (%) does not match table.restaurant_id (%)',
      new.restaurant_id, tbl_restaurant;
  end if;
  return new;
end;
$$;

create trigger table_sessions_tenant_check
  before insert or update of restaurant_id, table_id on public.table_sessions
  for each row execute function app.guard_table_session_tenant();

-- ============================================================
-- orders
-- ============================================================
create table public.orders (
  id                          uuid primary key default gen_random_uuid(),
  restaurant_id               uuid not null references public.restaurants(id) on delete cascade,
  table_session_id            uuid not null references public.table_sessions(id) on delete restrict,
  status                      public.order_status not null default 'pending_payment',
  subtotal_bani               integer not null default 0,
  service_charge_bani         integer not null default 0,
  tax_bani                    integer not null default 0,
  total_bani                  integer not null default 0,
  currency                    text not null,
  stripe_payment_intent_id    text unique,
  stripe_refund_id            text,
  fiscal_receipt_id           text,
  paid_at                     timestamptz,
  served_at                   timestamptz,
  cancelled_at                timestamptz,
  notes                       text not null default '',
  placed_by                   uuid references auth.users(id) on delete set null,
  created_at                  timestamptz not null default now(),
  updated_at                  timestamptz not null default now(),
  constraint orders_total_check check (total_bani = subtotal_bani + service_charge_bani + tax_bani),
  constraint orders_subtotal_nonneg   check (subtotal_bani >= 0),
  constraint orders_service_nonneg    check (service_charge_bani >= 0),
  constraint orders_tax_nonneg        check (tax_bani >= 0),
  constraint orders_total_nonneg      check (total_bani >= 0)
);

create index orders_restaurant_status_created_idx
  on public.orders(restaurant_id, status, created_at desc);
create index orders_table_session_idx
  on public.orders(table_session_id);
create index orders_paid_at_idx
  on public.orders(restaurant_id, paid_at) where paid_at is not null;

create trigger orders_set_updated_at
  before update on public.orders
  for each row execute function app.set_updated_at();

-- Tenant + currency match guard.
create or replace function app.guard_order_tenant_and_currency()
returns trigger
language plpgsql
as $$
declare
  sess_restaurant uuid;
  rest_currency   text;
begin
  select restaurant_id into sess_restaurant
    from public.table_sessions where id = new.table_session_id;
  if sess_restaurant is null then
    raise exception 'table_session % does not exist', new.table_session_id;
  end if;
  if sess_restaurant <> new.restaurant_id then
    raise exception
      'order.restaurant_id (%) does not match session.restaurant_id (%)',
      new.restaurant_id, sess_restaurant;
  end if;

  select currency into rest_currency
    from public.restaurants where id = new.restaurant_id;
  if rest_currency is null then
    raise exception 'restaurant % does not exist', new.restaurant_id;
  end if;
  if new.currency <> rest_currency then
    raise exception
      'order.currency (%) does not match restaurant.currency (%)',
      new.currency, rest_currency;
  end if;
  return new;
end;
$$;

create trigger orders_tenant_currency_check
  before insert or update of restaurant_id, table_session_id, currency on public.orders
  for each row execute function app.guard_order_tenant_and_currency();

-- Now that public.orders exists, attach the currency-lock trigger to restaurants.
create trigger restaurants_currency_lock
  before update of currency on public.restaurants
  for each row execute function app.guard_restaurant_currency_change();

-- ============================================================
-- order_items — snapshotted line items
-- ============================================================
create table public.order_items (
  id                        uuid primary key default gen_random_uuid(),
  order_id                  uuid not null references public.orders(id) on delete cascade,
  restaurant_id             uuid not null references public.restaurants(id) on delete cascade,
  item_id                   uuid references public.items(id) on delete set null,
  name_snapshot             text not null,
  unit_price_bani_snapshot  integer not null,
  quantity                  integer not null default 1,
  options_snapshot          jsonb not null default '[]'::jsonb,
  line_total_bani           integer not null,
  station                   public.station not null,
  status                    public.order_item_status not null default 'pending',
  prepared_at               timestamptz,
  served_at                 timestamptz,
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now(),
  constraint order_items_quantity_check     check (quantity > 0),
  constraint order_items_line_total_check   check (line_total_bani >= 0),
  constraint order_items_unit_price_nonneg  check (unit_price_bani_snapshot >= 0)
);

create index order_items_order_idx
  on public.order_items(order_id);
create index order_items_kds_idx
  on public.order_items(restaurant_id, station, status, created_at);

create trigger order_items_set_updated_at
  before update on public.order_items
  for each row execute function app.set_updated_at();

create or replace function app.guard_order_item_tenant()
returns trigger
language plpgsql
as $$
declare ord_restaurant uuid;
begin
  select restaurant_id into ord_restaurant
    from public.orders where id = new.order_id;
  if ord_restaurant is null then
    raise exception 'order % does not exist', new.order_id;
  end if;
  if ord_restaurant <> new.restaurant_id then
    raise exception
      'order_item.restaurant_id (%) does not match order.restaurant_id (%)',
      new.restaurant_id, ord_restaurant;
  end if;
  return new;
end;
$$;

create trigger order_items_tenant_check
  before insert or update of restaurant_id, order_id on public.order_items
  for each row execute function app.guard_order_item_tenant();

-- ============================================================
-- audit_events — append-only sensitive operation log
-- ============================================================
create table public.audit_events (
  id                uuid primary key default gen_random_uuid(),
  restaurant_id     uuid references public.restaurants(id) on delete cascade,
  actor_user_id     uuid references auth.users(id) on delete set null,
  event_type        text not null,
  target_table      text,
  target_id         uuid,
  payload           jsonb not null default '{}'::jsonb,
  client_ip         inet,
  client_user_agent text,
  created_at        timestamptz not null default now(),
  constraint audit_events_event_type_len check (char_length(event_type) between 1 and 80)
);

create index audit_events_restaurant_created_idx
  on public.audit_events(restaurant_id, created_at desc);
create index audit_events_event_type_idx
  on public.audit_events(restaurant_id, event_type, created_at desc);
create index audit_events_actor_idx
  on public.audit_events(actor_user_id);

-- Append-only enforcement at the table level.
-- (RLS in 0002_rls.sql additionally denies UPDATE/DELETE for non-service-role.)
create or replace function app.guard_audit_append_only()
returns trigger
language plpgsql
as $$
begin
  raise exception 'audit_events is append-only';
end;
$$;

create trigger audit_events_no_update
  before update on public.audit_events
  for each row execute function app.guard_audit_append_only();

create trigger audit_events_no_delete
  before delete on public.audit_events
  for each row execute function app.guard_audit_append_only();

-- ============================================================
-- End of 0001_init.sql. RLS, helper functions, public views,
-- REVOKEs, GRANTs → 0002_rls.sql.
-- ============================================================
