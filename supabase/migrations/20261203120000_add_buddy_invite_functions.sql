-- E05-T05: buddy invite links, `/{locale}/buddies/add/{invite_code}`.
--
-- `profiles.invite_code` exists since E04-T03 (unique, 16 base64url
-- characters, not writable by users). Two RPCs make it usable:
--
-- * `find_user_by_invite_code(code)`: who a link belongs to. Strangers'
--   profiles are hidden by RLS, so it is `security definer` and returns only
--   what the invite page shows (never the email).
-- * `regenerate_invite_code()`: gives the caller a new code, so links and QR
--   codes already shared stop working.
--
-- Idempotent: every statement can run again on a database that has it.

-- One place for the code format: 96 random bits as 16 base64url characters
-- (12 bytes encode to 16 characters without padding), e.g. "BH_3QjV5ihkxm2r5".
-- Guessing a code is hopeless (2^96), so the lookup needs no rate limit.
create or replace function public.generate_invite_code()
returns text
language sql
volatile
set search_path = ''
as $$
  select translate(encode(extensions.gen_random_bytes(12), 'base64'), '+/', '-_')
$$;

comment on function public.generate_invite_code() is
  'A new random invite code: 96 random bits as 16 base64url characters. Default of profiles.invite_code; used by regenerate_invite_code().';

-- Same expression as before (E04-T03), now from the shared function.
alter table public.profiles
  alter column invite_code set default public.generate_invite_code();

-- The user whose invite code `code` is, with their relation to the caller
-- (same values as search_users()); no row for an unknown, regenerated or
-- malformed code, or for a signed-out caller. The caller's own code returns
-- the caller (relation 'none'); the app shows "This is your link".
create or replace function public.find_user_by_invite_code(code text)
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
  select
    profile.id,
    profile.display_name,
    profile.avatar_url,
    case
      when connection.status = 'accepted' then 'buddy'
      when connection.status = 'pending' and connection.requester_id = (select public.uid())
        then 'pending_out'
      when connection.status = 'pending' then 'pending_in'
      else 'none'
    end::public.buddy_relation as relation
  from public.profiles as profile
  left join public.buddy_connections as connection
    on least(connection.requester_id, connection.addressee_id)
       = least(profile.id, (select public.uid()))
   and greatest(connection.requester_id, connection.addressee_id)
       = greatest(profile.id, (select public.uid()))
  where (select public.uid()) is not null
    and profile.invite_code = code
$$;

comment on function public.find_user_by_invite_code(text) is
  'Invite link lookup for the signed-in user: id, display_name, avatar_url and the relation to the caller of the user with this invite code; no row when unknown. Never returns emails.';

-- Replaces the caller's invite code with a new random one and returns it;
-- the old code finds nobody from now on. A collision with another user's
-- code (2^-96) would fail with 23505 and the user can simply try again, so
-- there is no retry loop.
--
-- Rejected (the message is a stable key):
-- * 42501 not_signed_in
-- * P0002 profile_not_found (no profile yet; the app creates it on the first
--   signed-in page, E04-T03)
create or replace function public.regenerate_invite_code()
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  caller_id constant text := public.uid();
  new_invite_code text;
begin
  if caller_id is null then
    raise exception using errcode = '42501', message = 'not_signed_in';
  end if;

  update public.profiles
     set invite_code = public.generate_invite_code()
   where id = caller_id
  returning invite_code into new_invite_code;

  if new_invite_code is null then
    raise exception using errcode = 'P0002', message = 'profile_not_found';
  end if;
  return new_invite_code;
end;
$$;

comment on function public.regenerate_invite_code() is
  'Gives the signed-in user a new random invite code (old links stop working) and returns it. Errors: not_signed_in, profile_not_found.';

-- Functions are executable by PUBLIC (and Supabase adds anon/authenticated)
-- by default. generate_invite_code() runs only as the column default (rows
-- are inserted by the service role) and inside regenerate_invite_code();
-- signed-in users call the other two as RPCs.
revoke execute on function public.generate_invite_code() from public, anon, authenticated;
revoke execute on function public.find_user_by_invite_code(text) from public, anon;
revoke execute on function public.regenerate_invite_code() from public, anon;
grant execute on function public.find_user_by_invite_code(text) to authenticated;
grant execute on function public.regenerate_invite_code() to authenticated;
