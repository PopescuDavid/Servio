-- 0036_push_subscription_locale.sql
--
-- Stores each chelner's preferred floor-view language on their push
-- subscription row so the server can pick RO vs EN copy at fan-out
-- time. The recipient's device is offline by definition when we send
-- a push, so we can't ask the browser what language it wants — we
-- have to know in advance, which is what this column is for.
--
-- Source of truth is the `staff_locale` cookie (path `/dashboard/`).
-- Two writes keep the column current:
--   * On enable: `savePushSubscription` reads the cookie and writes
--     it alongside the endpoint / keys.
--   * On RO ⇄ EN flip: `StaffLanguageToggle` calls a small action
--     that updates every row owned by the current user.
--
-- Nullable on purpose. NULL means "we don't know" — the fan-out
-- treats NULL as RO so legacy rows that pre-date this migration keep
-- behaving exactly as before. Once the chelner flips the toggle or
-- re-enables push, the row picks up a concrete locale.
--
-- RLS: no new policies. The existing `push_subscriptions` policies
-- scope SELECT/INSERT/UPDATE/DELETE to `auth.uid() = user_id`; that
-- already covers the new column.

alter table public.push_subscriptions
  add column if not exists locale text;
