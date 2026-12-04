-- E07-T02: creating a session with its invitations, and when the caller last
-- trained with each co-participant.
--
-- * `create_gym_session(…)`: the New session form inserts the session and
--   invites the chosen buddies in one transaction, so a failed invitation
--   (e.g. someone stopped being a buddy meanwhile → 42501) leaves no session
--   behind. `security invoker`: the E07-T01 policies, triggers and column
--   grants apply exactly as they do to direct inserts (only the owner
--   invites, only buddies, the owner row is added by the trigger).
-- * `list_last_trained_together()`: for the Buddies page's "Last trained
--   together" line and order (E05-T04), one read for all buddies instead of
--   one per row.
--
-- Idempotent: every statement can run again on a database that has it.

-- Creates a session owned by the caller (planned or active; title / location
-- already trimmed, or left out; `scheduled_at` left out = now) and invites
-- `invitee_ids` (duplicates ignored). Returns the new session's id. The
-- optional parameters have defaults, so the generated types mark them
-- optional and the app leaves them out instead of sending null.
--
-- Rejected (the whole call, nothing is kept):
-- * 42501 RLS: signed out, or an invitee who isn't the caller's buddy
--   (including the caller themselves)
-- * 23514 session_initial_status_invalid, title / location checks
create or replace function public.create_gym_session(
  session_status public.gym_session_status,
  invitee_ids text[] default '{}',
  session_title text default null,
  session_scheduled_at timestamptz default null,
  session_location text default null
)
returns uuid
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  created_session_id uuid;
begin
  insert into public.gym_sessions (title, scheduled_at, location, status)
  values (session_title, coalesce(session_scheduled_at, now()), session_location, session_status)
  returning id into created_session_id;

  insert into public.session_participants (session_id, user_id)
  select distinct created_session_id, invitee_id
    from unnest(coalesce(invitee_ids, '{}'::text[])) as invitee_id;

  return created_session_id;
end;
$$;

comment on function public.create_gym_session(public.gym_session_status, text[], text, timestamptz, text) is
  'Creates a gym session owned by the caller (planned or active) and invites the given buddies in one transaction; returns its id. Security invoker: the gym_sessions / session_participants policies apply (a non-buddy invitee fails the whole call with 42501).';

-- For every user the caller trained with: the start of the latest completed
-- session both were accepted participants in. Users who left or were removed
-- don't count. Under the caller's RLS (security invoker); the caller's own
-- participant rows are found through the user_id index.
create or replace function public.list_last_trained_together()
returns table (user_id text, last_trained_together_at timestamptz)
language sql
stable
security invoker
set search_path = ''
as $$
  select partner.user_id, max(gym_session.started_at) as last_trained_together_at
    from public.session_participants as own_participation
    join public.session_participants as partner
      on partner.session_id = own_participation.session_id
     and partner.user_id <> own_participation.user_id
    join public.gym_sessions as gym_session
      on gym_session.id = own_participation.session_id
   where own_participation.user_id = (select public.uid())
     and own_participation.invite_status = 'accepted'
     and partner.invite_status = 'accepted'
     and gym_session.status = 'completed'
   group by partner.user_id
$$;

comment on function public.list_last_trained_together() is
  'For each user the caller shared a completed session with (both accepted participants): the latest such session''s started_at. Used for the buddy list''s "Last trained together".';

revoke execute on function public.create_gym_session(public.gym_session_status, text[], text, timestamptz, text) from public, anon;
revoke execute on function public.list_last_trained_together() from public, anon;
grant execute on function public.create_gym_session(public.gym_session_status, text[], text, timestamptz, text) to authenticated;
grant execute on function public.list_last_trained_together() to authenticated;
