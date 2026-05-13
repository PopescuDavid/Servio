-- ============================================================
-- 0016_order_items_realtime.sql
--
-- Live KDS (Kitchen Display System): the kitchen/bar dashboards need to
-- see new tickets the moment a diner places an order, and reflect status
-- changes ("preparing", "ready") across all staff devices without polling.
--
-- We add `order_items` to the `supabase_realtime` publication so the
-- browser client can subscribe via Postgres CDC. RLS on `order_items`
-- already scopes reads to restaurant members, so cross-tenant leakage is
-- not possible.
--
-- The KDS query path is already covered by the existing
-- `order_items_kds_idx` index from 0001 — (restaurant_id, station,
-- status, created_at).
-- ============================================================

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'order_items'
    ) then
      execute 'alter publication supabase_realtime add table public.order_items';
    end if;
  end if;
end;
$$;
