-- E07-T03: the Sessions page's History tab, one page at a time.
--
-- * `list_session_history(…)`: the caller's completed and cancelled sessions
--   (they were an accepted participant), newest first, `page_size` rows after
--   the cursor (`before_happened_at`, `before_session_id`) of the previous
--   page. A session "happened" when it started, or at its planned time if it
--   was cancelled before starting. The order (happened_at desc, id desc) is
--   total, so keyset pages never repeat or skip a session, even when new
--   sessions finish between two pages. PostgREST can't order or filter by
--   that expression through an embedded resource, hence a function.
--
-- `security invoker`: the gym_sessions / session_participants policies apply;
-- the caller's own participant rows are found through the user_id index.
--
-- Idempotent: every statement can run again on a database that has it.

create or replace function public.list_session_history(
  before_happened_at timestamptz default null,
  before_session_id uuid default null,
  page_size integer default 20
)
returns table (
  id uuid,
  title text,
  status public.gym_session_status,
  scheduled_at timestamptz,
  started_at timestamptz,
  happened_at timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$
  select gym_session.id,
         gym_session.title,
         gym_session.status,
         gym_session.scheduled_at,
         gym_session.started_at,
         coalesce(gym_session.started_at, gym_session.scheduled_at) as happened_at
    from public.session_participants as own_participation
    join public.gym_sessions as gym_session
      on gym_session.id = own_participation.session_id
   where own_participation.user_id = (select public.uid())
     and own_participation.invite_status = 'accepted'
     and gym_session.status in ('completed', 'cancelled')
     and (
       before_happened_at is null
       or before_session_id is null
       or (coalesce(gym_session.started_at, gym_session.scheduled_at), gym_session.id)
          < (before_happened_at, before_session_id)
     )
   order by happened_at desc, gym_session.id desc
   limit least(greatest(coalesce(page_size, 20), 1), 100)
$$;

comment on function public.list_session_history(timestamptz, uuid, integer) is
  'The caller''s completed and cancelled sessions (accepted participant), newest first by coalesce(started_at, scheduled_at) then id, after the given cursor; at most 100 rows. Used by the Sessions page''s History tab (keyset pagination).';

revoke execute on function public.list_session_history(timestamptz, uuid, integer) from public, anon;
grant execute on function public.list_session_history(timestamptz, uuid, integer) to authenticated;
