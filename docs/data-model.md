# Data Model

PostgreSQL. The schema is defined by Go migrations in [`database/migrations`](../database/migrations), which run when the app starts. Access rules are enforced by the app (Go `actions/` and handlers), not by row-level security: every query is scoped to the signed-in user. User ids are `bigint`. Tables marked *planned* don't exist yet.

## Entity relationships

```
users ─┬─< buddy_connections >─┬─ users
       │
       ├─< gym_sessions (owner)                       planned
       │        │
       │        ├─< session_participants >── users
       │        │
       │        └─< session_exercises >── exercises ──> machines
       │                  │                   │
       │                  ├─< session_sets    └─< exercise_tags >── tags
       │                  └─< session_exercise_notes
       │
       └─ (created_by on exercises, machines)
```

## Tables

### `users`

One row per person, created at their first Google sign-in (`handlers/sociallogin`).

| Column | Type | Notes |
|---|---|---|
| id | bigint PK | |
| name | varchar not null | Google display name; not blank (check) |
| email | varchar not null unique | lowercase, trimmed (check); exact-match buddy search; an existing user with the same **verified** email is linked at sign-in |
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

Search: GIN trigram index `users_name_search_index` on `lower(f_unaccent(name))` (extensions `pg_trgm`, `unaccent`; `f_unaccent()` pins the dictionary so it can be indexed).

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

### `machines`
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| name | text not null | |
| name_normalized | text generated | `lower(unaccent(trim(name)))`, unique |
| created_by | bigint FK → users, nullable | null for seeded rows |
| created_at | timestamptz | |

### `exercises`
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| name | text not null | |
| name_normalized | text generated | unique together with `machine_id` (same name allowed on different machines) |
| description | text | |
| machine_id | uuid FK → machines, nullable | |
| created_by | bigint FK → users, nullable | |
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
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| owner_id | bigint FK → users | |
| title | text | optional, default generated ("Tuesday session") |
| scheduled_at | timestamptz not null | |
| started_at, completed_at | timestamptz | |
| status | enum `planned` \| `active` \| `completed` \| `cancelled` | |
| location | text | optional |
| created_at / updated_at | timestamptz | |

### `session_participants`
| Column | Type | Notes |
|---|---|---|
| session_id | uuid FK | PK (session_id, user_id) |
| user_id | bigint FK → users | |
| role | enum `owner` \| `participant` | |
| invite_status | enum `invited` \| `accepted` \| `declined` \| `left` \| `removed` | owner inserted as `accepted` |
| invited_by | bigint FK | |
| responded_at | timestamptz | |

Helper: `is_session_member(session uuid, user text)` → accepted participant.

### `session_exercises`
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| session_id | uuid FK | |
| exercise_id | uuid FK | |
| position | int | order within session |
| added_by | bigint FK | |
| created_at | timestamptz | |

### `session_sets`
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| session_exercise_id | uuid FK | |
| session_id | uuid FK | denormalized for access checks and broadcasts |
| user_id | bigint FK | whose set it is |
| set_number | int | 1..n per (session_exercise, user) |
| weight_kg | numeric(6,2) check ≥ 0 | |
| reps | int check 1..999 | |
| recorded_by | bigint FK | who typed it |
| created_at / updated_at | timestamptz | |

### `session_exercise_notes`
| Column | Type | Notes |
|---|---|---|
| session_exercise_id | uuid FK | PK (session_exercise_id, user_id) |
| session_id | uuid FK | denormalized |
| user_id | bigint FK | |
| note | text (≤ 1000 chars) | |
| updated_by | bigint FK | |
| updated_at | timestamptz | |

## Access summary

| Table | Read | Write |
|---|---|---|
| users | self; buddies and users with a pending request either way; search results and invite links show only name and photo | self: `locale`, `theme`, `invite_code` |
| buddy_connections | where self is requester or addressee | see [rules](#buddy_connections) |
| machines, exercises, tags, exercise_tags | any signed-in user | create; change own entries only (tags: seed only) |
| gym_sessions | session members + invited users | owner creates, updates, cancels |
| session_participants | session members + invited users | owner invites (only buddies); invitee answers; participant can leave |
| session_exercises, session_sets, session_exercise_notes | session members | session members, while the session is not `cancelled` and not locked (D7) |

## Key queries (planned)

| Query | Purpose |
|---|---|
| exercise search | Trigram + prefix ranking on name, includes machine name and tags |
| last attempt | Sets of the user's most recent other session for an exercise (D6) |
| exercise progress | Per session: max weight, best est. 1RM, total volume, total reps |
| session summary | Per exercise: sets, volume, comparison to last attempt, PR flags |

## Seed data

- ~40 tags (muscle groups, movement patterns, equipment) with EN + LT labels
- ~30 common machines/equipment (Barbell, Dumbbells, Cable, Smith machine, Leg press, …)
- ~60 common exercises linked to machines and tags

Local development: `go run . migrate --seed` adds sample users (`database/seeders`).
