# Data Model

All tables live in the `public` schema with **RLS enabled**. User ids are Clerk ids (`text`). `uid()` is `public.uid()` (E04-T02, `20261123213000_add_uid_function.sql`): `auth.jwt()->>'sub'`, the Clerk user id of the request, `null` when signed out; `stable`, `security invoker`, empty `search_path`. Policies call it as `(select uid())` so Postgres evaluates it once per statement, e.g. `using (owner_id = (select uid()))`, and owner columns default to `uid()`. Never use Supabase's `auth.uid()` (it casts `sub` to uuid and fails on Clerk ids).

## Entity relationships

```
profiles ─┬─< buddy_connections >─┬─ profiles
          │
          ├─< gym_sessions (owner)
          │        │
          │        ├─< session_participants >── profiles
          │        │
          │        └─< session_exercises >── exercises ──> machines
          │                  │                   │
          │                  ├─< session_sets    └─< exercise_tags >── tags
          │                  └─< session_exercise_notes
          │
          └─ (created_by on exercises, machines)
```

## Tables

### `profiles`
E04-T03, `20261123213711_add_profiles.sql`. One row per Clerk user; Clerk owns the identity columns.

| Column | Type | Notes |
|---|---|---|
| id | text PK | Clerk user id (`user_…`), the JWT `sub` = `uid()` |
| display_name | text not null | from Clerk: "first last", else username, else the email's local part; trimmed, not empty |
| email | text not null unique | Clerk's primary email, stored trimmed + lowercase (check constraint); used for buddy search (exact match) |
| avatar_url | text | Clerk `image_url` when the user has a photo (`has_image`), else `null` (initials); `https://` only (check constraint) |
| locale | text not null default `'lt'` | `en` \| `lt` (check constraint = `LOCALES`) |
| theme | text not null default `'system'` | `light` \| `dark` \| `system` (check constraint = `THEME_PREFERENCES`) |
| invite_code | text not null unique | random URL-safe code for buddy invite links `/{locale}/buddies/add/{invite_code}` (E05-T05); default `generate_invite_code()` (E05-T05, same expression as E04-T03's): 96 random bits as 16 base64url characters (`pgcrypto`). Not writable by users; `regenerate_invite_code()` replaces it, so old links stop working. Strangers find a user by code only through `find_user_by_invite_code()`; the column is readable wherever the profile row is (owner, buddies, pending requests: it is meant to be shared anyway) |
| clerk_updated_at | timestamptz not null | Clerk's `updated_at` of the data last written; an older event never overwrites newer data (webhooks can arrive out of order) |
| preferences_updated_at | timestamptz | E04-T04, `20261123224500_add_profile_preferences_updated_at.sql`: when the user last saved `locale` / `theme` (also the same value again); `null` = never, the values are the defaults. Set by the `profiles_set_preferences_updated_at` trigger (`before update of locale, theme`, `set_preferences_updated_at()`); not writable by users (no column grant), never touched by the Clerk sync. After a sign-in the app applies saved preferences, or saves the device's own while this is `null` |
| created_at / updated_at | timestamptz not null default `now()` | `updated_at` is set on every update by the `profiles_set_updated_at` trigger (`set_updated_at()`, reusable) |

Writes: only the service role creates, changes the Clerk columns and deletes rows, through two functions (execute revoked from `public`, `anon`, `authenticated`):

- `sync_profile_from_clerk(incoming_id, incoming_display_name, incoming_email, incoming_clerk_updated_at, incoming_avatar_url default null) returns text` — upsert of the Clerk columns (normalizes email and name; never touches `locale`, `theme`, `invite_code`) unless the stored `clerk_updated_at` is the same or newer or the id is in `deleted_users`. Returns `synced`, `ignored_outdated` (also for a replayed event) or `ignored_deleted`. Used by the Clerk webhook and by the first-request fallback (`getCurrentProfile()`).
- `delete_profile_from_clerk(incoming_id) returns void` — records the id in `deleted_users` and deletes the profile (missing profile = no-op).
- `generate_invite_code() returns text` (E05-T05, `20261203120000_add_buddy_invite_functions.sql`) — a new random code, the column default; also used by `regenerate_invite_code()`. Not callable by `anon` / `authenticated`.

Users (`authenticated`): `select` of their own row (`id = (select uid())`) and, since E05-T01, of the profiles of their buddies and of users with a `pending` buddy request either way (not after a decline; a subquery on `buddy_connections` under the caller's own RLS) and, since E07-T01, of everyone on the participant list of a session the caller is an accepted or invited participant of (a self-join on `session_participants`; not after they decline, leave or are removed; unaffected by a buddy removal); policy "profiles: self, buddies, requests and co-participants can read" (it replaced E05-T01's "profiles: users can read own, buddy and requester profiles"); `update` of their own row, with column privileges `grant update (locale, theme)` only (any other column → `42501`); no insert / delete; `anon` has no privileges. The app writes them with the `savePreferences` Server Action (E04-T04).

### `deleted_users`
E04-T03. Ids of Clerk users whose profile was deleted (`user.deleted`), so that a `user.created` / `user.updated` retried after the deletion doesn't recreate it (Clerk never reuses ids). `id text PK`, `deleted_at timestamptz not null default now()`. No personal data besides the id. RLS on with no policies and all privileges revoked from `anon` / `authenticated`: service role only. Full GDPR deletion of related data is E10-T05.

### `buddy_connections`
E05-T01, `20261203101500_add_buddy_connections.sql`. Buddy requests and friendships, **one row per pair** of users whatever the direction. Removing a buddy or cancelling a request deletes the row.

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | `gen_random_uuid()` |
| requester_id | text not null FK → profiles, `on delete cascade` | who (last) sent the request; default `uid()` |
| addressee_id | text not null FK → profiles, `on delete cascade` | who answers it |
| status | enum `buddy_connection_status`: `pending` \| `accepted` \| `declined` | default `pending` |
| created_at | timestamptz not null default `now()` | when the request was (last) sent; reset when it is sent again after a decline |
| responded_at | timestamptz | when the addressee accepted or declined ("Buddies since" for `accepted`); `null` while `pending`. Set by the `buddy_connections_set_responded_at` trigger (`set_buddy_connection_responded_at()`): `now()` when the status changes to `accepted` / `declined`, `null` when it goes back to `pending` |

Constraints: `requester_id <> addressee_id` (`buddy_connections_not_self`, `23514`); unique index `buddy_connections_pair_key` on `(least(requester_id, addressee_id), greatest(requester_id, addressee_id))` (second request for a pair in either direction → `23505`); `(status = 'pending') = (responded_at is null)`. Indexes on `requester_id` and `addressee_id`. Deleting a profile deletes its connections. In the `supabase_realtime` publication with `replica identity full` (E05-T06: deleted rows reach the filtered listeners of both users, see [architecture.md → Realtime](architecture.md#realtime)).

RLS (`authenticated` only; `anon` has no privileges):

- **select:** requester or addressee.
- **insert:** `requester_id = (select uid())` and `status = 'pending'`; column grant `insert (requester_id, addressee_id, status)` (`created_at` / `responded_at` → `42501`). A plain insert can't replace an existing row for the pair (`23505`), so the app sends requests with `send_buddy_request()` (below).
- **update:** only `pending` rows, only to `accepted` / `declined`, only by the addressee; column grant `update (status)`. Both parties pass `using` while pending, so the requester trying to answer gets `42501` from `with check` (not a silent no-op); other users and answered rows match nothing.
- **delete:** either side (cancel a request, refuse it, remove a buddy), except a `declined` row, which only the addressee can delete (the requester could otherwise skip the decline cooldown).

**Decline cooldown:** after a decline the declined row stays; the requester can send again 30 days after `responded_at` (`send_buddy_request()` re-sends the same row: requester / addressee set to the new direction, `pending`, new `created_at`). The user who declined can send their own request at any time.

Functions (execute revoked from `public` and `anon`, granted to `authenticated`; `security definer`, empty `search_path`):

- `are_buddies(first_user_id text, second_user_id text) returns boolean` — `stable`; true when the pair has an `accepted` connection, in either direction. For RLS policies (E07: invite only buddies) and server code. A signed-in caller only gets answers about pairs they are part of (else `false`), so it can't map other users' friendships; the service role can ask about any pair.
- `search_users(query text) returns table (id, display_name, avatar_url, relation buddy_relation)` — see [Key queries / RPCs](#key-queries--rpcs).
- `send_buddy_request(target_user_id text) returns buddy_relation` — see [Key queries / RPCs](#key-queries--rpcs).

Enum `buddy_relation`: `none` \| `pending_out` (the caller sent a pending request) \| `pending_in` (they sent one to the caller) \| `buddy`. A `declined` row reads as `none` from both sides.

### `machines`
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| name | text not null | |
| name_normalized | text generated | `lower(unaccent(trim(name)))`, unique |
| created_by | text FK → profiles, nullable | null for seeded rows |
| created_at | timestamptz | |

### `exercises`
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| name | text not null | |
| name_normalized | text generated | unique together with `machine_id` (same name allowed on different machines) |
| description | text | |
| machine_id | uuid FK → machines, nullable | |
| created_by | text FK → profiles, nullable | |
| search_vector | tsvector generated | name + description, `simple` config + unaccent |
| created_at / updated_at | timestamptz | |

Indexes: `pg_trgm` GIN on `name_normalized` for fuzzy autocomplete.

### `exercise_translations` / `machine_translations`
| Column | Type | Notes |
|---|---|---|
| exercise_id / machine_id | uuid FK | PK (id, locale) |
| locale | text | `en` \| `lt` |
| name | text | trigram-indexed for search |
| description | text | exercises only |

Used for seeded content only; user-created entries keep the name they typed (E03-T05).

### `tags`
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| slug | text unique | e.g. `chest`, `legs`, `push` |
| label_en, label_lt | text | |
| category | enum `muscle_group` \| `movement` \| `equipment` \| `custom` | |

### `exercise_tags`
| exercise_id | uuid FK | |
|---|---|---|
| tag_id | uuid FK | PK (exercise_id, tag_id) |
| source | enum `auto` \| `manual` | |

### `gym_sessions`
E07-T01, `20261204090000_add_gym_sessions.sql`.

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | `gen_random_uuid()` |
| owner_id | text not null FK → profiles, `on delete cascade` | default `uid()` |
| title | text | optional; trimmed, 1–100 characters (check); the app shows a generated default ("Tuesday session") when null |
| scheduled_at | timestamptz not null | default `now()` |
| started_at | timestamptz | set by the database: `now()` on insert as `active` and on `planned → active`; kept when completed, reopened or cancelled while active; null while planned (check) |
| completed_at | timestamptz | set by the database on `active → completed`, cleared on reopen; not null exactly when `completed` (check) |
| status | enum `gym_session_status`: `planned` \| `active` \| `completed` \| `cancelled` | default `planned`; new sessions are `planned` or `active` only |
| location | text | optional; trimmed, 1–100 characters (check) |
| created_at / updated_at | timestamptz not null default `now()` | `updated_at` by `gym_sessions_set_updated_at` (`set_updated_at()`) |

**Lifecycle** (trigger `gym_sessions_enforce_update`, `enforce_gym_session_update()`): `planned → active | cancelled`, `active → completed | cancelled`, `completed → active` (reopen) only while `is_within_session_edit_window(completed_at)` (7 days, D7). Errors (`message` is a stable key): `23514 session_status_transition_invalid` (`details` "A session can't go from completed to planned.", `hint` lists the allowed moves), `P0001 session_locked` (reopen too late; `details` = ISO time the window closed), `42501 session_details_owner_only` (a member changing title / time / location), `42501 session_cancel_owner_only`; on insert `23514 session_initial_status_invalid`. Since E07-T05 (`20261204130000_add_session_management.sql`) a **cancelled session is read-only**: changing its title, time or location → `23514 session_cancelled_read_only` (also for the service role). Since E07-T06 (`20261204140000_add_session_edit_lock.sql`) a completed session is **locked** once `is_session_editable(old)` is false (7 days after `completed_at`, D7): changing its title, time or location, or reopening it → `P0001 session_locked` (`details` = when the window closed; also for the service role). Reopening clears `completed_at` and completing again starts a new window — only possible while the session is still editable, so a closed window stays closed. The service role skips the owner checks, never the transitions. Inserting a session adds the owner to `session_participants` (`gym_sessions_add_owner_participant`, `security definer`). Index on `owner_id`. In the `supabase_realtime` publication (default replica identity: users never delete rows).

RLS (`authenticated` only; `anon` has no privileges): **select** by the owner or `can_view_session(id)` (accepted or invited participant); **insert** with `owner_id = (select uid())`, column grant `insert (owner_id, title, scheduled_at, status, location)`; **update** by members (`is_session_member(id, uid())`), column grant `update (title, scheduled_at, status, location)` — the trigger limits details and cancelling to the owner; **no delete** (cancel instead).

### `session_participants`
E07-T01. One row per user and session; rows are never deleted by users, so a participant's history (Q4) keeps its link.

| Column | Type | Notes |
|---|---|---|
| session_id | uuid FK → gym_sessions, `on delete cascade` | PK (session_id, user_id) |
| user_id | text FK → profiles, `on delete cascade` | indexed |
| role | enum `session_participant_role`: `owner` \| `participant` | default `participant`; one `owner` per session (partial unique index), always `accepted` (check) |
| invite_status | enum `session_invite_status`: `invited` \| `accepted` \| `declined` \| `left` \| `removed` | default `invited`; owner inserted as `accepted` |
| invited_by | text FK → profiles, `on delete set null` | default `uid()`; null on the owner's row |
| created_at | timestamptz not null default `now()` | when invited (the owner: when the session was created) |
| responded_at | timestamptz | when `invite_status` last changed (accepted, declined, left, removed); null exactly while `invited` (check) |

**Transitions** (trigger `session_participants_enforce_invite_status`): `invited → accepted | declined` and `accepted → left` by the participant themselves (else `42501 session_invitation_response_invitee_only`); `invited | accepted → removed` by the session owner (else `42501 session_participant_removal_owner_only`); since E07-T05 `declined | left | removed → invited` by the session owner (a **re-invitation**: the trigger sets `invited_by` = the owner, `created_at` = now, `responded_at` = null; anyone else `42501 session_reinvite_owner_only`); anything else `23514 session_invite_status_transition_invalid`; the owner's row never changes (`23514 session_owner_cannot_leave`). Since E07-T04 (`20261204120000_block_joining_finished_sessions.sql`, trigger `session_participants_enforce_open_session_on_accept`, after the one above) an invitation to a `completed` or `cancelled` session can't be accepted (`23514 session_invitation_closed`; declining still works). Since E07-T06 (trigger `session_participants_enforce_session_editable`, `enforce_session_editable_on_leave_or_remove()`, after both) nobody **leaves or is removed** from a session that can't be edited: cancelled → `23514 session_cancelled_read_only`, locked → `P0001 session_locked` (also for the service role); declining stays possible. Only `invited` and `accepted` users see the session; `declined`, `left`, `removed` keep only their own row. In the `supabase_realtime` publication.

RLS: **select** own rows or `can_view_session(session_id)`; **insert** (invite) only by the session's owner, as `participant` / `invited` / `invited_by = uid()`, only to `planned` / `active` sessions, only when `are_buddies(uid(), user_id)` (checked here only: removing a buddy later never changes a session, E05-T04), column grant `insert (session_id, user_id)`; **update** own row (invitee) or, for the owner, any row of their session to `removed`, or back to `invited` only while the session is `planned` / `active` and only for a buddy (`are_buddies`, like a new invitation; policy "session_participants: owner can remove or re-invite", E07-T05, which replaced "…owner can remove"), column grant `update (invite_status)`; **no delete**.

Helpers (`security definer`, `stable`, empty `search_path`; execute revoked from `public` / `anon`, granted to `authenticated`):

- `is_session_member(target_session_id uuid, target_user_id text) returns boolean` — accepted participant (owner included): may change the status and log (E08). A signed-in caller gets `false` for sessions they can't see; the service role may ask about any.
- `can_view_session(target_session_id uuid) returns boolean` — the caller is an accepted or invited participant: may read the session and its participants.
- `is_within_session_edit_window(session_completed_at timestamptz) returns boolean` (`stable`, not `security definer`) — `now() < session_edit_window_closes_at(session_completed_at)` (D7; E07-T06 redefined it on the function below).
- `session_edit_window_closes_at(session_completed_at timestamptz) returns timestamptz` (E07-T06, `immutable`) — `session_completed_at + interval '7 days'`: the **only** place the window length is written (also the `session_locked` DETAIL).
- `is_session_editable(target_session gym_sessions) returns boolean` (E07-T06, `stable`, not `security definer`) — `status <> 'cancelled' and (status <> 'completed' or is_within_session_edit_window(completed_at))`. Takes the row: PostgREST serves it as a computed field (`select("…, is_session_editable")`, the session page's `isEditable`), the triggers pass `old`, and **E08's write policies** on `session_exercises`, `session_sets` and `session_exercise_notes` use it as `exists (select 1 from public.gym_sessions as gym_session where gym_session.id = session_id and public.is_session_editable(gym_session))`.

### `session_exercises`
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| session_id | uuid FK | |
| exercise_id | uuid FK | |
| position | int | order within session |
| added_by | text FK | |
| created_at | timestamptz | |

### `session_sets`
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| session_exercise_id | uuid FK | |
| session_id | uuid FK | denormalized for RLS + realtime filter |
| user_id | text FK | whose set it is |
| set_number | int | 1..n per (session_exercise, user) |
| weight_kg | numeric(6,2) check ≥ 0 | |
| reps | int check 1..999 | |
| recorded_by | text FK | who typed it |
| created_at / updated_at | timestamptz | |

### `session_exercise_notes`
| Column | Type | Notes |
|---|---|---|
| session_exercise_id | uuid FK | PK (session_exercise_id, user_id) |
| session_id | uuid FK | denormalized |
| user_id | text FK | |
| note | text (≤ 1000 chars) | |
| updated_by | text FK | |
| updated_at | timestamptz | |

## RLS summary

| Table | SELECT | INSERT / UPDATE / DELETE |
|---|---|---|
| profiles | self (E04-T03); buddies and users with a pending request to/from self (E05-T01, not after a decline); since E07-T01 everyone on the participant list of a session the caller is accepted in or invited to; search via `search_users()` only | self: update of `locale`, `theme` only (column grant); insert / Clerk columns / delete via `sync_profile_from_clerk()` / `delete_profile_from_clerk()` (service role: webhook, first-request fallback) |
| buddy_connections | where self is requester or addressee | insert as requester (`pending`); update status only as addressee (`pending` → `accepted` \| `declined`); delete by either (a `declined` row by the addressee only) |
| machines, exercises, tags, exercise_tags | any authenticated user | insert by any authenticated user; update/delete own entries only (tags: seed only) |
| gym_sessions | owner, members + invited users (E07-T01) | insert as owner (`planned` / `active`); details and cancel by owner; start / complete / reopen by any member; cancelled sessions read-only (E07-T05); completed sessions locked after 7 days: no detail edits, no reopen (E07-T06, `is_session_editable`); no delete |
| session_participants | members + invited users; own rows always (E07-T01) | owner invites (only buddies, planned / active sessions) and re-invites (E07-T05, same conditions); invitee accepts / declines, participant leaves; owner removes; leave / remove only while the session is editable (E07-T06); no delete |
| session_exercises, session_sets, session_exercise_notes | session members | session members, while `is_session_editable(session)` (not `cancelled`, not locked; D7, E07-T06) |

RLS is covered by SQL tests (pgTAP or Vitest against local Supabase) in CI.

## Key queries / RPCs

| RPC | Purpose |
|---|---|
| `sync_profile_from_clerk(…)`, `delete_profile_from_clerk(id)` | Service role only (E04-T03): Clerk → `profiles` sync, see [`profiles`](#profiles) |
| `search_users(query text)` | E05-T01. Buddy search for the signed-in user: exact email (trimmed, case-insensitive) **or** a display-name prefix of at least 3 characters — of the name or of any word in it, ignoring case and accents (`f_unaccent`; LIKE wildcards in the query are escaped; GIN trigram index `profiles_display_name_search_idx`). Excludes the caller, never returns emails, at most 20 rows (email match first, then by name). Returns `id, display_name, avatar_url, relation` (`buddy_relation`). Signed-out → `42501`; empty query → no rows |
| `send_buddy_request(target_user_id text)` | E05-T01. Sends a request from the caller in one transaction (the pair is locked with `pg_advisory_xact_lock`). Returns `pending_out` (new request; re-sent after the cooldown; or the caller had declined the target and now asks themselves) or `buddy` (the target had already requested the caller → accepted). Errors (`message` is a stable key to translate): `42501 not_signed_in`, `23514 buddy_request_to_self`, `P0002 buddy_request_target_not_found`, `23505 buddy_request_already_sent`, `23505 buddy_request_already_buddies`, `P0001 buddy_request_cooldown` (`details` = ISO time from which it can be sent again) |
| `are_buddies(first_user_id text, second_user_id text)` | E05-T01. True for an `accepted` connection in either direction; see [`buddy_connections`](#buddy_connections) |
| `find_user_by_invite_code(code text)` | E05-T05. Invite link lookup for the signed-in user (`security definer`, `stable`): `id, display_name, avatar_url, relation` (`buddy_relation`, as `search_users`) of the user with this `invite_code`; no row for an unknown or regenerated code; the caller's own code returns the caller (`relation` `none`; the app shows "This is your link"). Never returns emails. Signed out → `42501` (execute revoked from `anon`) |
| `regenerate_invite_code()` | E05-T05. Replaces the caller's `invite_code` with `generate_invite_code()` and returns it (`security definer`); the old code finds nobody from then on. Errors: `42501 not_signed_in`, `P0002 profile_not_found`; a collision with another user's code (2^-96) would be `23505`, the user can retry |
| `is_session_member(target_session_id uuid, target_user_id text)`, `can_view_session(target_session_id uuid)`, `is_within_session_edit_window(session_completed_at timestamptz)` | E07-T01. Session RLS helpers, see [`session_participants`](#session_participants) |
| `is_session_editable(target_session gym_sessions)`, `session_edit_window_closes_at(session_completed_at timestamptz)` | E07-T06. The edit lock (D7), see [`session_participants`](#session_participants); `is_session_editable` is also a computed field of `gym_sessions` |
| `create_gym_session(session_status, invitee_ids text[] default '{}', session_title text default null, session_scheduled_at timestamptz default null, session_location text default null)` | E07-T02, `20261204100000_add_create_gym_session_functions.sql`. The New session form's insert: the session (owner = caller, `scheduled_at` default now) and one `invited` row per invitee (duplicates ignored) in one transaction; returns the id. `security invoker`: the `gym_sessions` / `session_participants` policies, triggers and column grants apply, so a non-buddy invitee (or the caller) fails the whole call with `42501` and nothing is created; `23514 session_initial_status_invalid` for other statuses. Execute: `authenticated` only |
| `invite_to_gym_session(target_session_id uuid, invitee_ids text[])` | E07-T05, `20261204130000_add_session_management.sql`. The session page's **Invite buddies**: re-invites those of `invitee_ids` who declined, left or were removed, inserts `invited` rows for the others, leaves people already going or invited as they are (duplicates ignored), in one transaction; returns nothing. `security invoker`: a non-owner, a session that isn't planned / active, or a non-buddy fails the whole call with `42501`. Execute: `authenticated` only |
| `list_last_trained_together()` | E07-T02. `user_id, last_trained_together_at` for every user the caller shared a `completed` session with, both `accepted` participants (left / removed / invited don't count): the latest `started_at`. `security invoker`, `stable`; starts from the caller's own participant rows (`user_id` index). Fills `Buddy.lastTrainedTogetherAt` for all buddies in one call |
| `list_session_history(before_happened_at timestamptz default null, before_session_id uuid default null, page_size integer default 20)` | E07-T03, `20261204110000_add_list_session_history_function.sql`. The Sessions page's History tab: the caller's `completed` and `cancelled` sessions they were an `accepted` participant in (`id, title, status, scheduled_at, started_at, happened_at`), newest first by `happened_at = coalesce(started_at, scheduled_at)` then `id` (a total order), only rows before the `(before_happened_at, before_session_id)` cursor (keyset pagination: no repeats or gaps when sessions finish between pages); at most 100 rows. `security invoker`, `stable`; starts from the caller's own participant rows (`user_id` index). PostgREST can't order an embedded resource by that expression, hence the function. Execute: `authenticated` only. Upcoming and Invitations are plain `session_participants` reads joined to `gym_sessions` (`src/features/sessions/queries.ts`) |
| `search_exercises(query text, limit int)` | Trigram + prefix ranking on name, includes machine name and tags |
| `last_attempt(exercise uuid, user text, exclude_session uuid)` | Sets of the user's most recent other session for that exercise (D6) |
| `exercise_progress(exercise uuid, user text, from, to)` | Per session: max weight, best est. 1RM, total volume, total reps |
| `session_summary(session uuid, user text)` | Per exercise: sets, volume, comparison to last attempt, PR flags |

## Seed data

- ~40 tags (muscle groups, movement patterns, equipment) with EN + LT labels
- ~30 common machines/equipment (Barbell, Dumbbells, Cable, Smith machine, Leg press, …)
- ~60 common exercises linked to machines and tags

## Dev/test fixtures (temporary)

Tables that exist only for foundation tooling. They are **not** part of the product schema and must be dropped (in a new migration) once real tables cover their purpose.

None right now. `sample_notes` (E01-T03, `20261117215612_add_sample_notes_fixture.sql`) was dropped by `20261123213711_add_profiles.sql` (E04-T03) together with its RLS test; the typed-query check (`src/lib/supabase/__typetests__/server-client.typetest.tsx`) and the RLS example (`tests/db/rls/profiles.test.ts`) now use `profiles`.

`uid_fixture_notes` (E04-T02) is not a migration: `tests/db/rls/third-party-auth.test.ts` creates it on the local stack while it runs (owner-only `select` / `insert` with `owner_id = (select uid())`) and drops it afterwards.
