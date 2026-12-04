-- E07-T06: edit lock after completion (decision D7: completed sessions stay
-- editable by participants for 7 days, then become read-only).
--
-- * `session_edit_window_closes_at(completed_at)`: when a completed
--   session's edit window closes (7 days after completion). The one place
--   the 7 days are written: `is_within_session_edit_window()` (E07-T01) now
--   uses it, and so does the `session_locked` error's DETAIL.
-- * `is_session_editable(gym_sessions)`: the session's data can still change
--   — not cancelled, and if completed, still within the edit window. Takes
--   the row, so PostgREST also serves it as a computed field
--   (`select("…, is_session_editable")`, the session page) and the triggers
--   pass `old`. E08's write policies on `session_exercises`, `session_sets`
--   and `session_exercise_notes` must use it:
--     exists (select 1 from public.gym_sessions as gym_session
--              where gym_session.id = session_id
--                and public.is_session_editable(gym_session))
-- * The session update trigger now also refuses detail changes (title, time,
--   location) of a locked session, and reopening uses
--   `is_session_editable()`.
--   → P0001 session_locked (DETAIL = when the edit window closed)
-- * Membership is frozen on a session that can't be edited: leaving or
--   removing someone from a locked session → P0001 session_locked, from a
--   cancelled one → 23514 session_cancelled_read_only (new trigger
--   `session_participants_enforce_session_editable`). Declining a pending
--   invitation stays possible (E07-T04), and invitations / re-invitations
--   were already limited to planned / active sessions.
--
-- Reopening clears `completed_at` and completing again starts a new window
-- (E07-T01). That stays: a session can only be reopened while it is still
-- editable, so once a window closes the session is read-only for good.
--
-- The lock applies to the service role too (no admin override, out of
-- scope).
--
-- Idempotent: every statement can run again on a database that has it.

create or replace function public.session_edit_window_closes_at(session_completed_at timestamptz)
returns timestamptz
language sql
immutable
set search_path = ''
as $$
  select session_completed_at + interval '7 days'
$$;

comment on function public.session_edit_window_closes_at(timestamptz) is
  'When the edit window of a session completed at session_completed_at closes: 7 days later (decision D7). The one place the window length is defined.';

-- E07-T01's function, now based on the closing time above.
create or replace function public.is_within_session_edit_window(session_completed_at timestamptz)
returns boolean
language sql
stable
set search_path = ''
as $$
  select now() < public.session_edit_window_closes_at(session_completed_at)
$$;

comment on function public.is_within_session_edit_window(timestamptz) is
  'True while a session completed at session_completed_at is still editable: less than 7 days ago (decision D7, session_edit_window_closes_at).';

create or replace function public.is_session_editable(target_session public.gym_sessions)
returns boolean
language sql
stable
set search_path = ''
as $$
  select target_session.status <> 'cancelled'
    and (
      target_session.status <> 'completed'
      or public.is_within_session_edit_window(target_session.completed_at)
    )
$$;

comment on function public.is_session_editable(public.gym_sessions) is
  'True while a session can still be changed (decision D7): not cancelled, and if completed, within the 7-day edit window. E08''s write policies on session_exercises, session_sets and session_exercise_notes use it; PostgREST serves it as a computed field of gym_sessions.';

revoke execute on function public.session_edit_window_closes_at(timestamptz) from public, anon;
grant execute on function public.session_edit_window_closes_at(timestamptz) to authenticated;
revoke execute on function public.is_session_editable(public.gym_sessions) from public, anon;
grant execute on function public.is_session_editable(public.gym_sessions) to authenticated;

-- E07-T05's function with the lock added after the cancelled check.
--
-- Rejected:
-- * 23514 session_cancelled_read_only (any change to a cancelled session's
--   title, time or location)
-- * P0001 session_locked (a change to a locked session's title, time or
--   location, or a reopen, more than 7 days after completion; DETAIL is when
--   the edit window closed)
-- * 42501 session_details_owner_only (a member changing title, time or
--   location)
-- * 42501 session_cancel_owner_only
-- * 23514 session_status_transition_invalid (DETAIL names both statuses)
create or replace function public.enforce_gym_session_update()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  caller_id constant text := public.uid();
  is_caller_owner constant boolean := caller_id is null or caller_id = old.owner_id;
  are_details_changed constant boolean :=
    (new.title, new.scheduled_at, new.location)
      is distinct from (old.title, old.scheduled_at, old.location);
  is_reopen constant boolean := old.status = 'completed' and new.status = 'active';
begin
  if old.status = 'cancelled' and are_details_changed then
    raise exception using
      errcode = '23514',
      message = 'session_cancelled_read_only',
      detail = 'A cancelled session can''t be changed.';
  end if;

  if old.status = 'completed'
    and (are_details_changed or is_reopen)
    and not public.is_session_editable(old) then
    raise exception using
      errcode = 'P0001',
      message = 'session_locked',
      detail = to_char(
        public.session_edit_window_closes_at(old.completed_at) at time zone 'UTC',
        'YYYY-MM-DD"T"HH24:MI:SS"Z"'
      );
  end if;

  if not is_caller_owner and are_details_changed then
    raise exception using
      errcode = '42501',
      message = 'session_details_owner_only',
      detail = 'Only the session owner can change its title, time or location.';
  end if;

  if new.status = old.status then
    return new;
  end if;

  if new.status = 'cancelled' and not is_caller_owner then
    raise exception using
      errcode = '42501',
      message = 'session_cancel_owner_only',
      detail = 'Only the session owner can cancel it.';
  end if;

  case
    when old.status = 'planned' and new.status = 'active' then
      new.started_at := now();
    when old.status in ('planned', 'active') and new.status = 'cancelled' then
      null;
    when old.status = 'active' and new.status = 'completed' then
      new.completed_at := now();
    when is_reopen then
      -- Editable (checked above). Completing again records the new
      -- completion time, which starts a new edit window.
      new.completed_at := null;
    else
      raise exception using
        errcode = '23514',
        message = 'session_status_transition_invalid',
        detail = format('A session can''t go from %s to %s.', old.status, new.status),
        hint = 'Allowed: planned → active | cancelled; active → completed | cancelled; completed → active within 7 days of completion.';
  end case;
  return new;
end;
$$;

comment on function public.enforce_gym_session_update() is
  'Trigger function: a cancelled session is read-only; a completed one is locked after its 7-day edit window (is_session_editable: no detail changes, no reopen); only the owner edits details or cancels; enforces the status transitions and sets started_at / completed_at. Errors: session_cancelled_read_only, session_locked, session_details_owner_only, session_cancel_owner_only, session_status_transition_invalid.';

-- Leaving or removing someone changes who took part in the workout, so it
-- needs an editable session. Runs after
-- `session_participants_enforce_invite_status` (same event, triggers fire in
-- name order), so the transition and "who" checks come first. `security
-- invoker`: the leaver and the owner can read the session (accepted), and
-- the service role reads any.
--
-- Rejected:
-- * 23514 session_cancelled_read_only
-- * P0001 session_locked (DETAIL is when the edit window closed)
create or replace function public.enforce_session_editable_on_leave_or_remove()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  target_session public.gym_sessions;
begin
  select gym_session.* into target_session
    from public.gym_sessions as gym_session
   where gym_session.id = new.session_id;

  if target_session.status = 'cancelled' then
    raise exception using
      errcode = '23514',
      message = 'session_cancelled_read_only',
      detail = 'A cancelled session can''t be changed.';
  end if;

  if target_session.status = 'completed' and not public.is_session_editable(target_session) then
    raise exception using
      errcode = 'P0001',
      message = 'session_locked',
      detail = to_char(
        public.session_edit_window_closes_at(target_session.completed_at) at time zone 'UTC',
        'YYYY-MM-DD"T"HH24:MI:SS"Z"'
      );
  end if;

  return new;
end;
$$;

comment on function public.enforce_session_editable_on_leave_or_remove() is
  'Trigger function: nobody leaves or is removed from a cancelled session or a locked one (completed more than 7 days ago). Errors: session_cancelled_read_only, session_locked.';

drop trigger if exists session_participants_enforce_session_editable on public.session_participants;
create trigger session_participants_enforce_session_editable
  before update of invite_status on public.session_participants
  for each row
  when (new.invite_status in ('left', 'removed'))
  execute function public.enforce_session_editable_on_leave_or_remove();
