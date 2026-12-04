-- E05-T01: `buddy_connections`, gym buddy requests and friendships.
--
-- One row per pair of users, whatever the direction: `requester_id` sent the
-- request, `addressee_id` answers it. Removing a buddy or cancelling a
-- request deletes the row. Buddy connections decide who sees whose profile
-- (here) and who can be invited to sessions (E07), so the rules live in the
-- database:
--
-- * Users read only connections they are part of.
-- * Requests are sent with `send_buddy_request(target_user_id)` (auto-accepts
--   a request the other user already sent; re-sends after the 30-day decline
--   cooldown). A plain insert of a `pending` row as the requester is allowed
--   too, but it can't replace an existing row for the pair.
-- * Only the addressee answers: `pending` → `accepted` | `declined`;
--   `responded_at` is set by a trigger.
-- * Either side deletes (cancel / remove buddy), except that a declined
--   request can only be cleared by the addressee, so the requester can't skip
--   the cooldown by deleting it.
--
-- Idempotent: every statement can run again on a database that has it.

do $$
begin
  create type public.buddy_connection_status as enum ('pending', 'accepted', 'declined');
exception
  when duplicate_object then null;
end;
$$;

comment on type public.buddy_connection_status is
  'Status of a buddy connection: pending (sent, unanswered), accepted (buddies), declined (answered no; the requester may send again after 30 days).';

-- How another user relates to the signed-in user, from the caller's side.
-- `declined` rows read as `none`: the requester is not told why a request
-- disappeared (E05-T03).
do $$
begin
  create type public.buddy_relation as enum ('none', 'pending_out', 'pending_in', 'buddy');
exception
  when duplicate_object then null;
end;
$$;

comment on type public.buddy_relation is
  'Relation of a user to the caller: none, pending_out (caller sent a pending request), pending_in (they sent one to the caller), buddy (accepted).';

create table if not exists public.buddy_connections (
  id uuid primary key default gen_random_uuid(),
  -- Deleting a profile removes its connections (E10-T05 decides the rest).
  requester_id text not null default public.uid()
    references public.profiles (id) on delete cascade,
  addressee_id text not null
    references public.profiles (id) on delete cascade,
  status public.buddy_connection_status not null default 'pending',
  -- When the request was (last) sent.
  created_at timestamptz not null default now(),
  -- When the addressee accepted or declined ("Buddies since" for accepted
  -- rows); null while pending. Set by the buddy_connections_set_responded_at
  -- trigger.
  responded_at timestamptz,
  constraint buddy_connections_not_self check (requester_id <> addressee_id),
  constraint buddy_connections_responded_at_matches_status
    check ((status = 'pending') = (responded_at is null))
);

comment on table public.buddy_connections is
  'Buddy requests and friendships, one row per pair of users. Users read their own; send with send_buddy_request(); the addressee accepts or declines; either side deletes (a declined row only the addressee).';

-- One row per pair regardless of direction.
create unique index if not exists buddy_connections_pair_key
  on public.buddy_connections (
    least(requester_id, addressee_id),
    greatest(requester_id, addressee_id)
  );

-- "My connections" lookups from either side (lists, RLS, profile policy).
create index if not exists buddy_connections_requester_id_idx
  on public.buddy_connections (requester_id);
create index if not exists buddy_connections_addressee_id_idx
  on public.buddy_connections (addressee_id);

-- `responded_at` follows the status: now() when a request is answered, null
-- when a row goes back to pending (send_buddy_request re-sending it).
create or replace function public.set_buddy_connection_responded_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'pending' then
    new.responded_at := null;
  else
    new.responded_at := now();
  end if;
  return new;
end;
$$;

comment on function public.set_buddy_connection_responded_at() is
  'Trigger function: sets buddy_connections.responded_at to now() when the status changes to accepted/declined, null when it changes back to pending.';

drop trigger if exists buddy_connections_set_responded_at on public.buddy_connections;
create trigger buddy_connections_set_responded_at
  before update of status on public.buddy_connections
  for each row
  when (old.status is distinct from new.status)
  execute function public.set_buddy_connection_responded_at();

alter table public.buddy_connections enable row level security;

drop policy if exists "buddy_connections: parties can read" on public.buddy_connections;
create policy "buddy_connections: parties can read"
  on public.buddy_connections for select
  to authenticated
  using ((select public.uid()) in (requester_id, addressee_id));

drop policy if exists "buddy_connections: users can send requests" on public.buddy_connections;
create policy "buddy_connections: users can send requests"
  on public.buddy_connections for insert
  to authenticated
  with check (requester_id = (select public.uid()) and status = 'pending');

-- Both parties pass `using` while the request is pending, so the requester
-- trying to answer their own request gets an error from `with check`
-- (42501) instead of silently updating nothing. Answered rows can't be
-- changed again.
drop policy if exists "buddy_connections: addressee can answer" on public.buddy_connections;
create policy "buddy_connections: addressee can answer"
  on public.buddy_connections for update
  to authenticated
  using ((select public.uid()) in (requester_id, addressee_id) and status = 'pending')
  with check (addressee_id = (select public.uid()) and status in ('accepted', 'declined'));

drop policy if exists "buddy_connections: parties can delete" on public.buddy_connections;
create policy "buddy_connections: parties can delete"
  on public.buddy_connections for delete
  to authenticated
  using (
    addressee_id = (select public.uid())
    or (requester_id = (select public.uid()) and status <> 'declined')
  );

-- Supabase grants every table to anon/authenticated by default; narrow that
-- to what the policies need. Users write only the columns below (others →
-- 42501): `created_at` and `responded_at` are set by the database.
revoke all on public.buddy_connections from anon;
revoke all on public.buddy_connections from authenticated;
grant select, delete on public.buddy_connections to authenticated;
grant insert (requester_id, addressee_id, status) on public.buddy_connections to authenticated;
grant update (status) on public.buddy_connections to authenticated;

-- Live updates for E05-T06 (Supabase Realtime `postgres_changes`, filtered
-- by the select policy above).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
    and not exists (
      select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'buddy_connections'
    ) then
    alter publication supabase_realtime add table public.buddy_connections;
  end if;
end;
$$;

-- Profiles are visible to their owner, to buddies and to users with a
-- pending request either way (to show who sent / was sent a request). The
-- subquery runs under the caller's buddy_connections policy, which only
-- shows their own connections. Session co-participants follow in E07-T01.
drop policy if exists "profiles: users can read their own profile" on public.profiles;
drop policy if exists "profiles: users can read own, buddy and requester profiles" on public.profiles;
create policy "profiles: users can read own, buddy and requester profiles"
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
  );

-- Display-name search in search_users(): accent- and case-insensitive,
-- prefix of the name or of any word in it (LIKE '%…'), so a trigram index.
create index if not exists profiles_display_name_search_idx
  on public.profiles
  using gin (lower(public.f_unaccent(display_name)) extensions.gin_trgm_ops);

-- True when the two users are buddies (an accepted connection in either
-- direction). For RLS policies (E07: invite only buddies) and server code.
-- `security definer` so it sees the connection whatever the caller's RLS;
-- a signed-in caller only gets an answer about themselves (always false
-- for other pairs), so it can't be used to map other users' friendships.
create or replace function public.are_buddies(first_user_id text, second_user_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.buddy_connections as connection
     where connection.status = 'accepted'
       and least(connection.requester_id, connection.addressee_id)
           = least(first_user_id, second_user_id)
       and greatest(connection.requester_id, connection.addressee_id)
           = greatest(first_user_id, second_user_id)
       and (
         (select public.uid()) is null
         or (select public.uid()) in (first_user_id, second_user_id)
       )
  )
$$;

comment on function public.are_buddies(text, text) is
  'True when the two users have an accepted buddy connection (either direction). Signed-in callers get false for pairs they are not part of; the service role may ask about any pair.';

-- Find people to add: an exact (case-insensitive) email match, or a
-- display-name prefix of at least 3 characters (of the name or any word in
-- it, ignoring case and accents). Never returns the caller or any email.
-- `security definer` because profiles of strangers are hidden by RLS.
-- Email matches come first, then by name; at most 20 rows.
create or replace function public.search_users(query text)
returns table (
  id text,
  display_name text,
  avatar_url text,
  relation public.buddy_relation
)
language sql
stable
security definer
set search_path = ''
as $$
  with search as (
    select
      lower(btrim(query)) as email,
      -- LIKE pattern of the normalized query with %, _ and \ escaped.
      replace(replace(replace(
        lower(public.f_unaccent(btrim(query))),
        '\', '\\'), '%', '\%'), '_', '\_') as name_pattern,
      char_length(btrim(query)) >= 3 as can_match_name,
      (select public.uid()) as caller_id
  )
  select
    profile.id,
    profile.display_name,
    profile.avatar_url,
    case
      when connection.status = 'accepted' then 'buddy'
      when connection.status = 'pending' and connection.requester_id = search.caller_id
        then 'pending_out'
      when connection.status = 'pending' then 'pending_in'
      else 'none'
    end::public.buddy_relation as relation
  from search
  join public.profiles as profile
    on profile.id <> search.caller_id
   and (
     profile.email = search.email
     or (
       search.can_match_name
       and (
         lower(public.f_unaccent(profile.display_name)) like search.name_pattern || '%'
         or lower(public.f_unaccent(profile.display_name)) like '% ' || search.name_pattern || '%'
       )
     )
   )
  left join public.buddy_connections as connection
    on least(connection.requester_id, connection.addressee_id) = least(profile.id, search.caller_id)
   and greatest(connection.requester_id, connection.addressee_id) = greatest(profile.id, search.caller_id)
  where search.caller_id is not null
    and search.email <> ''
  order by profile.email = search.email desc, profile.display_name, profile.id
  limit 20
$$;

comment on function public.search_users(text) is
  'Buddy search for the signed-in user: exact email or display-name prefix (>= 3 characters), excluding the caller, max 20. Returns id, display_name, avatar_url and the relation to the caller; never emails.';

-- Sends a buddy request from the caller to `target_user_id`, atomically
-- (the pair is locked for the transaction), and returns the new relation:
--
-- * no connection → a pending request ('pending_out');
-- * the target already requested the caller → both become buddies ('buddy');
-- * the caller declined the target earlier → a new request the other way
--   round ('pending_out');
-- * the target declined the caller ≥ 30 days ago → the request is sent again
--   ('pending_out').
--
-- Rejected (the message is a stable key for the app to translate):
-- * 42501 not_signed_in
-- * 23514 buddy_request_to_self
-- * P0002 buddy_request_target_not_found
-- * 23505 buddy_request_already_sent, buddy_request_already_buddies
-- * P0001 buddy_request_cooldown (the target declined < 30 days ago; DETAIL
--   is the time from which it can be sent again)
create or replace function public.send_buddy_request(target_user_id text)
returns public.buddy_relation
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id constant text := public.uid();
  decline_cooldown constant interval := interval '30 days';
  existing public.buddy_connections;
begin
  if caller_id is null then
    raise exception using errcode = '42501', message = 'not_signed_in';
  end if;
  if caller_id = target_user_id then
    raise exception using errcode = '23514', message = 'buddy_request_to_self';
  end if;
  if not exists (select 1 from public.profiles where id = target_user_id) then
    raise exception using errcode = 'P0002', message = 'buddy_request_target_not_found';
  end if;

  -- Serializes concurrent requests for this pair (A → B and B → A at once).
  perform pg_advisory_xact_lock(
    hashtextextended(least(caller_id, target_user_id) || ':' || greatest(caller_id, target_user_id), 0)
  );

  select * into existing
    from public.buddy_connections as connection
   where least(connection.requester_id, connection.addressee_id) = least(caller_id, target_user_id)
     and greatest(connection.requester_id, connection.addressee_id) = greatest(caller_id, target_user_id)
   for update;

  if not found then
    insert into public.buddy_connections (requester_id, addressee_id)
    values (caller_id, target_user_id);
    return 'pending_out';
  end if;

  if existing.status = 'accepted' then
    raise exception using errcode = '23505', message = 'buddy_request_already_buddies';
  end if;

  if existing.status = 'pending' then
    if existing.requester_id = caller_id then
      raise exception using errcode = '23505', message = 'buddy_request_already_sent';
    end if;
    update public.buddy_connections
       set status = 'accepted'
     where id = existing.id;
    return 'buddy';
  end if;

  -- Declined: the requester waits out the cooldown; the addressee who
  -- declined may send their own request at any time.
  if existing.requester_id = caller_id
    and existing.responded_at > now() - decline_cooldown then
    raise exception using
      errcode = 'P0001',
      message = 'buddy_request_cooldown',
      detail = to_char(
        (existing.responded_at + decline_cooldown) at time zone 'UTC',
        'YYYY-MM-DD"T"HH24:MI:SS"Z"'
      );
  end if;

  update public.buddy_connections
     set requester_id = caller_id,
         addressee_id = target_user_id,
         status = 'pending',
         created_at = now()
   where id = existing.id;
  return 'pending_out';
end;
$$;

comment on function public.send_buddy_request(text) is
  'Sends a buddy request from the caller; auto-accepts when the target already requested the caller; enforces the 30-day cooldown after a decline. Returns the new relation (pending_out | buddy). Errors: not_signed_in, buddy_request_to_self, buddy_request_target_not_found, buddy_request_already_sent, buddy_request_already_buddies, buddy_request_cooldown.';

-- Functions are executable by PUBLIC (and Supabase adds anon/authenticated)
-- by default. Signed-out users get none of these; signed-in users call them
-- as RPCs (and policies call are_buddies() as the querying user).
revoke execute on function public.are_buddies(text, text) from public, anon;
revoke execute on function public.search_users(text) from public, anon;
revoke execute on function public.send_buddy_request(text) from public, anon;
grant execute on function public.are_buddies(text, text) to authenticated;
grant execute on function public.search_users(text) to authenticated;
grant execute on function public.send_buddy_request(text) to authenticated;
