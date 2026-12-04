-- E07-T04: answering session invitations.
--
-- The invitee accepts, declines or leaves with an update of their own
-- `invite_status` (E07-T01's policy and `enforce_session_participant_invite_status`
-- trigger). One rule was missing: an invitation to a session that has
-- already been completed or cancelled can't be accepted any more (joining a
-- finished session would make a member of a workout that is over, and could
-- open it to logging within the edit window). Declining it stays possible.
--
-- * 23514 session_invitation_closed (DETAIL names the session's status)
--
-- Runs after `session_participants_enforce_invite_status` (same event,
-- triggers fire in name order), so the transition and "who" checks come
-- first. `security invoker`: the invitee can read the session (invited), and
-- the service role reads any.
--
-- Idempotent: every statement can run again on a database that has it.

create or replace function public.enforce_session_open_on_accept()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  session_status public.gym_session_status;
begin
  select gym_session.status into session_status
    from public.gym_sessions as gym_session
   where gym_session.id = new.session_id;

  if session_status in ('completed', 'cancelled') then
    raise exception using
      errcode = '23514',
      message = 'session_invitation_closed',
      detail = format('The session is %s; its invitations can only be declined.', session_status);
  end if;

  return new;
end;
$$;

comment on function public.enforce_session_open_on_accept() is
  'Trigger function: an invitation can be accepted only while its session is planned or active. Error: session_invitation_closed.';

drop trigger if exists session_participants_enforce_open_session_on_accept on public.session_participants;
create trigger session_participants_enforce_open_session_on_accept
  before update of invite_status on public.session_participants
  for each row
  when (old.invite_status = 'invited' and new.invite_status = 'accepted')
  execute function public.enforce_session_open_on_accept();
