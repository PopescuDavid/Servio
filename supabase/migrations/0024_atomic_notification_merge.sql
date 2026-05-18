-- 0024_atomic_notification_merge.sql
-- Problem 6 fix: race-safe replacement for the read-merge-write payload
-- updates in kitchen-actions.ts (`markOrderReadyAtStation`) and
-- serve-actions.ts (`markStationServed`).
--
-- Old pattern (lossy):
--   1) SELECT payload FROM notifications WHERE ... → into Node memory
--   2) const merged = { ...prev, [stationFlag]: true }   (in JS)
--   3) UPDATE notifications SET payload = <merged>  (whole object)
--
-- When kitchen and bar close within the same network RTT, both reads see
-- the pre-merge payload, both writes carry only their own flag → last
-- writer clobbers the other station's flag. The waiter's card ends up
-- showing one station as ready when both actually are.
--
-- New pattern (atomic):
--   UPDATE notifications SET payload = payload || jsonb_build_object(...)
-- Postgres serializes concurrent UPDATEs on the same row, so the second
-- writer sees the first writer's committed payload and composes onto it.
-- No flags are lost.
--
-- We also fold the "find the live notification for this order" lookup into
-- the same function so the JS layer makes a single round trip per action.

-- ============================================================
-- merge_notification_ready — invoked when a station finishes cooking
-- ============================================================
create or replace function app.merge_notification_ready(
  p_restaurant_id     uuid,
  p_order_id          uuid,
  p_station           text,
  p_ready_at          timestamptz,
  p_total_bani        int,
  p_item_count        int,
  p_order_fully_ready boolean
) returns uuid
language plpgsql
security definer
set search_path = app, public, pg_catalog
as $$
declare
  v_id uuid;
begin
  if p_station not in ('kitchen', 'bar') then
    raise exception 'merge_notification_ready: invalid station %', p_station
      using errcode = 'P0001';
  end if;

  -- Atomic jsonb merge. Postgres takes a row lock for the UPDATE, so two
  -- concurrent calls (one per station) compose rather than clobber.
  --
  -- The legacy `ready` flag is only written when the WHOLE order is done
  -- (last station to close). Older clients that don't yet read per-station
  -- flags use it as the "all done" signal.
  update public.notifications n
     set payload =
           n.payload
        || jsonb_build_object(
             p_station || '_ready',    true,
             p_station || '_ready_at', to_jsonb(p_ready_at),
             'total_bani',             p_total_bani,
             'item_count',             p_item_count
           )
        || case
             when p_order_fully_ready
               then jsonb_build_object('ready', true, 'ready_at', to_jsonb(p_ready_at))
             else '{}'::jsonb
           end
   where n.restaurant_id = p_restaurant_id
     and n.type          = 'order_placed'
     and n.status in ('pending', 'claimed')
     and n.payload->>'order_id' = p_order_id::text
  returning n.id into v_id;

  -- Returns null if no live order_placed notification exists. JS falls
  -- back to inserting a fresh order_ready row when the order is fully
  -- ready and the original was prematurely resolved.
  return v_id;
end;
$$;

create or replace function public.merge_notification_ready(
  p_restaurant_id     uuid,
  p_order_id          uuid,
  p_station           text,
  p_ready_at          timestamptz,
  p_total_bani        int,
  p_item_count        int,
  p_order_fully_ready boolean
) returns uuid
language sql
security definer
set search_path = public, app, pg_catalog
as $$
  select app.merge_notification_ready(
    p_restaurant_id, p_order_id, p_station, p_ready_at,
    p_total_bani, p_item_count, p_order_fully_ready
  );
$$;

revoke execute on function public.merge_notification_ready(uuid, uuid, text, timestamptz, int, int, boolean)
  from public, anon, authenticated;
grant   execute on function public.merge_notification_ready(uuid, uuid, text, timestamptz, int, int, boolean)
  to service_role;


-- ============================================================
-- merge_notification_served — invoked when a station's food is delivered
-- ============================================================
-- Returns the post-merge state plus a flag telling JS whether THIS call
-- resolved the notification. The "all stations served" decision is made
-- from the merged payload inside the function so we don't re-introduce
-- the read-then-write race we just removed for the `ready` path.
create or replace function app.merge_notification_served(
  p_restaurant_id uuid,
  p_order_id      uuid,
  p_station       text,
  p_served_at     timestamptz,
  p_user_id       uuid
) returns table (notification_id uuid, fully_served boolean, was_resolved boolean)
language plpgsql
security definer
set search_path = app, public, pg_catalog
as $$
declare
  v_id               uuid;
  v_payload          jsonb;
  v_kitchen_count    int;
  v_bar_count        int;
  v_kitchen_in_order boolean;
  v_bar_in_order     boolean;
  v_kitchen_served   boolean;
  v_bar_served       boolean;
  v_all_served       boolean;
  v_was_resolved     boolean := false;
  v_rows             int;
begin
  if p_station not in ('kitchen', 'bar') then
    raise exception 'merge_notification_served: invalid station %', p_station
      using errcode = 'P0001';
  end if;

  -- Atomic merge. We also write ${station}_ready defensively — a station
  -- can jump pending → served if the waiter served straight from an
  -- unmarked-ready ticket (no-bartender flow, admin override). Preserve
  -- any existing ready_at; otherwise default it to served_at so the
  -- payload stays internally consistent.
  update public.notifications n
     set payload = n.payload || jsonb_build_object(
           p_station || '_ready',     true,
           p_station || '_ready_at',  coalesce(
                                        n.payload -> (p_station || '_ready_at'),
                                        to_jsonb(p_served_at)
                                      ),
           p_station || '_served',    true,
           p_station || '_served_at', to_jsonb(p_served_at)
         )
   where n.restaurant_id = p_restaurant_id
     and n.type in ('order_placed', 'order_ready')
     and n.status in ('pending', 'claimed')
     and n.payload->>'order_id' = p_order_id::text
  returning n.id, n.payload into v_id, v_payload;

  if v_id is null then
    -- Sibling tap already resolved the notification, or it never existed.
    -- The order_items update done by the JS caller is still valuable for
    -- analytics. Report "fully served" so the JS path returns cleanly.
    return query select null::uuid, true::boolean, false::boolean;
    return;
  end if;

  -- Compute "all stations served" from the POST-MERGE payload. The
  -- station counts were seeded by place.ts. Very old payloads might miss
  -- them; fall back to inferring presence from the ready/served flags
  -- (matches the JS behavior we're replacing).
  v_kitchen_count  := nullif(v_payload->>'kitchen_count', '')::int;
  v_bar_count      := nullif(v_payload->>'bar_count', '')::int;
  v_kitchen_served := coalesce((v_payload->>'kitchen_served')::boolean, false);
  v_bar_served     := coalesce((v_payload->>'bar_served')::boolean, false);

  if v_kitchen_count is not null then
    v_kitchen_in_order := v_kitchen_count > 0;
  else
    v_kitchen_in_order := v_kitchen_served
                       or coalesce((v_payload->>'kitchen_ready')::boolean, false);
  end if;

  if v_bar_count is not null then
    v_bar_in_order := v_bar_count > 0;
  else
    v_bar_in_order := v_bar_served
                   or coalesce((v_payload->>'bar_ready')::boolean, false);
  end if;

  v_all_served := (not v_kitchen_in_order or v_kitchen_served)
              and (not v_bar_in_order     or v_bar_served);

  if v_all_served then
    update public.notifications
       set status      = 'resolved',
           resolved_at = p_served_at,
           resolved_by = p_user_id,
           claimed_by  = coalesce(claimed_by, p_user_id),
           claimed_at  = coalesce(claimed_at, p_served_at)
     where id     = v_id
       and status in ('pending', 'claimed');
    get diagnostics v_rows = row_count;
    v_was_resolved := v_rows > 0;
  end if;

  return query select v_id, v_all_served, v_was_resolved;
end;
$$;

create or replace function public.merge_notification_served(
  p_restaurant_id uuid,
  p_order_id      uuid,
  p_station       text,
  p_served_at     timestamptz,
  p_user_id       uuid
) returns table (notification_id uuid, fully_served boolean, was_resolved boolean)
language sql
security definer
set search_path = public, app, pg_catalog
as $$
  select * from app.merge_notification_served(
    p_restaurant_id, p_order_id, p_station, p_served_at, p_user_id
  );
$$;

revoke execute on function public.merge_notification_served(uuid, uuid, text, timestamptz, uuid)
  from public, anon, authenticated;
grant   execute on function public.merge_notification_served(uuid, uuid, text, timestamptz, uuid)
  to service_role;
