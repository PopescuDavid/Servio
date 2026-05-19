-- 0027_atomic_notification_claim.sql
--
-- Make "Preiau" race-proof with a single atomic RPC.
--
-- Old flow (lib/staff/actions.ts/claimNotification before this migration):
--   UPDATE notifications WHERE id=X AND status='pending'   -- CAS, race-safe
--   UPDATE table_sessions WHERE id=Y AND claimed_by IS NULL -- CAS, race-safe
-- Each UPDATE was individually race-safe, but the two statements were
-- separate round-trips. That left a narrow window for a misuse case:
--
--   * Session created, claimed_by = NULL
--   * Two orders placed within milliseconds; both inserted as `pending`
--     because the auto-claim trigger only fires when session already
--     has an owner (migration 0026).
--   * Waiter A and B race-tap "Preiau" on different cards in the same
--     instant. A wins notif1 + session. B's notif2 CAS still succeeds
--     (notif2 was pending), so notif2.claimed_by = B, but the session
--     CAS misses (session already owned by A). Result: A's view shows
--     a second card with "Preluat de #B" they cannot act on, even
--     though they own the table.
--
-- This RPC closes the window: a single transaction locks the
-- notification row AND the session row with FOR UPDATE before deciding
-- the claim. If session has another owner, we reject without touching
-- the notification — no inconsistent state can leak out. If we win,
-- we set both rows in the same transaction.
--
-- Return shape (`outcome` text) interpreted by the calling action:
--   * 'OK'              — claim succeeded, caller is now owner.
--   * 'ALREADY_MINE'    — notification was already claimed by this
--                         user (idempotent re-tap; double-clicked the
--                         button or pushed from two devices). Treated
--                         as success at the app layer.
--   * 'NOT_FOUND'       — notification id / restaurant_id mismatch.
--   * 'NOT_PENDING'     — notification is `resolved` or already
--                         claimed by a different user.
--   * 'SESSION_TAKEN'   — session has a different owner; the table
--                         is being handled by someone else.

create or replace function app.claim_notification_atomic(
  p_notification_id uuid,
  p_user_id uuid,
  p_restaurant_id uuid
)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_status          public.notification_status;
  v_claimed_by      uuid;
  v_session_id      uuid;
  v_session_claimer uuid;
  v_now             timestamptz := now();
begin
  -- Lock the notification row first. FOR UPDATE serialises every
  -- concurrent claim attempt on this exact id; the second taker
  -- blocks here until the first commits, then sees the updated row
  -- and exits via NOT_PENDING.
  select n.status, n.claimed_by, n.table_session_id
    into v_status, v_claimed_by, v_session_id
    from public.notifications n
   where n.id = p_notification_id
     and n.restaurant_id = p_restaurant_id
     for update;

  if not found then
    return 'NOT_FOUND';
  end if;

  -- Idempotent re-tap by the same user (double-click, multi-device
  -- with the card cached). Treat as success — they already own it.
  if v_claimed_by = p_user_id then
    return 'ALREADY_MINE';
  end if;

  if v_status is distinct from 'pending' then
    return 'NOT_PENDING';
  end if;

  -- If the notification belongs to a session, lock that session too
  -- and verify ownership. Two waiters racing different notifications
  -- on the same unowned session would otherwise both pass the
  -- pending check above and produce the inconsistency described in
  -- the file header.
  if v_session_id is not null then
    select ts.claimed_by into v_session_claimer
      from public.table_sessions ts
     where ts.id = v_session_id
       for update;

    if v_session_claimer is not null and v_session_claimer <> p_user_id then
      return 'SESSION_TAKEN';
    end if;

    if v_session_claimer is null then
      update public.table_sessions
         set claimed_by = p_user_id,
             claimed_at = v_now
       where id = v_session_id;
    end if;
  end if;

  -- Finally take the notification. Inside the same transaction as the
  -- session update, so realtime publishes both UPDATEs in sequence
  -- and observers always see a consistent snapshot.
  update public.notifications
     set status = 'claimed',
         claimed_by = p_user_id,
         claimed_at = v_now
   where id = p_notification_id;

  return 'OK';
end;
$$;

comment on function app.claim_notification_atomic(uuid, uuid, uuid) is
  'Race-proof "Preiau" handler. Locks the notification + (if any) its '
  'session, verifies the caller can take ownership, then sets both '
  'rows in a single transaction. Returns an outcome code consumed by '
  'lib/staff/actions.ts/claimNotification.';

-- App is the only caller; tighten access. The function is security
-- definer + verifies restaurant_id internally, so we don't need RLS
-- on top of it.
revoke all on function app.claim_notification_atomic(uuid, uuid, uuid) from public;
grant execute on function app.claim_notification_atomic(uuid, uuid, uuid) to authenticated, service_role;
