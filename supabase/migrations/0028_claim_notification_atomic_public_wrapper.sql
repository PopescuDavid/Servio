-- 0028_claim_notification_atomic_public_wrapper.sql
--
-- Bugfix for 0027: the atomic claim function was created in the `app`
-- schema, but Supabase / PostgREST only exposes functions in `public`
-- via the REST API by default. The result: every `supabase.rpc(...)`
-- call from claimNotification missed the function and fell back to
-- the action's INTERNAL error branch — so the floor saw "Eroare la
-- preluare. Încearcă din nou." on every tap, not just the race
-- losers, and no waiter could ever claim a notification.
--
-- We follow the same wrapper pattern that migration 0012 uses for
-- find_or_create_table_session: keep the implementation locked down
-- in `app`, expose a thin SECURITY DEFINER trampoline in `public`
-- that just forwards the arguments. EXECUTE on the public wrapper is
-- granted to `authenticated` so chelneri can call it; the internal
-- function stays restricted to `authenticated` and `service_role`
-- (re-grant is idempotent).

create or replace function public.claim_notification_atomic(
  p_notification_id uuid,
  p_user_id uuid,
  p_restaurant_id uuid
)
returns text
language sql
security definer
set search_path = public, pg_temp
as $$
  select app.claim_notification_atomic(
    p_notification_id,
    p_user_id,
    p_restaurant_id
  );
$$;

comment on function public.claim_notification_atomic(uuid, uuid, uuid) is
  'PostgREST-exposed wrapper for app.claim_notification_atomic. The '
  'implementation lives in `app` (migration 0027); this trampoline '
  'is what supabase.rpc("claim_notification_atomic") resolves to.';

revoke all on function public.claim_notification_atomic(uuid, uuid, uuid) from public;
grant execute on function public.claim_notification_atomic(uuid, uuid, uuid) to authenticated, service_role;

-- Re-affirm the inner function's grants in case the wrapper's caller
-- ever runs as a role other than the function owner. With SECURITY
-- DEFINER on the wrapper the inner call runs as the wrapper's owner
-- (postgres), which already has full access, so this is belt-and-
-- suspenders for any future schema migration that might recreate the
-- inner function.
grant execute on function app.claim_notification_atomic(uuid, uuid, uuid) to authenticated, service_role;
