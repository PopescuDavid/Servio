-- 0023_settle_table_gate.sql
-- Problem 5 fix: gate `settle_table` so it refuses to close a session while
-- the kitchen or bar still owes food. Previously this was only enforced in
-- JS for the waiter-initiated `settleTableDirect` path; the diner-initiated
-- "Cere nota" → resolveNotification → settle_table path bypassed the gate
-- and could close a session with items still in pending/preparing/ready.
-- Effect of the old bug: kitchen tickets vanished mid-cook, food on the
-- pass was paid for but not delivered, audit trail was inconsistent.
--
-- The gate raises `settle_table:unserved_items` with a JSON detail string
-- carrying preparing/ready counts so the JS caller can build a friendly
-- Romanian message. `abandon_table` stays ungated by design — it is the
-- escape hatch when the group leaves or the kitchen is stuck.

create or replace function app.settle_table(
  p_session_id     uuid,
  p_actor_user_id  uuid
) returns void
language plpgsql
security definer
set search_path = app, public, extensions, pg_catalog
as $$
declare
  v_now       timestamptz := now();
  v_preparing int;
  v_ready     int;
begin
  -- Count items still owed to the table. We deliberately scan order_items
  -- (the per-line lifecycle) rather than orders.status (which tracks
  -- payment, not kitchen progress).
  select
    coalesce(sum(oi.quantity) filter (where oi.status in ('pending','preparing')), 0)::int,
    coalesce(sum(oi.quantity) filter (where oi.status = 'ready'), 0)::int
  into v_preparing, v_ready
  from public.order_items oi
  join public.orders o on o.id = oi.order_id
  where o.table_session_id = p_session_id
    and o.status in ('pending_payment', 'paid', 'preparing', 'ready');

  if (coalesce(v_preparing, 0) + coalesce(v_ready, 0)) > 0 then
    raise exception 'settle_table:unserved_items'
      using errcode = 'P0001',
            detail  = jsonb_build_object(
              'preparing', v_preparing,
              'ready',     v_ready
            )::text;
  end if;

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

-- public wrapper unchanged (still delegates to app.settle_table); re-create
-- defensively in case the search_path drifts between environments.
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
