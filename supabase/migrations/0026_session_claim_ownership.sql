-- 0026_session_claim_ownership.sql
--
-- Promote claim ownership from individual notifications up to the table
-- session itself.
--
-- Why: before this migration, a waiter could claim the first
-- notification for table T1 but the table tile + every subsequent
-- order from that diner stayed visible to ALL waiters. Two waiters
-- could then race to settle T1, the diner's second order arrived as
-- an unclaimed alert that anyone could grab, and the floor team
-- reported confusion ("preluat de Andrei, dar eu îi văd masa și pot
-- închide nota"). The fix is to make ownership table-session-wide:
-- once a waiter claims any notification on a session, the WHOLE
-- session is theirs until it closes.
--
-- Lifecycle:
--   * Diner scans QR → find_or_create_table_session() creates a fresh
--     row with claimed_by IS NULL → every waiter sees the table.
--   * First chelner taps "Preiau" on a notification → the
--     claimNotification server action also stamps
--     table_sessions.claimed_by = that user (race-safe: only if still
--     NULL, see lib/staff/actions.ts).
--   * Subsequent notifications inserted on the same session are
--     auto-claimed to the session's owner by the trigger below — no
--     "Preiau" step required and other chelneri never see them.
--   * Session transitions to closed / expired / abandoned → the row's
--     claimed_by stays in place for audit, but listActiveNotifications
--     and listTablesWithPending already filter on status='active', so
--     visibility implicitly resets for the next diner scan.
--
-- Out of scope here: a manual "release claim" / "transfer to another
-- chelner" UX. v1 falls back on either (a) the session expiring
-- (default 3h sliding) or (b) an owner overriding via direct SQL.

-- ============================================================
-- Schema
-- ============================================================
alter table public.table_sessions
  add column if not exists claimed_by uuid references auth.users(id) on delete set null,
  add column if not exists claimed_at timestamptz;

comment on column public.table_sessions.claimed_by is
  'Waiter who claimed the first notification on this session. NULL until '
  'a chelner taps "Preiau" for the first time. Once set, listActiveNotifications '
  'and listTablesWithPending hide the session from every other user; new '
  'notifications on this session auto-claim via the trigger below.';

-- Partial index — only active sessions matter for the floor query path.
create index if not exists table_sessions_restaurant_claimed_idx
  on public.table_sessions(restaurant_id, claimed_by)
  where status = 'active';

-- ============================================================
-- Backfill: any session that already has a claimed notification
-- inherits its earliest claimer. Without this, sessions opened
-- before the migration would stay un-owned and the new visibility
-- rules wouldn't apply to them until they close + a fresh session
-- starts.
-- ============================================================
update public.table_sessions ts
   set claimed_by = sub.claimed_by,
       claimed_at = sub.claimed_at
  from (
    select distinct on (n.table_session_id)
           n.table_session_id,
           n.claimed_by,
           n.claimed_at
      from public.notifications n
     where n.claimed_by is not null
       and n.table_session_id is not null
     order by n.table_session_id, n.claimed_at asc
  ) sub
 where ts.id = sub.table_session_id
   and ts.status = 'active'
   and ts.claimed_by is null;

-- ============================================================
-- Auto-claim trigger: any new notification on a session with an
-- owner is born `claimed` and attributed to that owner. This is what
-- makes "second order from the same table goes only to the claimer"
-- automatic — no app code change needed at insert time.
--
-- Runs BEFORE INSERT so we can mutate NEW; the alternative (AFTER
-- INSERT + UPDATE) would briefly publish a `pending` row over realtime,
-- which would flash on every chelner's screen before being reclaimed.
-- ============================================================
create or replace function app.auto_claim_notification_for_owned_session()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_claimer uuid;
begin
  -- Only act on rows that are about to land as `pending` and that
  -- actually belong to a session. Status-resolved rows (rare backfills,
  -- system-generated) pass through unchanged.
  if new.status is distinct from 'pending' then
    return new;
  end if;
  if new.table_session_id is null then
    return new;
  end if;

  select ts.claimed_by
    into v_claimer
    from public.table_sessions ts
   where ts.id = new.table_session_id;

  if v_claimer is not null then
    new.status := 'claimed';
    new.claimed_by := v_claimer;
    new.claimed_at := coalesce(new.claimed_at, now());
  end if;

  return new;
end;
$$;

drop trigger if exists notifications_auto_claim_for_owned_session
  on public.notifications;

create trigger notifications_auto_claim_for_owned_session
  before insert on public.notifications
  for each row
  execute function app.auto_claim_notification_for_owned_session();

comment on function app.auto_claim_notification_for_owned_session() is
  'Auto-stamps a new pending notification with the session owner''s claim '
  'so subsequent orders from a claimed table go straight to the right chelner '
  'instead of flashing as a fresh pending alert to everyone.';
