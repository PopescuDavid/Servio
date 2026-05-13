-- ============================================================
-- 0015_unthrottle_order_placed_notifications.sql
--
-- Bugfix: the partial unique index from 0010 throttles ALL notification
-- types to one pending row per (table, type). That's correct for
-- `check_requested` / `help_requested` (spam-tap protection), but it
-- silently rejects every additional `order_placed` row while the prior
-- one is still pending — so the waiter floor view only ever shows the
-- first order on a table until it's claimed. Each placed order is a
-- distinct real event and must produce its own notification card.
--
-- Replace the index with one that excludes `order_placed`.
-- ============================================================

drop index if exists public.notifications_one_pending_per_table_type_idx;

create unique index notifications_one_pending_per_table_type_idx
  on public.notifications(table_id, type)
  where status = 'pending' and type <> 'order_placed';
