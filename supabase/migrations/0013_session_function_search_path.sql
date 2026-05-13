-- ============================================================
-- 0013_session_function_search_path.sql
--
-- Fix: `app.find_or_create_table_session` from 0011 was created with
-- `search_path = app, public, pg_catalog` and tried to call
-- `gen_random_bytes` / `digest` from `pgcrypto`. In Supabase those live
-- in the `extensions` schema, not `public`, so the call failed with
--   42883: function gen_random_bytes(integer) does not exist
--
-- Re-create the function with `extensions` on the search_path — matches
-- the pattern already used by `app.hash_token` in 0002.
-- ============================================================

create or replace function app.find_or_create_table_session(
  p_restaurant_id uuid,
  p_table_id      uuid,
  p_mode          public.session_mode,
  p_minutes       int
) returns uuid
language plpgsql
security definer
set search_path = app, public, extensions, pg_catalog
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
