-- 0022_orders_sessions_realtime.sql
-- Broadcast orders + table_sessions changes so multiple floor-view tabs
-- (different waiters, manager + waiter, etc.) update in real time after
-- a settle/abandon/place_order action, not just the tab that triggered it.
-- The single-tab case already works via router.refresh().

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'orders'
    ) then
      execute 'alter publication supabase_realtime add table public.orders';
    end if;

    if not exists (
      select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'table_sessions'
    ) then
      execute 'alter publication supabase_realtime add table public.table_sessions';
    end if;
  end if;
end;
$$;
