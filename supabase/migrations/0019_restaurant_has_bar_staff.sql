-- ============================================================
-- 0019_restaurant_has_bar_staff.sql
--
-- A restaurant either employs dedicated bar staff (a bartender prepares
-- the drinks at the bar station) or it doesn't — small places skip the
-- bar role and the waiter grabs sodas/water/wine themselves.
--
-- `has_bar_staff` lets the dashboard pick the right workflow:
--   true  → /dashboard/bar exists for bar role; waiter never sees bar
--           actions; bartender taps GATA when drinks are ready.
--   false → no bar role is invited for this tenant; the floor view
--           surfaces a "Bar gata" tap-target on each order so the
--           waiter can close the bar leg themselves after grabbing
--           the drinks.
--
-- Default `true` to match the assumption baked into the rest of the
-- product (separate stations, separate staff). Tenants that don't have
-- a barman flip the flag from the dashboard.
-- ============================================================

alter table public.restaurants
  add column if not exists has_bar_staff boolean not null default true;
