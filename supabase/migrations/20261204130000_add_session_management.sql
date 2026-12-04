-- E07-T05: managing a session from its page.
--
-- * Cancelled sessions are read-only: E07-T01 let the owner still change the
--   title, time or location of a cancelled session. The update trigger now
--   refuses that (the status could never change anyway).
--   → 23514 session_cancelled_read_only
-- * Re-inviting: "Invite buddies" on the session page may pick someone who
--   declined, left or was removed. Their row can't be inserted again
--   (primary key), so the owner moves it back: declined | left | removed →
--   invited (E07-T01 decision). The trigger lets only the owner do it and
--   makes it a fresh invitation (invited_by = the owner, created_at = now,
--   responded_at cleared); the owner's update policy allows it only while
--   the session is planned or active and only for a buddy, like a new
--   invitation.
--   → 42501 session_reinvite_owner_only (anyone else, e.g. the user
--     themselves)
-- * `invite_to_gym_session(session, invitee_ids)`: invites buddies to an
--   existing session in one transaction, re-inviting those who said no and
--   skipping those already going or invited. `security invoker`, so the
--   policies above decide (a non-buddy or a finished session → 42501, the
--   whole call fails).
--
-- Idempotent: every statement can run again on a database that has it.

-- E07-T01's function with the cancelled check added first.
--
-- Rejected:
-- * 23514 session_cancelled_read_only (any change to a cancelled session's
--   title, time or location)
-- * 42501 session_details_owner_only (a member changing title, time or
--   location)
-- * 42501 session_cancel_owner_only
-- * 23514 session_status_transition_invalid (DETAIL names both statuses)
-- * P0001 session_locked (reopen more than 7 days after completion; DETAIL is
--   when the edit window closed)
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
begin
  if old.status = 'cancelled' and are_details_changed then
    raise exception using
      errcode = '23514',
      message = 'session_cancelled_read_only',
      detail = 'A cancelled session can''t be changed.';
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
    when old.status = 'completed' and new.status = 'active' then
      if not public.is_within_session_edit_window(old.completed_at) then
        raise exception using
          errcode = 'P0001',
          message = 'session_locked',
          detail = to_char(
            (old.completed_at + interval '7 days') at time zone 'UTC',
            'YYYY-MM-DD"T"HH24:MI:SS"Z"'
          );
      end if;
      -- Completing again records the new completion time.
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
  'Trigger function: a cancelled session is read-only; only the owner edits details or cancels; enforces the status transitions (reopen within the 7-day edit window) and sets started_at / completed_at. Errors: session_cancelled_read_only, session_details_owner_only, session_cancel_owner_only, session_status_transition_invalid, session_locked.';

-- E07-T01's function with the owner's re-invitation added.
--
-- Rejected:
-- * 23514 session_owner_cannot_leave (the owner's row never changes; the
--   owner cancels the session instead)
-- * 23514 session_invite_status_transition_invalid (DETAIL names both)
-- * 42501 session_reinvite_owner_only
-- * 42501 session_invitation_response_invitee_only (accept, decline, leave
--   for someone else)
-- * 42501 session_participant_removal_owner_only
create or replace function public.enforce_session_participant_invite_status()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  caller_id constant text := public.uid();
  is_reinvite constant boolean :=
    old.invite_status in ('declined', 'left', 'removed') and new.invite_status = 'invited';
  session_owner_id text;
begin
  if old.role = 'owner' then
    raise exception using
      errcode = '23514',
      message = 'session_owner_cannot_leave',
      detail = 'The session owner always takes part; cancel the session instead.';
  end if;

  if not (
    (old.invite_status = 'invited' and new.invite_status in ('accepted', 'declined', 'removed'))
    or (old.invite_status = 'accepted' and new.invite_status in ('left', 'removed'))
    or is_reinvite
  ) then
    raise exception using
      errcode = '23514',
      message = 'session_invite_status_transition_invalid',
      detail = format('An invitation can''t go from %s to %s.', old.invite_status, new.invite_status),
      hint = 'Allowed: invited → accepted | declined | removed; accepted → left | removed; declined | left | removed → invited (the owner).';
  end if;

  if caller_id is not null and (is_reinvite or new.invite_status = 'removed') then
    -- Under the caller's RLS: a user who can't see the session isn't its owner.
    select gym_session.owner_id into session_owner_id
      from public.gym_sessions as gym_session
     where gym_session.id = old.session_id;
    if session_owner_id is distinct from caller_id then
      if is_reinvite then
        raise exception using
          errcode = '42501',
          message = 'session_reinvite_owner_only',
          detail = 'Only the session owner can invite someone again.';
      end if;
      raise exception using
        errcode = '42501',
        message = 'session_participant_removal_owner_only',
        detail = 'Only the session owner can remove a participant.';
    end if;
  elsif caller_id is not null and caller_id <> old.user_id then
    raise exception using
      errcode = '42501',
      message = 'session_invitation_response_invitee_only',
      detail = 'Only the invited user can accept, decline or leave.';
  end if;

  if is_reinvite then
    -- A new invitation: from the owner, now, not answered yet.
    new.invited_by := coalesce(caller_id, old.invited_by);
    new.created_at := now();
    new.responded_at := null;
  else
    new.responded_at := now();
  end if;
  return new;
end;
$$;

comment on function public.enforce_session_participant_invite_status() is
  'Trigger function: invitation transitions (invited → accepted | declined | removed, accepted → left | removed, declined | left | removed → invited); only the invitee responds or leaves, only the owner removes or re-invites (a fresh invitation: invited_by, created_at, responded_at reset), the owner row never changes; sets responded_at. Errors: session_owner_cannot_leave, session_invite_status_transition_invalid, session_reinvite_owner_only, session_invitation_response_invitee_only, session_participant_removal_owner_only.';

-- The owner's update: remove anyone, or invite again someone who declined,
-- left or was removed (the trigger checks which); a re-invitation has the
-- same conditions as a new one (planned / active session, a buddy).
drop policy if exists "session_participants: owner can remove" on public.session_participants;
drop policy if exists "session_participants: owner can remove or re-invite" on public.session_participants;
create policy "session_participants: owner can remove or re-invite"
  on public.session_participants for update
  to authenticated
  using (
    exists (
      select 1
        from public.gym_sessions as gym_session
       where gym_session.id = session_id
         and gym_session.owner_id = (select public.uid())
    )
  )
  with check (
    exists (
      select 1
        from public.gym_sessions as gym_session
       where gym_session.id = session_id
         and gym_session.owner_id = (select public.uid())
    )
    and (
      invite_status = 'removed'
      or (
        invite_status = 'invited'
        and exists (
          select 1
            from public.gym_sessions as gym_session
           where gym_session.id = session_id
             and gym_session.status in ('planned', 'active')
        )
        and public.are_buddies((select public.uid()), user_id)
      )
    )
  );

-- Invites `invitee_ids` to a session the caller owns: re-invites those who
-- declined, left or were removed, inserts invitations for the others, and
-- leaves people already going or invited as they are (duplicates ignored).
--
-- Rejected (the whole call, nothing is kept):
-- * 42501 RLS: signed out, not the owner, the session isn't planned or
--   active, or an invitee who isn't the caller's buddy
create or replace function public.invite_to_gym_session(
  target_session_id uuid,
  invitee_ids text[]
)
returns void
language plpgsql
volatile
security invoker
set search_path = ''
as $$
begin
  update public.session_participants as participant
     set invite_status = 'invited'
   where participant.session_id = target_session_id
     and participant.user_id = any (invitee_ids)
     and participant.invite_status in ('declined', 'left', 'removed');

  insert into public.session_participants (session_id, user_id)
  select distinct target_session_id, invitee_id
    from unnest(coalesce(invitee_ids, '{}'::text[])) as invitee_id
   where not exists (
     select 1
       from public.session_participants as participant
      where participant.session_id = target_session_id
        and participant.user_id = invitee_id
   )
  on conflict (session_id, user_id) do nothing;
end;
$$;

comment on function public.invite_to_gym_session(uuid, text[]) is
  'Invites buddies to a gym session the caller owns in one transaction: re-invites those who declined, left or were removed, inserts the rest, skips people already going or invited. Security invoker: a non-owner, a finished session or a non-buddy fails the whole call with 42501.';

revoke execute on function public.invite_to_gym_session(uuid, text[]) from public, anon;
grant execute on function public.invite_to_gym_session(uuid, text[]) to authenticated;
