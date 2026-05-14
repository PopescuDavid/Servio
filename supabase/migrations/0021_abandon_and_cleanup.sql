-- 0016_abandon_and_cleanup.sql
-- Adds:
--   * settle_table_direct / abandon_table — waiter-initiated, even if the
--     diner never tapped "Cere nota". Symmetric pair: settle (paid),
--     abandon (group left without paying).
--   * cleanup_stale_data — cron-driven hygiene. Auto-cancels pending_payment
--     orders in expired sessions + auto-resolves dangling notifications.
--   * orders.table_session_id → ON DELETE SET NULL so future archival of
--     old sessions doesn't blow away orders (the business-of-record).

-- ============================================================
-- abandon_table — close session WITHOUT marking orders paid
-- ============================================================
create or replace function app.abandon_table(
  p_session_id    uuid,
  p_actor_user_id uuid
) returns void
language plpgsql
security definer
set search_path = app, public, extensions, pg_catalog
as $$
declare
  v_now            timestamptz := now();
  v_restaurant_id  uuid;
  v_cancelled      int;
begin
  select restaurant_id into v_restaurant_id
    from public.table_sessions
   where id = p_session_id;
  if v_restaurant_id is null then return; end if;

  update public.orders
     set status       = 'cancelled',
         cancelled_at = v_now
   where table_session_id = p_session_id
     and status           = 'pending_payment';
  get diagnostics v_cancelled = row_count;

  update public.table_sessions
     set status    = 'abandoned',
         closed_at = v_now,
         closed_by = p_actor_user_id
   where id     = p_session_id
     and status = 'active';

  update public.notifications
     set status      = 'resolved',
         resolved_by = p_actor_user_id,
         resolved_at = v_now,
         claimed_by  = coalesce(claimed_by, p_actor_user_id),
         claimed_at  = coalesce(claimed_at, v_now)
   where table_session_id = p_session_id
     and status in ('pending', 'claimed');

  insert into public.audit_events (
    restaurant_id, actor_user_id, event_type, target_table, target_id, payload
  ) values (
    v_restaurant_id, p_actor_user_id, 'table.abandoned',
    'table_sessions', p_session_id,
    jsonb_build_object('cancelled_orders', v_cancelled, 'at', v_now)
  );
end;
$$;

create or replace function public.abandon_table(
  p_session_id    uuid,
  p_actor_user_id uuid
) returns void
language sql
security definer
set search_path = public, app, pg_catalog
as $$
  select app.abandon_table(p_session_id, p_actor_user_id);
$$;

revoke execute on function public.abandon_table(uuid, uuid) from public, anon;
grant   execute on function public.abandon_table(uuid, uuid) to authenticated, service_role;

-- ============================================================
-- FK relaxation: keep orders even when their session row is pruned later.
-- ============================================================
do $$
begin
  if exists (
    select 1 from pg_constraint
     where conname = 'orders_table_session_id_fkey'
       and conrelid = 'public.orders'::regclass
  ) then
    alter table public.orders drop constraint orders_table_session_id_fkey;
  end if;
end;
$$;

alter table public.orders
  alter column table_session_id drop not null;

alter table public.orders
  add constraint orders_table_session_id_fkey
    foreign key (table_session_id)
    references public.table_sessions(id)
    on delete set null;

-- ============================================================
-- cleanup_stale_data — extends what expire_old_sessions does.
-- Cancels pending_payment orders whose session has been expired/abandoned
-- for >2h (gives slow networks a window). Resolves dangling notifications.
-- ============================================================
create or replace function app.cleanup_stale_data()
returns void
language plpgsql
security definer
set search_path = app, public, extensions, pg_catalog
as $$
begin
  -- 1) Move sessions whose expires_at passed.
  update public.table_sessions
     set status    = 'expired',
         closed_at = now()
   where status     = 'active'
     and expires_at < now();

  -- 2) Cancel pending_payment orders in closed/expired/abandoned sessions
  --    whose session closed >2h ago. Grace prevents canceling orders the
  --    waiter is about to settle.
  update public.orders
     set status       = 'cancelled',
         cancelled_at = now()
   where status = 'pending_payment'
     and table_session_id in (
       select id from public.table_sessions
        where status in ('expired', 'closed', 'abandoned')
          and closed_at < now() - interval '2 hours'
     );

  -- 3) Resolve unresolved notifications whose session closed.
  update public.notifications
     set status      = 'resolved',
         resolved_at = now(),
         payload     = payload || jsonb_build_object('auto_resolved', true)
   where status in ('pending', 'claimed')
     and table_session_id in (
       select id from public.table_sessions
        where status in ('expired', 'closed', 'abandoned')
     );
end;
$$;

revoke execute on function app.cleanup_stale_data() from public, anon, authenticated;
grant   execute on function app.cleanup_stale_data() to service_role;

-- ============================================================
-- Hook into pg_cron — replace the existing sweep with the new one.
-- ============================================================
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    perform cron.unschedule(jobid)
       from cron.job where jobname in ('srm_expire_sessions','srm_cleanup_stale');
    perform cron.schedule(
      'srm_cleanup_stale',
      '* * * * *',
      $cron$ select app.cleanup_stale_data(); $cron$
    );
  end if;
end;
$$;
