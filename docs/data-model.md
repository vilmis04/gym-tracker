# Data Model

PostgreSQL. The schema is defined by Go migrations in [`database/migrations`](../database/migrations), which run when the app starts. Access rules are enforced by the app (Go `actions/` and handlers), not by row-level security: every query is scoped to the signed-in user. User ids are `bigint`. Tables marked *planned* don't exist yet.

## Entity relationships

```
users ─┬─< buddy_connections >─┬─ users
       │
       ├─< gym_sessions (owner)
       │        │
       │        ├─< session_participants >── users
       │        │
       │        └─< session_exercises >── exercises ──> machines
       │                  │                   │
       │                  ├─< session_sets    └─< exercise_tags >── tags
       │                  └─< session_exercise_notes
       │
       └─ (created_by on exercises, machines)

exercises ─< exercise_translations        machines ─< machine_translations
```

## Tables

### `users`

One row per person, created at their first Google sign-in (`handlers/sociallogin`).

| Column | Type | Notes |
|---|---|---|
| id | bigint PK | |
| name | varchar not null | Google display name; not blank (check) |
| email | varchar not null unique | lowercase, trimmed (check); exact-match buddy search; an existing user with the same **verified** email and no Google id is linked at sign-in |
| email_verified_at | timestamp | |
| password | varchar | unused (Google only); `null` |
| remember_token | varchar | rotated on sign-out |
| provider, provider_id | varchar | `google` and the Google account id; unique together |
| avatar_url | text | Google photo, `https://` only (check); `null` = initials |
| locale | varchar(2) not null default `lt` | `lt` \| `en` (check) |
| theme | varchar(6) not null default `system` | `light` \| `dark` \| `system` (check) |
| invite_code | varchar(16) not null unique | the buddy invite link's code; regenerated on request, the old code then finds nobody |
| preferences_updated_at | timestamp | when the user last saved `locale` / `theme`; `null` = never (then the device's choice is saved after sign-in) |
| created_at, updated_at | timestamp | |
| install_hint_shown_at | timestamp, nullable | when the hint to add the app to the home screen was shown (E10-T06, migration `2026_12_18_000006_add_install_hint_shown_at`); `null` = not yet. Set once, by `ClaimInstallHint` |

Search: GIN trigram index `users_name_search_index` on `lower(f_unaccent(name))` (extensions `pg_trgm`, `unaccent`; `f_unaccent()` pins the dictionary so it can be indexed).

Deleting an account (E10-T05, `actions/account_deletion.go`): what goes and what stays is in [privacy.md](privacy.md#deleting-an-account). A new column that references users must be covered in `TestNoRowMentionsADeletedUser`.

Framework tables: `sessions`, `cache`, `cache_locks`, `jobs`, `failed_jobs` (database drivers for sessions, cache and the queue).

### `buddy_connections`

Buddy requests and friendships, **one row per pair** of users whatever the direction. Removing a buddy or cancelling a request deletes the row.

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| requester_id | bigint not null FK → users, `on delete cascade` | who (last) sent the request |
| addressee_id | bigint not null FK → users, `on delete cascade` | who answers it |
| status | enum `pending` \| `accepted` \| `declined` | default `pending` |
| responded_at | timestamp | when the addressee accepted or declined ("Buddies since"); `null` while `pending` (check) |
| created_at, updated_at | timestamp | `created_at` is reset when a request is sent again after a decline |

Constraints: `requester_id <> addressee_id`; unique index `buddy_connections_pair_unique` on `(least(requester_id, addressee_id), greatest(requester_id, addressee_id))`. Indexes on `requester_id` and `addressee_id`.

Rules (`actions/buddies.go`, covered by `tests/feature/buddies_test.go`):

- **Send** (`SendBuddyRequest`, atomic per pair): a new request; if the target had already asked, theirs is accepted and both become buddies. Sending again or to a buddy reports the current state.
- **Answer** (`AnswerBuddyRequest`): only the addressee accepts or declines a pending request.
- **Decline cooldown:** the declined row stays; the requester can send again 30 days after `responded_at` (the same row is re-sent). The user who declined can send their own request at any time.
- **Cancel / remove:** the requester cancels a pending request; either buddy removes an accepted connection (idempotent).
- **Search** (`SearchUsers`): exact email (case-insensitive) or a prefix of at least 3 characters of the name or any word in it, ignoring case and accents. Never the caller, never emails, at most 20 rows, email match first.
- **Invite links:** `/{locale}/buddies/add/{invite_code}` shows the code's owner (the caller's own code shows "This is your link").

Every change is broadcast to both users' private channels (see [architecture.md → Realtime](architecture.md#realtime)).

### Exercise catalog

Machines, exercises and tags, shared by every user (migration `2026_12_16_000000_create_catalog_tables`, models `Machine`, `Exercise`, `Tag` in `models/`). Seeded rows have `created_by = null` ("Gym Tracker") and come from [`database/seeders/catalog.json`](../database/seeders/catalog.json) (see [Seed data](#seed-data)).

`name_normalized` columns are generated: `lower(f_unaccent(btrim(name)))` (stored), so names compare ignoring case, accents and surrounding spaces; every name is stored trimmed with single spaces (`actions.canonicalName`; check `name <> '' and name = btrim(name)`). Each `name_normalized` has a GIN trigram index (`*_name_search_index`) for search (E06-T02, E06-T06).

#### `machines`
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | v7 for user rows; fixed (v5 from the seed key) for seeded rows |
| name | text not null | canonical: trimmed, single spaces |
| name_normalized | text generated | **unique** (`machines_name_normalized_unique`) |
| created_by | bigint FK → users, nullable, `on delete set null` | `null` = seeded, or the creator deleted their account; indexed |
| created_at, updated_at | timestamp | |

#### `machine_translations`
| Column | Type | Notes |
|---|---|---|
| machine_id | uuid FK → machines, `on delete cascade` | PK (machine_id, locale) |
| locale | varchar(2) | `lt` \| `en` (check) |
| name | text not null | canonical |
| name_normalized | text generated | trigram-indexed |

#### `exercises`
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | as machines |
| name | text not null | canonical |
| name_normalized | text generated | unique together with the machine: unique index `exercises_name_machine_unique` on `(name_normalized, coalesce(machine_id, '00000000-0000-0000-0000-000000000000'))`, so the same name is allowed on different machines ("Seated row" on the cable machine and the row machine) and once without a machine |
| description | text | `null` or not blank (check) |
| description_normalized | text generated | `lower(f_unaccent(btrim(description)))`, stored, trigram-indexed (`exercises_description_search_index`) for search's description match (E06-T02) |
| machine_id | uuid FK → machines, nullable, `on delete restrict` | a machine that exercises use can't be deleted; indexed |
| popular_rank | smallint, nullable | 1, 2, … for the seeded exercises suggested to users who logged none yet (catalog.json `popular`, written by the catalog seeder); `null` for every other row, users' included. Partial index `exercises_popular_rank_index` (E06-T03, migration `2026_12_16_000002_add_exercise_popular_rank`) |
| created_by | bigint FK → users, nullable, `on delete set null` | `null` = seeded, or the creator deleted their account; indexed |
| created_at, updated_at | timestamp | |

#### `exercise_translations`
| Column | Type | Notes |
|---|---|---|
| exercise_id | uuid FK → exercises, `on delete cascade` | PK (exercise_id, locale) |
| locale | varchar(2) | `lt` \| `en` (check) |
| name | text not null | canonical |
| name_normalized | text generated | trigram-indexed |
| description | text | |
| description_normalized | text generated | as on `exercises`, trigram-indexed |

Translations exist for seeded content only (decision Q2); user-created entries keep the name they typed (E03-T05). Display rule: the translation for the active locale, else `name`.

#### `tags`
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | fixed (v5 from the slug) |
| slug | varchar(40) unique | snake_case (check `^[a-z][a-z0-9_]*$`), e.g. `chest`, `lower_back`, `push` |
| label_en, label_lt | text not null | |
| category | enum `muscle_group` \| `movement` \| `equipment` | varchar + check, like every enum here |

Tags are seed-only: users attach existing tags but can't create new ones (MVP).

#### `exercise_tags`
| Column | Type | Notes |
|---|---|---|
| exercise_id | uuid FK → exercises, `on delete cascade` | PK (exercise_id, tag_id) |
| tag_id | uuid FK → tags, `on delete cascade` | indexed (filter by tag) |
| source | enum `auto` \| `manual` default `manual` | `auto` = suggested by auto-tagging (E06-T05: `autoTag()` in the browser, `resources/js/lib/tags`); `manual` = chosen by the user; seeded tags are `manual` (chosen by hand). Written by `CreateExercise` / `UpdateExercise` (`ExerciseFields.Tags`, the complete set; slugs must be seeded) |

Rules (`actions/catalog.go`, `actions/exercise_search.go`, `actions/exercise_library.go` and `actions/machine_search.go`, covered by `tests/feature/catalog_test.go`, `exercise_search_test.go`, `exercise_library_test.go` and `machines_test.go`):

- **Read:** the whole catalog, by any signed-in user (`FindExercise`: an exercise with its machine, tags and translations).
- **Create** (`CreateMachine`, `CreateExercise`): `created_by` is the signed-in user; a duplicate name returns `ErrDuplicateMachine` / `ErrDuplicateExercise`, an unknown machine `ErrMachineNotFound`.
- **Machine names in every language** (E06-T06): a machine's translations count as its name, so creating or renaming a machine to another machine's name in any language ("Hanteliai" for Dumbbells) is `ErrDuplicateMachine` too (own names by the unique index, translations by a check in the action: they are seed-only). `FindOrCreateMachine` (`POST /actions/machines`) returns the existing machine instead (`isCreated: false`). Names are 2–60 characters, stored trimmed with single spaces.
- **Exercise names in every language** (E06-T04): like machines, a seeded exercise's translation counts as its name on its machine, so "Spaudimas gulint" on the barbell is `ErrDuplicateExercise` (the seeded "Bench press"); own names by the unique index, translations by a check in `CreateExercise` / `UpdateExercise`. Names are 2–80 characters and descriptions at most 500 (the form's endpoints), stored trimmed (names with single spaces; a blank description is `null`).
- **Exercise form** (E06-T04): `POST /actions/exercises` and `PATCH /actions/exercises/{id}` take the whole exercise `{name, description, machineId, tags: [{slug, source}]}` (at most 12 tags; an edit replaces the tags) and answer the exercise as lists show it (`ExerciseSummary`); `GET /actions/exercises/{id}` reads one for its details or the edit form (`ExerciseView`: saved and translated name and description, tags with label and source, `isOwn`, `creatorName`); `GET /actions/tags` lists every tag labeled in the locale. A duplicate name is `CONFLICT`, someone else's or a seeded exercise `FORBIDDEN`, an unknown machine or tag `VALIDATION`.
- **Change / delete** (`RenameMachine`, `DeleteMachine`, `UpdateExercise`, `DeleteExercise`): only the creator (`Machine.IsOwnedBy`, `Exercise.IsOwnedBy`); anyone else, and everyone for seeded rows, gets `ErrNotCatalogOwner`.
- **Search** (`SearchExercises`, `GET /actions/exercises/search`): every name of an exercise (its own and the EN and LT translations) ignoring case and accents, ranked exact name (4) → name prefix (3.5) → word prefix (3) → trigram, `word_similarity ≥ 0.3` (2 + similarity) → description contains the query (1); ties: the caller's most recent use, then display name. Queries under 2 characters find nothing; trigram and description matching need 3. Each result carries the display name and machine name for the requested locale and the tags, at most 50 rows (default 20).
- **Machine search** (`SearchMachines`, `GET /actions/machines/search`, E06-T06): every name of a machine (its own and the EN and LT translations), the same name tiers as exercises without descriptions (shared in `actions/name_search.go`); ties: display name. **Suggestions** (`SuggestMachines`, `GET /actions/machines/suggestions`): the machines most exercises use, then alphabetically (default 8). **Rename** (`PATCH /actions/machines/{id}`): the creator only.
- **Recent** (`RecentExercises`, `GET /actions/exercises/recent`): the exercises the caller used, newest first, each once (default 8), from `exercise_usage`.
- **Suggestions** (`SuggestExercises`, `GET /actions/exercises/suggestions`, E06-T03): what the exercise picker shows before typing, `{source, exercises}`: the caller's recent exercises (`source: "recent"`), or, while they have none, the seeded exercises with a `popular_rank` in that order (`source: "popular"`); default 8.
- **Library** (`ListLibraryExercises`, page `GET /{locale}/exercises`, E06-T07): pages of 30 (offset; one extra row says whether more follow) of every exercise, filtered by `?q=` (ranked like the search, ties by display name; shorter than 2 characters ignored), `?tags=a,b` (an exercise has **every** tag, any `source`; unknown slugs are dropped), `?machine=<id>` and `?done=1` (rows in `exercise_usage` for the caller); without `q` alphabetically by display name in the locale, then machine. `ListLibraryMachines`: the machines exercises use, for the machine filter. **Exercise page** (`ViewLibraryExercise`, `GET /{locale}/exercises/{id}`): `ExerciseView` plus `ownMachine` (the machine when the caller created it, for Rename), `isUsed` (any user's row in `exercise_usage`) and `lastAttempt` (`{usedAt}`, the caller's latest `used_at`, or `null`). **Delete** (`DELETE /actions/exercises/{id}`): the creator only (`FORBIDDEN`), `CONFLICT` when `ErrExerciseInUse`.
- **In use:** a machine that exercises use can't be deleted (`ErrMachineInUse`, FK `restrict`); an exercise in a session can only be edited (`ErrExerciseInUse`): `session_exercises.exercise_id` references `exercises` with `on delete restrict`.

#### `exercise_usage` (view)

When a user used an exercise: `user_id bigint`, `exercise_id uuid`, `used_at timestamp`, one row per logged set (readers take `max(used_at)`). Since E08-T01 (migration `2026_12_18_000002_create_session_logging_tables`) a view over `session_sets` ⋈ `session_exercises` (`used_at` = the set's `created_at`): "used" means the user has a logged set of it (by whoever typed it, in any session, cancelled ones too); an exercise in a session without sets isn't used. Feeds "Recently used" (the picker's suggestions), the search tie-break and the library's "Only exercises I've done". The library's "My last attempt" is the last attempt query below since E08-T03 (cancelled sessions don't count there). The library's up-front "Can't delete: used in sessions" (`isUsed`) reads `session_exercises` instead, as the restrict reference does.

### `gym_sessions`
Built in E07-T01 (migration `2026_12_18_000000_create_gym_sessions_tables`). Timestamps are UTC `timestamp`, like the other tables.

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| owner_id | bigint FK → users, nullable, `on delete restrict` | can't change (trigger), but when the owner deletes their account (migration `2026_12_18_000005_allow_account_deletion`): `app.deleting_user_id` names them in that transaction; `null` = nobody's, kept for the history of someone who left it |
| title | text, nullable | trimmed, never blank; `null` = the UI shows the generated default ("Tuesday session") |
| scheduled_at | timestamp not null | |
| started_at, completed_at | timestamp, nullable | set by the status trigger, never by the app |
| status | `planned` \| `active` \| `completed` \| `cancelled`, default `planned` | a new session is `planned` or `active` |
| location | text, nullable | trimmed, never blank |
| deleted_participant_count | int not null default 0 | participants who deleted their account after it started, shown as "Deleted user" |
| created_at / updated_at | timestamp | |

- Check `gym_sessions_timestamps_match_status`: planned → no `started_at` / `completed_at`; active → `started_at` only; completed → both; cancelled → no `completed_at`.
- Trigger `gym_sessions_check_new` (before insert): status `planned` or `active`, `started_at = utc_now()` when active.
- Trigger `gym_sessions_check_change` (before update): `planned → active | cancelled`, `active → completed | cancelled`, `completed → active` (reopen, only while `is_within_session_edit_window(completed_at)`); keeping the status is always allowed. Sets `started_at` on the first start, `completed_at` on completion, clears `completed_at` on reopen / cancel. Errors: SQLSTATE `GS001` "invalid session status transition: completed → planned", `GS002` reopen after the edit window.
- Trigger `gym_sessions_add_owner` (after insert): adds the owner to `session_participants` as `owner` / `accepted`.

### `session_participants`
| Column | Type | Notes |
|---|---|---|
| session_id | uuid FK → gym_sessions, `on delete cascade` | PK (session_id, user_id) |
| user_id | bigint FK → users, `on delete cascade` | index (user_id, invite_status) |
| role | `owner` \| `participant` | one owner per session (partial unique index) |
| invite_status | `invited` \| `accepted` \| `declined` \| `left` \| `removed` | owner inserted as `accepted` (Q4: `left` / `removed`) |
| invited_by | bigint FK → users, nullable, `on delete set null` | `null` on the owner's row |
| responded_at | timestamp, nullable | `null` exactly while `invited`; set by the trigger on every other status |
| created_at / updated_at | timestamp | |

- Trigger `session_participants_check_new`: only the session's owner has the `owner` role; everyone else starts `invited`.
- Trigger `session_participants_check_change`: `invited → accepted | declined | removed`, `accepted → left | removed`, `declined | left | removed → invited` (invite again); session, user and role never change (the role does when the owner deletes their account); the owner's row stays `accepted`. Errors: SQLSTATE `GS003`.
- Lists (E07-T03, `actions/session_lists.go`) start from the reader's rows by `(user_id, invite_status)`: Upcoming and History read `accepted` rows, Invitations and its count `invited` rows of `planned` / `active` sessions (`pendingInvitationSQL`, shared by the list and the count). History pages by keyset on `(coalesce(started_at, scheduled_at), id)` descending; its query (`actions.SessionHistorySQL`) picks the page first, then counts the reader's exercises and records in those sessions (E09-T02), reading only the history of the exercises on the page. `ListTrainingSessions` (E09-T05) is the same page of the sessions that count as training. Home's agenda (`ListAgenda`) reads `accepted` and `invited` rows of `planned` sessions in a time window.
- Nothing references `buddy_connections`: being buddies is checked only when inviting (`actions.InviteToSession`), so removing a buddy leaves shared sessions alone.

Helpers (SQL, `stable`): `is_session_member(target_session_id uuid, target_user_id bigint)` → accepted participant; `is_within_session_edit_window(completed_at timestamp)` → `completed_at > utc_now() - 7 days` (D7); `is_session_editable(target_session_id uuid)` (E07-T06) → not `cancelled` and, if `completed`, inside that window (`false` for an unknown session); `utc_now()` → `now()` as UTC `timestamp`.

Edit lock (D7, E07-T06): a completed session is **locked** once `is_session_editable` is false. Every write to a session's details, participants (remove, leave) and, from E08, its exercises, sets and notes goes through `actions.ensureSessionEditable` after locking the session row: a cancelled session → `ErrSessionClosed` (`CONFLICT`), a locked one → `ErrSessionLocked` (`LOCKED`). Reopening checks the same window in the status trigger (`GS002`). Declining an invitation and inviting (only planned / active sessions) aren't affected.

### Logged data (E08-T01)

Migration `2026_12_18_000002_create_session_logging_tables`. Written only through `actions/session_logging.go`, which runs each write as the **acting user** (`set_config('app.acting_user_id', id, true)` in its transaction, read by `acting_user_id()`; `GS006` without one). Triggers check every direct insert, update and delete with `ensure_can_log(session, user)`: the session `is_session_editable` (`GS004`), the acting user and the row's user (sets, notes) `is_session_member` (`GS005`); columns that identify a row never change (`GS007`). Writes made by a cascade or another trigger (`pg_trigger_depth() > 1`) skip the checks. Timestamps are UTC `timestamp`, set by the triggers.

Realtime (E08-T07): no table of its own. Each write action dispatches `events.SessionChanged` inside its transaction (sent after the commit) to the presence channel `presence-sessions.{id}`, which only `is_session_member` users may join; the payload carries ids only (session, change kind, actor, session exercise, set ids, participant), never set values or note text.

#### `session_exercises`
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| session_id | uuid FK → gym_sessions, `on delete cascade` | |
| exercise_id | uuid FK → exercises, `on delete restrict` | an exercise in a session can't be deleted (E06-T01); unique `(session_id, exercise_id)`; index `(exercise_id, session_id)` |
| position | int ≥ 1 | order within the session; a new one is appended by the trigger; unique `(session_id, position)` **deferrable** (reorders swap in one statement). May have gaps after a removal; `MoveSessionExercise` (E08-T02) renumbers the session's exercises 1..n in one `update … from (values …)` |
| added_by | bigint FK → users, nullable, `on delete set null` | the acting user (trigger) |
| created_at / updated_at | timestamp | |

#### `session_sets`
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | may be chosen by the client (E08-T04, `LogSetWithID`): logging the same id again answers the saved set instead of a second one (Retry), and realtime echoes match by it |
| session_exercise_id | uuid FK → session_exercises, `on delete cascade` | |
| session_id | uuid FK → gym_sessions, `on delete cascade` | from the session exercise (trigger), for access checks, the session's log and broadcasts; index |
| exercise_id | uuid, not null | the session exercise's exercise (trigger fills it on insert, can't change: `GS007`), denormalized for the last attempt (E08-T03, migration `2026_12_18_000003_add_session_sets_exercise_id`); no foreign key (the session exercise's restrict reference keeps the exercise) |
| user_id | bigint FK → users, `on delete cascade` | whose set it is; an accepted participant at every write; indexes `(user_id, created_at)`, `(user_id, session_exercise_id)`, `(user_id, exercise_id, session_id)` (last attempt) |
| set_number | int ≥ 1 | 1..n per (session_exercise, user): the next on insert, numbered again after a delete (`renumber_session_sets`, per statement); unique, deferrable |
| weight_kg | numeric(6,2) check ≥ 0 | 0 = bodyweight |
| reps | int check 1..999 | |
| recorded_by | bigint FK → users, nullable, `on delete set null` | who typed the current values: the acting user on insert and update (trigger) |
| created_at / updated_at | timestamp | |

#### `session_exercise_notes`
| Column | Type | Notes |
|---|---|---|
| session_exercise_id | uuid FK → session_exercises, `on delete cascade` | PK (session_exercise_id, user_id) |
| session_id | uuid FK → gym_sessions, `on delete cascade` | from the session exercise (trigger); index |
| user_id | bigint FK → users, `on delete cascade` | whose note it is; an accepted participant |
| note | text, 1..1000 characters | trimmed; a blank note is deleted instead |
| updated_by | bigint FK → users, nullable, `on delete set null` | the acting user (trigger) |
| created_at / updated_at | timestamp | |

- **Former participants (Q4):** sets and notes of someone who left or was removed stay (their history reads them by `user_id`), but nobody writes them, the session's log (`ListSessionLog`) leaves them out, and an exercise holding them can't be removed (`ErrFormerParticipantSets`).

## Access summary

Each table and operation with the tests that prove it: [security-review.md](security-review.md#who-may-do-what).

| Table | Read | Write |
|---|---|---|
| users | self; buddies and users with a pending request either way; co-participants of a session the user sees (name and photo in `FindSession`); search results and invite links show only name and photo | self: `locale`, `theme`, `invite_code`; delete the account |
| buddy_connections | where self is requester or addressee | see [rules](#buddy_connections) |
| machines, exercises, tags, exercise_tags, translations | any signed-in user | create; change own entries only (tags and translations: seed only) |
| gym_sessions | session members + invited users | owner creates, edits details (not once cancelled or locked), cancels; any member starts, completes, reopens (inside the edit window) |
| session_participants | session members + invited users (every row, with name and photo) | owner invites (only buddies, while planned / active) and removes (not once cancelled or locked); invitee accepts / declines; participant (not the owner) leaves (not once locked) |
| session_exercises, session_sets, session_exercise_notes | session members (only members' sets and notes) | session members, for any member (D2), while the session is not `cancelled` and not locked (D7) |

## Key queries

| Query | Purpose |
|---|---|
| last attempt | Sets of the user's most recent other session for an exercise (D6). Built (E08-T03): `actions.LastAttemptsSQL`, one query for every (exercise, user) pair: the latest non-cancelled session other than the one being logged (by `coalesce(started_at, scheduled_at)`, then id) among the sessions of the user's sets of that exercise (index `session_sets (user_id, exercise_id, session_id)`), with that session's sets of theirs and their note. Sets of a session the user left still count (their history). |
| previous bests | A participant's best at an exercise before a session (E08-T08, for the PR chip): `actions.PreviousBestsSQL`, one query for every (session exercise, accepted participant) pair: their sets of that exercise grouped per session through the `(user_id, exercise_id, session_id)` index, sessions earlier than this one by `(coalesce(started_at, scheduled_at), id)` and not cancelled; the heaviest weight, the best `estimated_one_rep_max(weight_kg, reps)` of a weighted set and the most reps at 0 kg. Answered as `previousBests` on the session page's `loggedExercises`. |
| session metrics | One row per exercise and session of a user's sets (E09-T01): `actions.buildSessionMetricsSQL`, the start of the queries below. Set count, total and max reps, volume, top set (heaviest, then most reps), best `estimated_one_rep_max` of a weighted set, whether all sets were bodyweight, and which bests of all earlier sessions it beat (window functions over the order of "previous bests", cancelled sessions left out). |
| exercise progress | `actions.ExerciseProgressSQL` (`ViewExerciseProgress`): a user's session metrics at one exercise in a period, through the `(user_id, exercise_id, session_id)` index; someone else's only for sessions both are accepted participants of (D8). |
| training overview | `actions.TrainingSessionsSQL` (`ViewTrainingOverview`, E09-T05): every session that counts as training (active or completed, the user an accepted participant), oldest first, with its volume and record count from the session metrics. Go groups them by day, week and month in the reader's time zone. The records need the whole history, so nothing is filtered by date in SQL. With tags (E09-T06) the volume is only of the exercises with **any** of them (`anyTagExercisesSQL`, an `in`, so two matching tags count once) and `is_match` says whether the session has one; the record count stays of everything. |
| training sessions | `actions.ListTrainingSessions`: a page of those sessions, in History's query; with tags, only the ones the user logged a matching exercise in (E09-T06). |
| exercise overviews | `actions.ExerciseOverviewsSQL` (`ListExerciseOverviews`, E09-T05): the logged exercises with the top sets of their last 8 sessions, from the session metrics. |
| logged exercises | `actions.ListLoggedExercises`: the exercises a user has sets of in sessions that aren't cancelled, the last done first, for the progress page's switcher (E09-T03). |
| session summary | `actions.SessionSummarySQL` (`ViewSessionSummary`): a participant's session metrics at each exercise of a session and those of the attempt before it, from which the changes are computed. |

## Seed data

The `catalog` seeder (`database/seeders/catalog.go`) writes [`catalog.json`](../database/seeders/catalog.json):

- 41 tags (21 muscle groups, 9 movements, 11 equipment) with EN + LT labels
- 33 machines/equipment (Barbell, Dumbbells / Hanteliai, Cable machine, Smith machine / Smito treniruoklis, Leg press machine, …) with EN + LT names
- 71 common exercises with machine, EN + LT names and descriptions, and at least one tag each
- `popular`: 12 exercise keys, most popular first (bench press, squat, deadlift, lat pulldown, overhead press, leg press, seated row, dumbbell curl, triceps pushdown, pull-up, Romanian deadlift, lateral raise), stored as `exercises.popular_rank`; an unknown key fails the seed

It is idempotent (fixed ids, upserts; run it any number of times) and runs on every deploy after the migrations (`./app db:seed catalog --force`, [deployment.md](deployment.md#catalog-seed)).

The `demo` seeder (`database/seeders/demo.go`, what they do in `demo_plan.go`, E09-T01) gives three buddies 26 weeks of training that end last week: `demo@example.com` (Mantas, three times a week), `demo-egle@example.com` (Mondays with Mantas, Thursdays alone) and `demo-tomas@example.com` (once a week). It has weighted, bodyweight and mixed exercises, sets of over 12 reps, weeks away, a cancelled session with a mistyped set, a session Tomas left, an unanswered invitation and a session planned for next week. `go run . db:seed demo` runs any number of times: it writes its own sessions anew (fixed ids, new dates) and leaves everything else. It fails unless `APP_ENV` is `local` or `testing`, and deploys only run `catalog`. The logged values never depend on the date: they are the shared metrics fixture (`tests/fixtures/metrics/demo-progress.csv`).

The `demo-load` seeder (`database/seeders/demo_load.go`, E10-T03) runs `demo` and copies its finished sessions ten times into the past, for these three and for nine more trios (`demo-load-1-demo@example.com`, …): 180 000 sets to measure performance with. It turns the triggers off while copying, so it needs a database superuser; local only.

Local development: `go run . migrate --seed` runs `catalog`, `database` (sample users with buddies) and `demo`; `go run . migrate:fresh --seed` rebuilds and reseeds (the "db:reset"); `go run . db:seed catalog` refreshes only the catalog.
