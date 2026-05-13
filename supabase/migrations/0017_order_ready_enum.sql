-- ============================================================
-- 0017_order_ready_enum.sql
--
-- Adds the `order_ready` notification type. The kitchen / bar prep
-- board emits one of these the moment a cook taps "Gata" on a ticket
-- (and the whole order is done across stations). The waiter floor
-- view picks it up via realtime + Web Push so the food doesn't sit
-- under the heat lamp.
--
-- Splitting the enum-add from any use of the new value (next
-- migration adjusts the throttle index) so we never hit the
-- "unsafe use of new value of enum type" path in a single
-- transaction.
-- ============================================================

alter type public.notification_type add value if not exists 'order_ready';
