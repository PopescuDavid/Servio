-- 0014_settle_table_function.sql
-- Atomic settlement when waiter taps "Confirmă plata":
--   * pending_payment orders for this session → paid
--   * session → closed
--   * pending/claimed notifications for this session → resolved
-- Wrapped in `public.settle_table` so PostgREST can RPC it.

create or replace function app.settle_table(
  p_session_id     uuid,
  p_actor_user_id  uuid
) returns void
language plpgsql
security definer
set search_path = app, public, extensions, pg_catalog
as $$
declare
  v_now timestamptz := now();
begin
  update public.orders
    set status   = 'paid',
        paid_at  = v_now
   where table_session_id = p_session_id
     and status           = 'pending_payment';

  update public.table_sessions
    set status     = 'closed',
        closed_at  = v_now,
        closed_by  = p_actor_user_id
   where id     = p_session_id
     and status = 'active';

  update public.notifications
    set status       = 'resolved',
        resolved_by  = p_actor_user_id,
        resolved_at  = v_now,
        claimed_by   = coalesce(claimed_by, p_actor_user_id),
        claimed_at   = coalesce(claimed_at, v_now)
   where table_session_id = p_session_id
     and status in ('pending', 'claimed');
end;
$$;

create or replace function public.settle_table(
  p_session_id     uuid,
  p_actor_user_id  uuid
) returns void
language sql
security definer
set search_path = public, app, pg_catalog
as $$
  select app.settle_table(p_session_id, p_actor_user_id);
$$;

revoke execute on function public.settle_table(uuid, uuid) from public, anon;
grant   execute on function public.settle_table(uuid, uuid) to authenticated, service_role;
