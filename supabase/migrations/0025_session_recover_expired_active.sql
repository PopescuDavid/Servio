-- 0025_session_recover_expired_active.sql
--
-- Bug: `app.find_or_create_table_session` returns NULL — and the diner
-- sees "Nu am putut deschide masa. Încearcă din nou." — when an
-- "active but expired" session row exists for the table.
--
-- The partial unique index `table_sessions_one_active_per_table_idx` is
-- defined as `WHERE status = 'active'`. Postgres can't use a time-dependent
-- predicate there (the index isn't re-evaluated against `now()`), so a row
-- with `status='active'` AND `expires_at < now()` still blocks fresh
-- inserts. The sweeper `app.cleanup_stale_data()` normally promotes
-- expired rows to `expired` once a minute via pg_cron — but between
-- expiry and the next sweep (worst case ~60s), AND on Supabase tiers /
-- self-hosted stacks without pg_cron at all, the row sits there and
-- breaks every placeOrder call against that table.
--
-- Original behavior (0020):
--   1. UPDATE WHERE expires_at > now() — misses the expired row.
--   2. INSERT — fails with unique_violation.
--   3. Exception handler: same UPDATE — still misses.
--   4. Returns NULL → caller surfaces "Nu am putut deschide masa".
--
-- Fix: between the "no live session" check and the INSERT, defensively
-- reclaim any active-but-expired rows on this table by flipping them to
-- `expired`. This frees the partial unique index for the INSERT and is a
-- no-op when no stale row exists. We also harden the exception path so
-- a true concurrency loss recovers without raising.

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
  -- 1) Existing active, non-expired? Bump expiry + activity in the same query.
  update public.table_sessions
     set expires_at       = now() + (p_minutes || ' minutes')::interval,
         last_activity_at = now()
   where table_id   = p_table_id
     and status     = 'active'
     and expires_at > now()
  returning id into v_id;

  if v_id is not null then
    return v_id;
  end if;

  -- 2) Defensive inline sweep — promote any "active but expired" rows on
  --    this table to `expired`. Without this, the partial unique index
  --    `table_sessions_one_active_per_table_idx` blocks the INSERT below.
  --    Normally pg_cron's `cleanup_stale_data` handles this within ~60s,
  --    but we can't depend on it being scheduled (free Supabase tiers,
  --    local stacks, paused projects). Doing it inline guarantees the
  --    diner's tap never fails because of stale row leftovers.
  update public.table_sessions
     set status    = 'expired',
         closed_at = now()
   where table_id   = p_table_id
     and status     = 'active'
     and expires_at <= now();

  -- 3) Create a fresh session.
  begin
    insert into public.table_sessions (
      restaurant_id, table_id, token_hash, status, mode,
      opened_at, expires_at, last_activity_at
    ) values (
      p_restaurant_id, p_table_id,
      digest(gen_random_bytes(32), 'sha256'),
      'active', p_mode,
      now(),
      now() + (p_minutes || ' minutes')::interval,
      now()
    )
    returning id into v_id;
  exception
    when unique_violation then
      -- Lost a concurrency race against another placeOrder for the same
      -- table. Pick up the winner — and bump its expiry while we're at it.
      update public.table_sessions
         set expires_at       = now() + (p_minutes || ' minutes')::interval,
             last_activity_at = now()
       where table_id   = p_table_id
         and status     = 'active'
         and expires_at > now()
      returning id into v_id;
  end;

  return v_id;
end;
$$;
