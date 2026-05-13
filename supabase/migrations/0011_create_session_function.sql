-- ============================================================
-- 0011_create_session_function.sql
--
-- Adds `app.find_or_create_table_session` — atomic find-or-create for the
-- diner's table session. The reason for moving this into SQL: doing the
-- bytea(`token_hash`) handling from Node was brittle. supabase-js JSON-
-- serializes `Buffer` as `{type:'Buffer', data:[...]}`, which Postgres
-- can't cast to `bytea`. Doing the hash inside Postgres via `digest()`
-- skips that entirely.
--
-- Also handles the race against the partial unique index
-- `table_sessions_one_active_per_table_idx`: if two placeOrder calls hit
-- the same table at the same moment, one INSERT wins and the loser
-- catches `unique_violation` + re-reads.
-- ============================================================

create or replace function app.find_or_create_table_session(
  p_restaurant_id uuid,
  p_table_id      uuid,
  p_mode          public.session_mode,
  p_minutes       int
) returns uuid
language plpgsql
security definer
set search_path = app, public, pg_catalog
as $$
declare
  v_id uuid;
begin
  -- 1) Existing active, non-expired session?
  select id
    into v_id
    from public.table_sessions
    where table_id   = p_table_id
      and status     = 'active'
      and expires_at > now()
    limit 1;

  if v_id is not null then
    return v_id;
  end if;

  -- 2) Create one. token_hash = sha256 of 32 random bytes — never leaves
  --    the DB. The partial unique index ensures we don't double-create
  --    under concurrency; if we lose the race, fall through to a re-read.
  begin
    insert into public.table_sessions (
      restaurant_id, table_id, token_hash, status, mode,
      opened_at, expires_at, last_activity_at
    )
    values (
      p_restaurant_id,
      p_table_id,
      digest(gen_random_bytes(32), 'sha256'),
      'active',
      p_mode,
      now(),
      now() + (p_minutes || ' minutes')::interval,
      now()
    )
    returning id into v_id;
  exception
    when unique_violation then
      select id
        into v_id
        from public.table_sessions
        where table_id   = p_table_id
          and status     = 'active'
          and expires_at > now()
        limit 1;
  end;

  return v_id;
end;
$$;

-- Service role only — the diner reaches this through the service-role
-- placeOrder server action. We never want anon or authenticated to invoke
-- this directly (that would let any signed-in user open sessions on tables
-- they don't have access to).
revoke execute on function app.find_or_create_table_session(uuid, uuid, public.session_mode, int) from public, anon, authenticated;
grant execute on function app.find_or_create_table_session(uuid, uuid, public.session_mode, int) to service_role;
