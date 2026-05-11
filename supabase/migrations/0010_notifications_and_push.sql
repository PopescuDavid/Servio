-- ============================================================
-- 0007_notifications_and_push.sql
--
-- Adds:
--   * `notifications` — staff alerts raised by the diner (initial type:
--     `check_requested`, "Cere nota"). Used by the waiter floor UI.
--   * `push_subscriptions` — per-user, per-device Web Push endpoints so
--     staff get a real OS push even when the PWA is closed / phone locked.
--
-- Tenant isolation: `notifications.restaurant_id` is denormalized + guarded
-- by a tenant-match trigger that re-derives the expected value from the
-- referenced `tables` row. Same pattern as the rest of the schema.
--
-- Realtime: the `notifications` table is added to the `supabase_realtime`
-- publication so the floor view can subscribe to Postgres CDC and see new
-- alerts within ~200ms without polling.
-- ============================================================

-- Enums --------------------------------------------------------------
create type public.notification_type as enum (
  'check_requested',  -- "Cere nota" — diner has asked for the bill
  'help_requested',   -- reserved for future ("call waiter" generic)
  'order_placed'      -- reserved for future (new order arrived)
);

create type public.notification_status as enum (
  'pending',   -- raised, not yet claimed
  'claimed',   -- a staff member has taken responsibility
  'resolved'   -- handled, archived from active feed
);

-- ============================================================
-- notifications
-- ============================================================
create table public.notifications (
  id                uuid primary key default gen_random_uuid(),
  restaurant_id     uuid not null references public.restaurants(id) on delete cascade,
  table_id          uuid not null references public.tables(id) on delete cascade,
  table_session_id  uuid references public.table_sessions(id) on delete set null,
  type              public.notification_type not null,
  status            public.notification_status not null default 'pending',
  payload           jsonb not null default '{}'::jsonb,
  claimed_by        uuid references auth.users(id) on delete set null,
  claimed_at        timestamptz,
  resolved_by       uuid references auth.users(id) on delete set null,
  resolved_at       timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint notifications_claimed_consistency check (
    (status = 'pending' and claimed_by is null and claimed_at is null) or
    (status in ('claimed','resolved') and claimed_by is not null and claimed_at is not null)
  ),
  constraint notifications_resolved_consistency check (
    (status <> 'resolved' and resolved_at is null) or
    (status = 'resolved' and resolved_at is not null)
  )
);

create index notifications_restaurant_status_idx
  on public.notifications(restaurant_id, status, created_at desc);
create index notifications_table_idx
  on public.notifications(table_id, status);

-- Throttle: only one pending notification per (table, type) at a time.
-- Lets the diner spam-tap without spamming the kitchen.
create unique index notifications_one_pending_per_table_type_idx
  on public.notifications(table_id, type)
  where status = 'pending';

create trigger notifications_set_updated_at
  before update on public.notifications
  for each row execute function app.set_updated_at();

-- Tenant guard: derived restaurant_id must match the table's restaurant_id.
create or replace function app.guard_notification_tenant()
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
      'notification.restaurant_id (%) does not match table.restaurant_id (%)',
      new.restaurant_id, tbl_restaurant;
  end if;
  return new;
end;
$$;

create trigger notifications_tenant_check
  before insert or update of restaurant_id, table_id on public.notifications
  for each row execute function app.guard_notification_tenant();

alter table public.notifications enable row level security;
alter table public.notifications force row level security;

-- Read: any member of the restaurant.
create policy notifications_select_member
  on public.notifications for select to authenticated
  using (app.is_member_of(restaurant_id));

-- Insert from dashboard: owner / manager / waiter (e.g. staff-raised
-- alerts in the future). Diner-raised inserts go through service-role
-- server actions (RLS bypassed; tenancy re-checked in app code).
create policy notifications_insert_floor_staff
  on public.notifications for insert to authenticated
  with check (
    app.has_any_role(restaurant_id,
      array['owner','manager','waiter']::public.member_role[])
  );

-- Update (claim / resolve): same floor-staff allowlist.
create policy notifications_update_floor_staff
  on public.notifications for update to authenticated
  using (
    app.has_any_role(restaurant_id,
      array['owner','manager','waiter']::public.member_role[])
  )
  with check (
    app.has_any_role(restaurant_id,
      array['owner','manager','waiter']::public.member_role[])
  );

-- No DELETE policy → only service_role can hard-delete (cleanup jobs).

grant select, insert, update on public.notifications to authenticated;

-- ============================================================
-- push_subscriptions — per-user, per-device Web Push endpoints.
-- One row per (user, device); endpoint is unique globally (browser-generated).
-- ============================================================
create table public.push_subscriptions (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  endpoint      text not null,
  p256dh        text not null,
  auth          text not null,
  user_agent    text,
  created_at    timestamptz not null default now(),
  last_used_at  timestamptz not null default now(),
  unique (endpoint)
);

create index push_subscriptions_user_idx
  on public.push_subscriptions(user_id);
create index push_subscriptions_restaurant_idx
  on public.push_subscriptions(restaurant_id);

alter table public.push_subscriptions enable row level security;
alter table public.push_subscriptions force row level security;

-- Membership-bound: a user only sees / writes their own subscriptions,
-- and only against a restaurant they're a member of.
create policy push_subs_select_own
  on public.push_subscriptions for select to authenticated
  using (user_id = auth.uid());

create policy push_subs_insert_own
  on public.push_subscriptions for insert to authenticated
  with check (
    user_id = auth.uid()
    and app.is_member_of(restaurant_id)
  );

create policy push_subs_delete_own
  on public.push_subscriptions for delete to authenticated
  using (user_id = auth.uid());

-- No update policy: clients re-subscribe (new endpoint), they don't edit.

grant select, insert, delete on public.push_subscriptions to authenticated;

-- ============================================================
-- Realtime: publish notifications so the floor view can stream events.
-- Wrapped in DO so the migration is safe on stacks without the publication.
-- ============================================================
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    -- ALTER PUBLICATION is not idempotent; check first.
    if not exists (
      select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'notifications'
    ) then
      execute 'alter publication supabase_realtime add table public.notifications';
    end if;
  end if;
end;
$$;

-- ============================================================
-- End of 0007_notifications_and_push.sql.
-- ============================================================
