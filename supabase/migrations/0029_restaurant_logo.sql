-- 0029_restaurant_logo.sql
--
-- Add per-restaurant logo support.
--
-- The upload UI lives on /dashboard/settings (owner-only). Files are
-- stored in the existing `menu-images` bucket because its RLS already
-- gates writes by the first folder segment being a restaurant the
-- caller is owner/manager of (migration 0009) — the logo's path is
-- simply `<restaurant_id>/logo-<random>.<ext>`, which fits that gate
-- without any new storage policy. Reusing the bucket also keeps the
-- ops surface small: one bucket to size-cap, one bucket to back up.
--
-- The URL is stored in `restaurants.logo_url`. It's nullable: every
-- restaurant predates this column, and the UI falls back to the
-- single-letter brand mark when the field is empty so existing
-- restaurants don't regress visually.
--
-- For the diner side to read the logo without auth, the column is
-- added to the anon-facing `public_restaurants` view (the existing
-- read path in lib/menu/load.ts already selects from that view).
--
-- Out of scope for this migration:
--   * Dynamic PWA manifest per restaurant — the install icon on
--     iOS/Android still comes from the single static manifest in
--     public/manifest.webmanifest. Per-restaurant install icons need
--     a route-served manifest with auth/restaurant context; a
--     follow-up spec.

-- ============================================================
-- Schema: add the column.
-- ============================================================
alter table public.restaurants
  add column if not exists logo_url text;

comment on column public.restaurants.logo_url is
  'Public URL of the restaurant logo uploaded to the menu-images '
  'bucket (path: <restaurant_id>/logo-<random>.<ext>). NULL when no '
  'logo has been uploaded; UI falls back to a single-letter brand '
  'mark in that case.';

-- ============================================================
-- View: re-expose `public_restaurants` with logo_url so the diner
-- read path (lib/menu/load.ts → anon SELECT) picks it up. View body
-- is reproduced verbatim from migration 0008 with `logo_url`
-- appended; CREATE OR REPLACE preserves the existing grants.
-- ============================================================
create or replace view public.public_restaurants
with (security_invoker = true)
as
select
  id, slug, name, brand_mark, currency, locale, timezone,
  theme_overrides, session_mode, is_accepting_orders,
  business_hours, support_email, support_phone, address, city,
  accepts_card, accepts_cash,
  tax_rate_bps, min_order_bani, service_charge_bps,
  menu_version,
  logo_url
from public.restaurants
where is_published = true;

grant select on public.public_restaurants to anon, authenticated;
