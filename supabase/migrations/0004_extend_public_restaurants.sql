-- ============================================================
-- 0004_extend_public_restaurants.sql
--
-- Extend public_restaurants with three additional columns that the diner UI
-- needs to render correctly:
--   * tax_rate_bps        — for the "Subtotal · TVA · Total" breakdown
--   * min_order_bani      — for the "Minim X lei" cart ribbon
--   * service_charge_bps  — for restaurants that add a service charge
--
-- These are all already-public business policy (Romanian VAT rate is law;
-- min-order and service charge are printed on menus) — not sensitive.
--
-- View security model unchanged: still SECURITY INVOKER, anon-readable.
-- ============================================================

create or replace view public.public_restaurants
with (security_invoker = true)
as
select
  id, slug, name, brand_mark, currency, locale, timezone,
  theme_overrides, session_mode, is_accepting_orders,
  business_hours, support_email, support_phone, address, city,
  accepts_card, accepts_cash,
  tax_rate_bps, min_order_bani, service_charge_bps
from public.restaurants
where is_published = true;

-- Grants on the view carry through, but re-grant explicitly to be safe.
grant select on public.public_restaurants to anon, authenticated;
