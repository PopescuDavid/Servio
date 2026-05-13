-- ============================================================
-- 0012_session_function_public_wrapper.sql
--
-- PostgREST only exposes functions from schemas listed in `db_schemas`
-- (we use `public, graphql_public`). The implementation in `app.*` from
-- 0011 can't be called via supabase-js's `rpc()`. Add a thin public
-- wrapper, gated to `service_role` only, that forwards to it.
--
-- Why the indirection (vs just putting the body in `public`)? Keeps the
-- `app` schema as the single home for privileged helpers, and the `public`
-- surface as a tiny dispatch table that's easy to audit at a glance.
-- ============================================================

create or replace function public.find_or_create_table_session(
  p_restaurant_id uuid,
  p_table_id      uuid,
  p_mode          public.session_mode,
  p_minutes       int
) returns uuid
language sql
security definer
set search_path = public, app, pg_catalog
as $$
  select app.find_or_create_table_session(p_restaurant_id, p_table_id, p_mode, p_minutes);
$$;

-- Lock down by default. Re-grant only to service_role so the diner-facing
-- placeOrder action (which uses the service-role key) can call it; nothing
-- on the authenticated or anon path should ever invoke this directly.
revoke execute on function public.find_or_create_table_session(uuid, uuid, public.session_mode, int) from public, anon, authenticated;
grant   execute on function public.find_or_create_table_session(uuid, uuid, public.session_mode, int) to service_role;
