-- E07-T01: `gym_sessions` and `session_participants`, the session lifecycle.
--
-- Sessions decide who sees and logs which data (E08), so the rules live in
-- the database:
--
-- * Creating a session adds its owner as an accepted participant (trigger).
-- * Members (accepted participants) and invited users read a session and its
--   participant list; nobody else does. `is_session_member()` and
--   `can_view_session()` answer it for policies (security definer: the
--   participant policies would otherwise query their own table).
-- * Status moves only along planned → active | cancelled,
--   active → completed | cancelled, completed → active (reopen, within the
--   7-day edit window, D7); `started_at` / `completed_at` are set by the
--   database. Any member changes the status; only the owner cancels and edits
--   the details.
-- * The owner invites only buddies (`are_buddies()`, checked in the insert
--   policy only: removing a buddy later never touches a session, E05-T04);
--   the invitee accepts / declines / leaves; the owner removes.
-- * Co-participants see each other's profiles.
--
-- Error messages are stable keys for the app to translate (DETAIL says it in
-- English for logs and SQL users).
--
-- Idempotent: every statement can run again on a database that has it.

do $$
begin
  create type public.gym_session_status as enum ('planned', 'active', 'completed', 'cancelled');
exception
  when duplicate_object then null;
end;
$$;

comment on type public.gym_session_status is
  'Status of a gym session: planned → active | cancelled, active → completed | cancelled, completed → active (reopen within the 7-day edit window).';

do $$
begin
  create type public.session_participant_role as enum ('owner', 'participant');
exception
  when duplicate_object then null;
end;
$$;

comment on type public.session_participant_role is
  'Role of a session participant: owner (created the session, always accepted) or participant (invited by the owner).';

-- `left` and `removed` keep the row (Q4: the participant's logged data stays
-- theirs), but end access to the session like `declined`.
do $$
begin
  create type public.session_invite_status as enum ('invited', 'accepted', 'declined', 'left', 'removed');
exception
  when duplicate_object then null;
end;
$$;

comment on type public.session_invite_status is
  'Invitation status of a session participant: invited → accepted | declined | removed, accepted → left | removed. Only invited and accepted users see the session.';

create table if not exists public.gym_sessions (
  id uuid primary key default gen_random_uuid(),
  -- Deleting a profile removes its sessions (E10-T05 decides the rest).
  owner_id text not null default public.uid()
    references public.profiles (id) on delete cascade,
  -- Optional; the app shows a generated default ("Tuesday session") when null.
  title text,
  scheduled_at timestamptz not null default now(),
  -- Set by the gym_sessions_prepare_insert / gym_sessions_enforce_update
  -- triggers, not writable by users.
  started_at timestamptz,
  completed_at timestamptz,
  status public.gym_session_status not null default 'planned',
  location text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint gym_sessions_title_trimmed
    check (title is null or (title = btrim(title) and char_length(title) between 1 and 100)),
  constraint gym_sessions_location_trimmed
    check (location is null or (location = btrim(location) and char_length(location) between 1 and 100)),
  -- A cancelled session keeps started_at when it was cancelled while active.
  constraint gym_sessions_started_at_matches_status
    check (
      (status <> 'planned' or started_at is null)
      and (status not in ('active', 'completed') or started_at is not null)
    ),
  constraint gym_sessions_completed_at_matches_status
    check ((status = 'completed') = (completed_at is not null))
);

comment on table public.gym_sessions is
  'Gym sessions. Members and invited users read them; users create their own (planned or active, owner added as participant); any member changes the status along the allowed transitions; only the owner cancels or edits details. No deletes by users.';

create index if not exists gym_sessions_owner_id_idx
  on public.gym_sessions (owner_id);

create table if not exists public.session_participants (
  session_id uuid not null
    references public.gym_sessions (id) on delete cascade,
  user_id text not null
    references public.profiles (id) on delete cascade,
  role public.session_participant_role not null default 'participant',
  invite_status public.session_invite_status not null default 'invited',
  -- Who sent the invitation; null for the owner's own row.
  invited_by text default public.uid()
    references public.profiles (id) on delete set null,
  -- When the user was invited (the owner: when the session was created).
  created_at timestamptz not null default now(),
  -- When invite_status last changed (accepted, declined, left, removed);
  -- null while invited. Set by the session_participants_enforce_invite_status
  -- trigger.
  responded_at timestamptz,
  primary key (session_id, user_id),
  constraint session_participants_owner_accepted
    check (role <> 'owner' or invite_status = 'accepted'),
  constraint session_participants_responded_at_matches_status
    check ((invite_status = 'invited') = (responded_at is null))
);

comment on table public.session_participants is
  'Who takes part in a gym session. Members and invited users read the list; the owner invites buddies; the invitee accepts, declines or leaves; the owner removes. Rows are never deleted by users.';

-- "My sessions / my invitations" lookups and the profile policy.
create index if not exists session_participants_user_id_idx
  on public.session_participants (user_id);

create unique index if not exists session_participants_one_owner_key
  on public.session_participants (session_id)
  where role = 'owner';

drop trigger if exists gym_sessions_set_updated_at on public.gym_sessions;
create trigger gym_sessions_set_updated_at
  before update on public.gym_sessions
  for each row execute function public.set_updated_at();

-- The D7 edit window in one place: a completed session can be reopened (and,
-- from E07-T06, its logged data changed) until 7 days after completion.
-- E07-T06's is_session_editable(session) reuses it.
create or replace function public.is_within_session_edit_window(session_completed_at timestamptz)
returns boolean
language sql
stable
set search_path = ''
as $$
  select session_completed_at > now() - interval '7 days'
$$;

comment on function public.is_within_session_edit_window(timestamptz) is
  'True while a session completed at session_completed_at is still editable: less than 7 days ago (decision D7).';

-- Sessions start planned (later) or active (start now); started_at is now()
-- for an active one. Users can't write the timestamps (no column grant);
-- this also overrides what the service role sends.
--
-- Rejected: 23514 session_initial_status_invalid
create or replace function public.prepare_gym_session_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status not in ('planned', 'active') then
    raise exception using
      errcode = '23514',
      message = 'session_initial_status_invalid',
      detail = format('A new session must be planned or active, not %s.', new.status);
  end if;
  new.started_at := case when new.status = 'active' then now() end;
  new.completed_at := null;
  return new;
end;
$$;

comment on function public.prepare_gym_session_insert() is
  'Trigger function: a new gym session must be planned or active; sets started_at (now() when active) and clears completed_at.';

drop trigger if exists gym_sessions_prepare_insert on public.gym_sessions;
create trigger gym_sessions_prepare_insert
  before insert on public.gym_sessions
  for each row execute function public.prepare_gym_session_insert();

-- `security definer`: the owner's row is `owner` + `accepted`, which the
-- participant insert policy (invites) doesn't allow.
create or replace function public.add_gym_session_owner_participant()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.session_participants (session_id, user_id, role, invite_status, invited_by, responded_at)
  values (new.id, new.owner_id, 'owner', 'accepted', null, now());
  return null;
end;
$$;

comment on function public.add_gym_session_owner_participant() is
  'Trigger function: adds the owner of a new gym session as its accepted participant with role owner.';

drop trigger if exists gym_sessions_add_owner_participant on public.gym_sessions;
create trigger gym_sessions_add_owner_participant
  after insert on public.gym_sessions
  for each row execute function public.add_gym_session_owner_participant();

-- Who may change what, and the status transitions. The update policy lets
-- every member through; this decides the rest. The service role (no uid())
-- skips the "who" checks but not the transitions.
--
-- Rejected:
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
begin
  if not is_caller_owner
    and (new.title, new.scheduled_at, new.location)
        is distinct from (old.title, old.scheduled_at, old.location) then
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
  'Trigger function: only the owner edits details or cancels; enforces the status transitions (reopen within the 7-day edit window) and sets started_at / completed_at. Errors: session_details_owner_only, session_cancel_owner_only, session_status_transition_invalid, session_locked.';

drop trigger if exists gym_sessions_enforce_update on public.gym_sessions;
create trigger gym_sessions_enforce_update
  before update on public.gym_sessions
  for each row execute function public.enforce_gym_session_update();

-- Invitation transitions and who makes them. The service role (no uid())
-- skips the "who" checks but not the transitions.
--
-- Rejected:
-- * 23514 session_owner_cannot_leave (the owner's row never changes; the
--   owner cancels the session instead)
-- * 23514 session_invite_status_transition_invalid (DETAIL names both)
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
  ) then
    raise exception using
      errcode = '23514',
      message = 'session_invite_status_transition_invalid',
      detail = format('An invitation can''t go from %s to %s.', old.invite_status, new.invite_status),
      hint = 'Allowed: invited → accepted | declined | removed; accepted → left | removed.';
  end if;

  if caller_id is not null and new.invite_status = 'removed' then
    -- Under the caller's RLS: a user who can't see the session isn't its owner.
    select gym_session.owner_id into session_owner_id
      from public.gym_sessions as gym_session
     where gym_session.id = old.session_id;
    if session_owner_id is distinct from caller_id then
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

  new.responded_at := now();
  return new;
end;
$$;

comment on function public.enforce_session_participant_invite_status() is
  'Trigger function: invitation transitions (invited → accepted | declined | removed, accepted → left | removed); only the invitee responds or leaves, only the owner removes, the owner row never changes; sets responded_at. Errors: session_owner_cannot_leave, session_invite_status_transition_invalid, session_invitation_response_invitee_only, session_participant_removal_owner_only.';

drop trigger if exists session_participants_enforce_invite_status on public.session_participants;
create trigger session_participants_enforce_invite_status
  before update of invite_status on public.session_participants
  for each row
  when (old.invite_status is distinct from new.invite_status)
  execute function public.enforce_session_participant_invite_status();

-- True when `target_user_id` is an accepted participant (owner included) of
-- the session: may log in it (E08) and change its status. `security definer`
-- so policies on session_participants can use it without recursion. A
-- signed-in caller only gets answers about sessions they may see (else
-- false); the service role about any.
create or replace function public.is_session_member(target_session_id uuid, target_user_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.session_participants as participant
     where participant.session_id = target_session_id
       and participant.user_id = target_user_id
       and participant.invite_status = 'accepted'
  )
  and (
    (select public.uid()) is null
    or (select public.uid()) = target_user_id
    or exists (
      select 1
        from public.session_participants as caller
       where caller.session_id = target_session_id
         and caller.user_id = (select public.uid())
         and caller.invite_status in ('invited', 'accepted')
    )
  )
$$;

comment on function public.is_session_member(uuid, text) is
  'True when the user is an accepted participant (owner included) of the session. Signed-in callers get false for sessions they can''t see; the service role may ask about any.';

-- True when the caller is a member of the session or invited to it: may read
-- the session and its participants. Declined, left and removed users can't.
create or replace function public.can_view_session(target_session_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.session_participants as participant
     where participant.session_id = target_session_id
       and participant.user_id = (select public.uid())
       and participant.invite_status in ('invited', 'accepted')
  )
$$;

comment on function public.can_view_session(uuid) is
  'True when the signed-in user is an accepted or invited participant of the session (may read it and its participants).';

alter table public.gym_sessions enable row level security;
alter table public.session_participants enable row level security;

-- `owner_id` too: during the insert's RETURNING the owner's participant row
-- (after-insert trigger) isn't visible yet.
drop policy if exists "gym_sessions: members and invitees can read" on public.gym_sessions;
create policy "gym_sessions: members and invitees can read"
  on public.gym_sessions for select
  to authenticated
  using (owner_id = (select public.uid()) or public.can_view_session(id));

drop policy if exists "gym_sessions: users can create their own" on public.gym_sessions;
create policy "gym_sessions: users can create their own"
  on public.gym_sessions for insert
  to authenticated
  with check (owner_id = (select public.uid()));

-- Any member; the gym_sessions_enforce_update trigger limits details and
-- cancelling to the owner and enforces the transitions.
drop policy if exists "gym_sessions: members can update" on public.gym_sessions;
create policy "gym_sessions: members can update"
  on public.gym_sessions for update
  to authenticated
  using (public.is_session_member(id, (select public.uid())))
  with check (public.is_session_member(id, (select public.uid())));

-- Own rows too, so a user who declines or leaves still passes the update's
-- read check (and can tell they were removed).
drop policy if exists "session_participants: members and invitees can read" on public.session_participants;
create policy "session_participants: members and invitees can read"
  on public.session_participants for select
  to authenticated
  using (user_id = (select public.uid()) or public.can_view_session(session_id));

-- Invites: only the owner, only buddies, only while the session is planned
-- or active. `are_buddies` is checked here only: an invited or joined user
-- keeps their place when the buddy connection is removed later (E05-T04).
drop policy if exists "session_participants: owner can invite buddies" on public.session_participants;
create policy "session_participants: owner can invite buddies"
  on public.session_participants for insert
  to authenticated
  with check (
    role = 'participant'
    and invite_status = 'invited'
    and invited_by = (select public.uid())
    and exists (
      select 1
        from public.gym_sessions as gym_session
       where gym_session.id = session_id
         and gym_session.owner_id = (select public.uid())
         and gym_session.status in ('planned', 'active')
    )
    and public.are_buddies((select public.uid()), user_id)
  );

-- The trigger session_participants_enforce_invite_status decides which
-- transitions each of them may make.
drop policy if exists "session_participants: invitee can respond" on public.session_participants;
create policy "session_participants: invitee can respond"
  on public.session_participants for update
  to authenticated
  using (user_id = (select public.uid()))
  with check (user_id = (select public.uid()));

drop policy if exists "session_participants: owner can remove" on public.session_participants;
create policy "session_participants: owner can remove"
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
    invite_status = 'removed'
    and exists (
      select 1
        from public.gym_sessions as gym_session
       where gym_session.id = session_id
         and gym_session.owner_id = (select public.uid())
    )
  );

-- Supabase grants every table to anon/authenticated by default; narrow that
-- to what the policies need. No deletes (cancel / leave / remove instead);
-- timestamps, owner_id changes, roles and invited_by aren't writable (42501).
revoke all on public.gym_sessions from anon;
revoke all on public.gym_sessions from authenticated;
grant select on public.gym_sessions to authenticated;
grant insert (owner_id, title, scheduled_at, status, location) on public.gym_sessions to authenticated;
grant update (title, scheduled_at, status, location) on public.gym_sessions to authenticated;

revoke all on public.session_participants from anon;
revoke all on public.session_participants from authenticated;
grant select on public.session_participants to authenticated;
grant insert (session_id, user_id) on public.session_participants to authenticated;
grant update (invite_status) on public.session_participants to authenticated;

-- Functions are executable by PUBLIC (and Supabase adds anon/authenticated)
-- by default. Policies and triggers call these as the signed-in user.
revoke execute on function public.is_within_session_edit_window(timestamptz) from public, anon;
revoke execute on function public.is_session_member(uuid, text) from public, anon;
revoke execute on function public.can_view_session(uuid) from public, anon;
grant execute on function public.is_within_session_edit_window(timestamptz) to authenticated;
grant execute on function public.is_session_member(uuid, text) to authenticated;
grant execute on function public.can_view_session(uuid) to authenticated;

-- Profiles: own, buddies and pending requests (E05-T01), plus everyone on
-- the participant list of a session the caller is a member of or invited to
-- (also after a buddy removal). Both subqueries run under the caller's RLS.
drop policy if exists "profiles: users can read own, buddy and requester profiles" on public.profiles;
drop policy if exists "profiles: self, buddies, requests and co-participants can read" on public.profiles;
create policy "profiles: self, buddies, requests and co-participants can read"
  on public.profiles for select
  to authenticated
  using (
    id = (select public.uid())
    or id in (
      select case
               when connection.requester_id = (select public.uid())
                 then connection.addressee_id
               else connection.requester_id
             end
        from public.buddy_connections as connection
       where (select public.uid()) in (connection.requester_id, connection.addressee_id)
         and connection.status in ('pending', 'accepted')
    )
    or id in (
      select co_participant.user_id
        from public.session_participants as own_participation
        join public.session_participants as co_participant
          on co_participant.session_id = own_participation.session_id
       where own_participation.user_id = (select public.uid())
         and own_participation.invite_status in ('invited', 'accepted')
    )
  );

-- Live session updates (E07-T05 shows changes after a refresh; E08-T07 makes
-- them live; invitations can notify like E05-T06). Rows are never deleted by
-- users, and updates carry the filter columns in the new row, so the default
-- replica identity is enough.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'gym_sessions'
    ) then
      alter publication supabase_realtime add table public.gym_sessions;
    end if;
    if not exists (
      select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'session_participants'
    ) then
      alter publication supabase_realtime add table public.session_participants;
    end if;
  end if;
end;
$$;
