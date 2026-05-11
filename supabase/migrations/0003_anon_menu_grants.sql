-- ============================================================
-- 0003_anon_menu_grants.sql
--
-- Fix: 0002 created public_* views with `security_invoker = true` AND
-- anon-scoped SELECT RLS policies on the base menu tables (restaurants,
-- categories, items, item_options, item_option_choices) — but the matching
-- table-level GRANTs were never issued. Result: anon hit "permission denied
-- for table restaurants" on every diner page load.
--
-- Resolution: grant SELECT on the relevant base tables to anon. RLS still
-- gates which rows are visible (only is_published / is_active / is_available
-- rows pass), and the public_* views still scope the column surface for
-- callers that prefer the narrower contract. This is proper defense in
-- depth: RLS is the security boundary; views are a column-level convenience.
--
-- No new policies. No write capability for anon. SELECT only, on rows that
-- the existing anon RLS policies already permit.
-- ============================================================

grant select on public.restaurants         to anon;
grant select on public.categories          to anon;
grant select on public.items               to anon;
grant select on public.item_options        to anon;
grant select on public.item_option_choices to anon;

-- Quick sanity check (commented — uncomment to verify after push):
--   set role anon;
--   select count(*) from public.public_restaurants;       -- 2 (maison, aroma)
--   select count(*) from public.restaurants;              -- 2 (RLS-filtered)
--   select count(*) from public.public_items;             -- 24 (18 maison + 6 aroma)
--   select count(*) from public.items where is_available = false;  -- 0 (RLS hides)
--   reset role;
