-- ============================================================
-- 0018_order_ready_throttle.sql
--
-- The partial unique index on `notifications` throttles spam from
-- diner-driven types (check_requested, help_requested) to one
-- pending row per (table, type). Event-driven notifications —
-- `order_placed` from a diner placing each order, `order_ready`
-- from the kitchen finishing each order — are NOT spam: every event
-- is a distinct real-world occurrence and must surface its own card
-- on the floor view.
--
-- 0015 already excluded `order_placed`; this migration extends the
-- carve-out to `order_ready`.
-- ============================================================

drop index if exists public.notifications_one_pending_per_table_type_idx;

create unique index notifications_one_pending_per_table_type_idx
  on public.notifications(table_id, type)
  where status = 'pending'
    and type <> 'order_placed'
    and type <> 'order_ready';
