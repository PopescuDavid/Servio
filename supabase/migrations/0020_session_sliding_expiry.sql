-- 0015_session_sliding_expiry.sql
-- Bug: with fixed expiry, a long meal that crosses the configured window
-- (15-60 min) creates a second session and splits the bill. Fix by
-- bumping expires_at + last_activity_at when an existing session is found.
-- Idle sessions still expire on their own — only actively-used ones live longer.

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

  -- 2) Create new.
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

-- Lightweight "I'm still here" pulse for requestCheck (and any future
-- diner-side action). Bumps the active session's expiry without creating one.
create or replace function app.touch_session(p_session_id uuid, p_minutes int)
returns void
language sql
security definer
set search_path = app, public, pg_catalog
as $$
  update public.table_sessions
     set expires_at       = now() + (p_minutes || ' minutes')::interval,
         last_activity_at = now()
   where id     = p_session_id
     and status = 'active';
$$;

create or replace function public.touch_session(p_session_id uuid, p_minutes int)
returns void
language sql
security definer
set search_path = public, app, pg_catalog
as $$
  select app.touch_session(p_session_id, p_minutes);
$$;

revoke execute on function public.touch_session(uuid, int) from public, anon, authenticated;
grant   execute on function public.touch_session(uuid, int) to service_role;
