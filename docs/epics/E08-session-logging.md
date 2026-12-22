# E08 · Session Logging

**Goal:** Inside a session, participants add exercises and log weight, reps and notes for every person, with each person's last attempt loaded automatically.
**Milestone:** M2 · Train together
**Depends on:** E06, E07

---

### E08-T01 · Logging schema & RLS — `M`
**Why:** Sets and notes are the core data of the app; they must be correct, private to session members, and record who entered them.

**Scope**
- Migrations for `session_exercises`, `session_sets`, `session_exercise_notes` (see [data-model.md](../data-model.md)).
- `session_sets.session_id` and `session_exercise_notes.session_id` filled by trigger from `session_exercise_id` (used by RLS and realtime filters).
- `set_number` assigned automatically per `(session_exercise_id, user_id)`; renumbered when a set is deleted.
- `recorded_by` / `updated_by` always set from `uid()` by trigger (client values ignored).
- Unique `(session_id, exercise_id)` in `session_exercises`.
- `session_exercises.exercise_id` references `exercises` **`on delete restrict`**: E06-T01's `DeleteExercise` relies on it to refuse deleting an exercise used in a session (`ErrExerciseInUse`). Replace the stand-in table in `TestAnExerciseUsedInASessionCannotBeDeleted` (`tests/feature/catalog_test.go`) with a real session exercise.
- RLS: read for session members; write for session members when `is_session_editable(session)`; `user_id` of a set/note must be an accepted participant of that session.
- Replace E06-T02's empty view **`exercise_usage(user_id bigint, exercise_id uuid, used_at timestamp)`** with the logged sets, e.g. `drop view if exists exercise_usage; create view exercise_usage as select session_sets.user_id, session_exercises.exercise_id, session_sets.created_at::timestamp as used_at from session_sets join session_exercises on session_exercises.id = session_sets.session_exercise_id` (a row per use is fine: readers take `max(used_at)` per exercise; keep the column names and types, or `create or replace view` fails). It feeds "Recently used" (`actions.RecentExercises`) and the search tie-break, which are empty / alphabetical until then. Decide whether "used" means sets the user logged (above) or also exercises in their sessions without sets. Replace the stand-in in `standInExerciseUsage` (`tests/feature/exercise_search_test.go`) with real sets, and index `session_sets (user_id, created_at)` if the recents query needs it. The exercise library (E06-T07) reads it too: "Only exercises I've done" (`?done=1`), "My last attempt" (the caller's `max(used_at)`) and the up-front `isUsed` that disables Delete (any user's row; if "used" also covers exercises added to a session without sets, check `session_exercises` there instead, as the restrict FK does). Replace the restrict stand-in in `TestDeletingAnExerciseASessionUsesConflicts` (`tests/feature/exercise_library_test.go`) too.
- Indexes for last-attempt and progress queries: `session_sets (user_id, session_exercise_id)`, `session_exercises (exercise_id, session_id)`.

**Out of scope:** UI.

**Acceptance criteria**
- [x] RLS tests: non-members cannot read or write; members can write for any accepted participant (D2). — `TestOnlyMembersReadAndWriteLoggedData` (`tests/feature/session_logging_test.go`): Rūta logs a set for Jonas and Jonas one for Rūta; both read both sets with `ListSessionLog`; an invitee gets `ErrNotSessionMember` and a stranger `ErrSessionNotFound` from every read and write (`ListSessionLog`, `AddSessionExercise`, `LogSet`, `UpdateSet`, `DeleteSet`, `SaveSessionExerciseNote`, `RemoveSessionExercise`), nothing written; raw SQL as the stranger fails in the database (`GS005`).
- [x] Logging a set for someone who isn't an accepted participant fails. — `TestSetsAndNotesAreLoggedOnlyForAcceptedParticipants`: a set or note for an invitee or a stranger → `ErrParticipantNotMember`, and raw SQL → `GS005`. After leaving or removal nobody logs for or edits the former participant: `TestLeavingASessionTakesItAwayFromTheParticipant`, `TestRemovingAParticipantRevokesTheirAccess`.
- [x] A client sending `recorded_by = someone else` still gets `recorded_by = uid()`. — `TestWhoRecordedADataRowIsAlwaysTheActingUser`: raw SQL as Rūta inserting and updating with `recorded_by = Jonas` (and a wrong `session_id`, `updated_by`) stores Rūta (and the right session); editing someone's set or note makes the editor its `recorded_by` / `updated_by`; changing `set_number` → `GS007`; without an acting user → `GS006`. The actions take no `recorded_by` at all.
- [x] Deleting set 2 of 3 renumbers the remaining sets to 1 and 2. — `TestDeletingASetRenumbersTheRest`: Jonas's sets 8, 9, 10 reps → delete set 2 → `1:8`, `2:10`, Rūta's untouched, the next set is 3; deleting two sets in one statement leaves `1:7`.
- [x] Writes to cancelled or locked sessions fail. — `TestWritesToACancelledOrLockedSessionFail`: cancelled → `ErrSessionClosed`; completed 8 days ago → `ErrSessionLocked` for add / log / update / delete / note / remove, nothing changed; raw SQL → `GS004` for both. `TestASessionIsEditableUntilSevenDaysAfterItsCompletion`: a set is added and edited 6 days after completion, refused 8 days after (E07-T06's first criterion).
- [x] Weight < 0, reps < 1 or reps > 999 are rejected by check constraints. — `TestSetValuesAreChecked`: raw inserts with −1 kg, 0 reps, 1000 reps fail with a check violation; `LogSet` / `UpdateSet` answer `ErrInvalidSetValues` for those, 10 000 kg (numeric overflow) and more than 2 decimals; 0 kg × 1 and 9999.99 kg × 999 are logged.

**Depends on:** E07-T01, E06-T01

**Note from E07-T01:** sessions are authorized in Go actions (`actions/sessions.go`) with database triggers as the backstop, not RLS. Members = `is_session_member(session_id, user_id)` (accepted participants); the edit window = `is_within_session_edit_window(completed_at)` (E07-T06 adds `is_session_editable`). Never check `buddy_connections` for logged data, and extend `TestRemovingABuddyKeepsSharedSessions` (`tests/feature/sessions_test.go`) so both users still see the shared session's sets after a buddy removal (E05-T04's deferred criterion).

**Note from E07-T07:** Home's onboarding step "Log your first set" (`features/home/components/onboarding-steps.tsx`) has no progress yet. Once sets exist, add `hasLoggedSet` to `OnboardingProgress` (`actions/home.go` `FindOnboardingProgress`, one query; `features/home/home.types.ts`) and mark the step done; consider ending onboarding at the first logged set rather than the first completed session.

**Note from E07-T06:** the edit lock exists: `is_session_editable(session_id)` (SQL; not cancelled and, if completed, within 7 days of `completed_at`) and `actions.ensureSessionEditable(ctx, session)` (after `lockMemberSession`: cancelled → `ErrSessionClosed` / `CONFLICT`, locked → `ErrSessionLocked` / `LOCKED`, 423). Every write to `session_exercises`, `session_sets` and `session_exercise_notes` must call it, ideally with a trigger backstop that calls `is_session_editable(new.session_id)` (raise its own SQLSTATE and map it to `ErrSessionLocked`). Then finish E07-T06's first criterion: extend `TestASessionIsEditableUntilSevenDaysAfterItsCompletion` (`tests/feature/sessions_test.go`) so a set is added and edited with `completed_at` backdated 6 days and refused at 8 (`backdateCompletion`). UI: the Session page's `isLocked` prop (server-side) hides the logging controls; failures with `LOCKED` say "This session is locked for editing." via `getOutdatedSessionMessageKey` (`resources/js/features/sessions/components/session-action-results.ts`) and reload.

**Done (E08-T01):**
- **Built as.** "RLS" = Go action authorization (`actions/session_logging.go`) with Postgres triggers as the backstop, as E07 did. "`uid()`" = **`acting_user_id()`**: every logging action sets `set_config('app.acting_user_id', <user>, true)` (local to its transaction) after locking the session, and the triggers read it; without it nothing is written (`GS006`). Endpoints and UI come with the tasks that call them (T02, T04, T06), as in E06-T01 / E07-T01.
- **Migration** `2026_12_18_000002_create_session_logging_tables` (next free prefix: `2026_12_18_000003_`):
  - `session_exercises` (`id`, `session_id` → `gym_sessions` cascade, `exercise_id` → `exercises` **restrict**, `position` ≥ 1, `added_by` → users set null, `created_at` / `updated_at`); unique `(session_id, exercise_id)`; unique `(session_id, position)` **deferrable** (a reorder may swap within a statement); index `(exercise_id, session_id)`.
  - `session_sets` (`id`, `session_exercise_id` cascade, `session_id` cascade, `user_id` → users cascade, `set_number` ≥ 1, `weight_kg numeric(6,2)` ≥ 0, `reps` 1..999, `recorded_by` → users set null, timestamps); unique `(session_exercise_id, user_id, set_number)` deferrable; indexes `session_id`, `(user_id, created_at)`, `(user_id, session_exercise_id)`.
  - `session_exercise_notes` (PK `(session_exercise_id, user_id)`, `session_id`, `user_id`, `note` 1..1000 characters, `updated_by` → users set null, timestamps); index `session_id`.
  - Triggers (before insert / update / delete, per row): `check_session_exercise_write`, `check_session_set_write`, `check_session_exercise_note_write`, all through `ensure_can_log(session, user)`: `is_session_editable` (`GS004`), the acting user and the set's / note's user `is_session_member` (`GS005`). They fill `session_id` from the session exercise, `position` (append), `set_number` (next of that user's sets), `added_by` / `recorded_by` / `updated_by` from the acting user and the timestamps; changing `session_id`, `exercise_id`, `user_id` or `set_number` → `GS007`. `renumber_session_sets` (after delete, per statement, transition table) numbers each affected user's sets 1..n again. Writes made by a cascade or another trigger (`pg_trigger_depth() > 1`) skip the checks: removing a session exercise, renumbering, deleting a user (`TestDeletingAUserIsNotRefusedByTheLoggingChecks`).
  - **`exercise_usage`** = `create or replace view` over `session_sets ⋈ session_exercises` (`user_id`, `exercise_id`, `created_at::timestamp as used_at`, one row per set).
- **Actions** (`actions/session_logging.go`, models in `models/session_logging.go`): `AddSessionExercise(ctx, userID, sessionID, exerciseID) (models.SessionExercise, error)`, `RemoveSessionExercise(ctx, userID, sessionExerciseID) error`, `LogSet(ctx, userID, sessionExerciseID, participantID, SetValues{WeightKg numeric.Decimal, Reps int}) (models.SessionSet, error)`, `UpdateSet(ctx, userID, setID, SetValues) (models.SessionSet, error)`, `DeleteSet(ctx, userID, setID) error`, `SaveSessionExerciseNote(ctx, userID, sessionExerciseID, participantID, note) (*models.SessionExerciseNote, error)` (trimmed; blank deletes and answers `nil`), `ListSessionLog(ctx, userID, sessionID) ([]LoggedExercise, error)` (exercises by position, each with the members' `Sets` and `Notes`). Every write: `lockMemberSession` → `ensureSessionEditable` → acting user → (for a set / note) `is_session_member` of the participant. New errors: `ErrSessionExerciseNotFound`, `ErrSetNotFound`, `ErrExerciseAlreadyInSession`, `ErrParticipantNotMember`, `ErrFormerParticipantSets`, `ErrInvalidSetValues`, `ErrNoteTooLong`; trigger codes map `GS004` → `ErrSessionLocked`, `GS005` → `ErrNotSessionMember`, check violation / numeric overflow → `ErrInvalidSetValues`.
- **Home** (E07-T07's note): `OnboardingProgress.hasLoggedSet` (`exists` a set with `user_id` = the user, whoever typed it; in the same single query) marks "Log your first set" done (`onboarding-steps.tsx`, `home-page.test.tsx`, `TestANewUserSeesOnboardingUntilTheyCompleteASession`).
- **Decisions.**
  - **"Used" = logged sets** (the epic's example): an exercise added to a session without sets isn't in `exercise_usage`, so it isn't "Recently used", "done" or a last attempt; sets of a cancelled session count (they were lifted). The library's up-front **`isUsed`** reads `session_exercises` instead (any session, sets or not), exactly what the restrict reference refuses, so Delete is disabled whenever a delete would fail.
  - **D2 / Q4.** Any member logs, edits and deletes any member's sets and notes. A set or note must belong to an accepted participant on every write: once someone leaves or is removed, their sets stay as they were (theirs in `exercise_usage` / history), nobody edits them, `ListSessionLog` leaves them out, and `RemoveSessionExercise` refuses an exercise holding them (`ErrFormerParticipantSets`) rather than deleting them from that person's history.
  - **`recorded_by`** is whoever typed the current values: an edit by someone else makes them the recorder. `updated_by` of a note likewise.
  - **Onboarding still ends at the first completed session**, not the first set, so the "Log your first set" check is seen before the card goes.
  - Weight: more than 2 decimals is refused (`numeric(6,2)` would round silently), up to 9999.99 kg. Duplicate exercise → `ErrExerciseAlreadyInSession` (T02 scrolls to the existing card; it has its id from the page).
  - Reorder isn't an action yet (T02 owns it; the deferrable unique `position` allows swapping in one statement).
- **Deviations.** Timestamps are UTC `timestamp` like every other table, not `timestamptz` (data-model's draft). `session_exercises` has `updated_at` too. No `support/respond` mappings, endpoints, routes or messages yet (no caller; see hand-offs).
- **Stand-ins replaced:** `TestAnExerciseUsedInASessionCannotBeDeleted`, `TestDeletingAnExerciseASessionUsesConflicts` (real session exercise; the latter also checks `isUsed`), `standInExerciseUsage` → `recordExerciseUse` logs a real set and dates it. Extended: `TestRemovingABuddyKeepsSharedSessions` (both still read both sets and log for each other), `TestLeavingASessionTakesItAwayFromTheParticipant`, `TestRemovingAParticipantRevokesTheirAccess`, `TestASessionIsEditableUntilSevenDaysAfterItsCompletion`.

**Hand-offs from E08-T01:**
- **Endpoints (T02, T04, T06):** add to `support/respond`: `ErrSessionExerciseNotFound`, `ErrSetNotFound` → `NOT_FOUND`; `ErrParticipantNotMember`, `ErrExerciseAlreadyInSession`, `ErrFormerParticipantSets` → `CONFLICT`; `ErrInvalidSetValues`, `ErrNoteTooLong` → `VALIDATION` (validate in the handler too: weight 0..9999.99 with ≤ 2 decimals, parse it with `numeric.Parse` from a string, reps 1..999, note ≤ 1000 characters). `ErrSessionLocked` → `LOCKED`, `ErrSessionClosed` → `CONFLICT` already exist. `SessionSet.WeightKg` encodes as a string (`"62.50"`); user ids in models are numbers (the session page's participants are decimal strings: convert, or wrap in a DTO).
- **T02 (add exercise):** `AddSessionExercise`, `RemoveSessionExercise` (confirm when sets exist; `ErrFormerParticipantSets` needs a message), reorder = new action updating `position` in one transaction under `lockLoggingSession` (constraint is deferrable). `ListSessionLog` is the session page's data; `exercise_usage` now feeds "Recently used" automatically.
- **T03 (last attempt):** read `session_sets` by `(user_id, session_exercise_id)` and `session_exercises (exercise_id, session_id)`; the session's date is `coalesce(started_at, scheduled_at)`; skip `cancelled`. Former participants' own sets stay theirs.
- **T04 (logging):** `LogSet` / `UpdateSet` / `DeleteSet`; the database numbers sets, so render `setNumber` from the answer (after a delete, refetch: later sets moved up).
- **T05:** "Copy all" = `LogSet` per set in order (or a batch action under one lock).
- **T06 (notes):** `SaveSessionExerciseNote` (blank deletes; last save wins).
- **T07 (realtime):** every row has `session_id`; dispatch events from the actions after the transaction commits (all writes go through them).
- **Tests:** helpers in `tests/feature/session_logging_test.go`: `addSessionExercise`, `logSet`, `setValues`, `actAs` (acting user for raw SQL), `insertSet`, `listSessionLog`, `loggedSets`, `startLoggingSession` (Jonas + Rūta members, Ona invited, Petras outside, one exercise); `recordExerciseUse` (`exercise_search_test.go`) logs a dated set. Raw SQL on logged data needs `actAs` first.

### E08-T02 · Add exercise to session — `S`
**Why:** A session is a list of exercises; adding one must be quick and lead straight into logging.

**Scope**
- **Add exercise** button (sticky at the bottom of the session page) opens the ExercisePicker (E06-T03) including "Create new".
  - *Handoff (E06-T04):* mount `AddExercise` instead of the bare picker: `<AddExercise isInSession trigger={<Button …>Add exercise</Button>} excludeIds={sessionExerciseIds} onSelect={(exercise, { isAlreadyAdded }) => …} />` (`resources/js/features/exercises/components/add-exercise.tsx`). It is the ExercisePicker plus the create form: **Create “{query}”** opens "New exercise" (full screen on phones, dialog from 1024 px) with the button **Create and add to session**; saving creates the exercise and calls the same `onSelect` with it (`isAlreadyAdded: false`), **Use existing** on the duplicate warning calls `onSelect` with that exercise, the back arrow reopens the search with the typed name. No extra `onCreate` wiring needed.
  - *Handoff (E06-T03):* `<ExercisePicker trigger={<Button …>Add exercise</Button>} excludeIds={sessionExerciseIds} onSelect={(exercise, { isAlreadyAdded }) => …} onCreate={openCreateForm} />` (`resources/js/features/exercises/components/exercise-picker.tsx`). `onSelect` with `isAlreadyAdded: true` should scroll to and open that exercise instead of adding it again; `onCreate(name)` opens E06-T04's form. Once `exercise_usage` reads logged sets (E08-T01), "Recently used" replaces the popular list automatically.
- The selected exercise becomes a new card at the end, opened for logging; the page scrolls to it.
- Card menu: **Move up/down** (mobile), drag handle (desktop), **Remove** (confirmation if any sets exist; deletes its sets and notes).
- Choosing an exercise that is already in the session scrolls to and opens the existing card.

**Out of scope:** Supersets / grouping.

**Acceptance criteria**
- [x] Adding an exercise takes at most 3 taps when it's in "Recently used". — 2 taps: **Add exercise**, then the exercise in "Recently used" (the picker's suggestions, E06-T03); it is added as the last card, open (`adds a picked exercise as the last card, opened`, `session-exercise-list.test.tsx`; checked in the browser).
- [x] The same exercise can't appear twice in a session; choosing it again opens the existing card. — `TestAddingAnExerciseShowsItToEveryMember` (a second add → `409 CONFLICT`, the list unchanged); in the UI the picker marks it "Already added" and picking it opens its card without a request (`opens the card of an exercise that is already in the session`), and when someone else added it meanwhile the CONFLICT reloads and opens it (`opens the card when someone else added the exercise meanwhile`).
- [x] Reordering persists after reload for all participants. — `TestReorderingPersistsForEveryMember`: Rūta moves the last exercise first, Jonas's page shows the new order; down by one, past the end (last), positions renumbered 1..n after a removal's gap. UI: `moves a card down from its menu and keeps the new order`, `moves a card with the drag handle's arrow keys and by dragging`; in the browser the order stayed after a reload (live updates: E08-T07).
- [x] Removing a card with sets asks for confirmation and removes the sets for everyone. — `asks before removing an exercise with sets in en / lt` ("Bench press and its 2 sets will be removed for everyone in this session."), `removes an exercise without sets right away`; `TestRemovingAnExerciseRemovesItsSetsForEveryone` (sets gone for both members; an exercise holding a former participant's sets → `CONFLICT`, flagged up front with `hasFormerParticipantData`, `says why an exercise holding a former participant's sets stays`).
- [x] Not available on locked/cancelled sessions. — `TestTheExerciseListDoesNotChangeOnceLocked` (6 days after completion still adds; 8 days: add / move / remove → `423 LOCKED`), `TestTheExerciseListDoesNotChangeOnceCancelled` (→ `409 CONFLICT`); the page shows the list read-only (`shows them read-only once locked / cancelled`, `is read-only on a cancelled or locked session`).

**Depends on:** E08-T01, E06-T03

**Done (E08-T02):**
- **Built as.** Endpoints (`handlers/sessions/logging.go`, routes in `routes/web.go`): `POST /actions/sessions/{session}/exercises` `{exerciseId}` → `{id}` (the session exercise), `DELETE /actions/session-exercises/{sessionExercise}`, `POST /actions/session-exercises/{sessionExercise}/position` `{position}` (1-based place in the order; past the end = last; < 1 → `VALIDATION`). New action **`MoveSessionExercise(ctx, userID, sessionExerciseID, position)`** under `lockSessionExerciseForLogging` (so `lockLoggingSession`: member, editable, acting user): reads the order, moves the one id, renumbers every position 1..n in one `update … from (values …)` (the deferrable unique position allows it). `support/respond`: `ErrSessionExerciseNotFound`, `ErrSetNotFound` → `NOT_FOUND`; `ErrExerciseAlreadyInSession`, `ErrParticipantNotMember`, `ErrFormerParticipantSets` → `CONFLICT`; `ErrInvalidSetValues`, `ErrNoteTooLong` → `VALIDATION` (all of T01's errors are mapped now).
- **Page data.** The session page's new prop **`loggedExercises`** (`inertia.Lazy`, so `router.reload({ only: ["loggedExercises"] })` reloads it alone) = **`actions.ViewSessionLog(ctx, userID, sessionID, locale)`**: `ListSessionLog` plus, read concurrently, each exercise's `ExerciseSummary` in the page's language and `hasFormerParticipantData`; user ids are decimal strings (`SessionLogEntry` / `SessionLogSet` / `SessionLogNote` in `actions/session_log_view.go`; client types in `resources/js/features/logging/logging.types.ts`). An invitee gets `[]`.
- **UI** (`resources/js/features/logging/`, see design-system.md → Session exercises): `SessionExerciseList` (list, fixed **Add exercise** bar on phones mounting `AddExercise isInSession`), `useSessionExercises` (open card, add / move / remove, optimistic order, reloads), `useExerciseDrag`, `SessionExerciseItem` (menu items, remove confirmation), `SessionExerciseCard` (the shell), `SessionExerciseDragHandle`. Shown for members of active, completed, cancelled and locked sessions; editable only while active or completed and not locked (`canLog` in `pages/Session.tsx`). `SessionActionsMenu` took an optional `label` to serve as the card's ⋯.
- **Decisions.**
  - **No TanStack Query** (it isn't installed; the app reloads Inertia props after each change, as E07 did). A move is optimistic (local order until the reload); add and remove wait for the server (≈ one request). E08-T04 may add TanStack Query for sets if it wants optimistic logging.
  - **Drag and drop without a library:** the browser's own drag and drop on the card, armed by pressing the handle (mouse, ≥ 1024 px), plus ↑ / ↓ on the handle. **Move up / Move down** stay in the menu on every width (single-pointer and screen-reader alternative, WCAG 2.5.7), so no @dnd-kit was needed.
  - **Move one exercise to a position** rather than sending the whole order: two people reordering or adding at once can't make the request stale.
  - **Planned sessions** keep **Start session** (E07-T05's main action) and show no exercise list; adding exercises to a planned session (planning a workout) isn't offered.
  - **Removing** needs no confirmation without sets. An exercise holding a former participant's sets (Q4) is flagged by `hasFormerParticipantData`, so Remove says why up front instead of failing.
  - A CONFLICT on add reloads and opens the exercise's card if it is in the session (someone else added it); the toast says the session changed.
- **Deviations:** see design-system.md (machine instead of the own-result summary until E08-T04, ⋯ on collapsed rows, desktop layout deferred to E08-T04). No migration.
- **Not verified:** touch devices (no drag there by design), screen readers beyond the accessible names / live region in tests.

**Hand-offs from E08-T02:**
- **T04 (exercise card):** fill `SessionExerciseCard`'s `children` (in `SessionExerciseItem`, replacing the "Sets will appear here." placeholder) with the participant switcher and logging; add menu items to `SessionExerciseItem`'s `menuItems` (machine, tags, Add note, Copy all) — the card's ⋯ is `SessionActionsMenu`, destructive items last. The collapsed summary ("4 × 8 · 82.5 kg" / "Not started") replaces the machine line in the card header. Data: `entry.sets` (`userId`, `setNumber`, `weightKg` string "62.50", `reps`, `recordedBy`) and `entry.notes`; reload with `router.reload({ only: ["loggedExercises"] })` or move to TanStack Query (not installed). The desktop layout (exercise list on the left with **Add exercise**, participants' columns) replaces the single list from 1024 px; `expandedId` in `useSessionExercises` is the selected exercise. Set endpoints: suggested `POST /actions/session-exercises/{id}/sets` `{participantId, weightKg, reps}`, `PATCH|DELETE /actions/sets/{id}` (respond mappings exist).
- **T05:** prefetch last attempts for `loggedExercises` on load and in `useSessionExercises.addExercise` after the reload.
- **T06 (notes):** `entry.notes` is on the page already; endpoint suggestion `PUT /actions/session-exercises/{id}/notes/{participant}`.
- **T07 (realtime):** dispatch an event from `AddSessionExercise`, `RemoveSessionExercise` and `MoveSessionExercise` after commit and reload `loggedExercises` on the client (the same partial reload `useSessionExercises` uses); an optimistic move is cleared once the reload lands (`optimisticIds`).
- **Tests:** HTTP helpers in `tests/feature/session_exercises_test.go`: `addExerciseToSession`, `removeSessionExercise`, `moveSessionExercise`, `sessionExercisePath`, `sessionExerciseNames` (reads `loggedExercises` as `[]actions.SessionLogEntry`). Vitest: `session-exercise-list.test.tsx` mocks `AddExercise` with pick buttons and drives reloads with `finishReload(entries)`.
- Next free migration prefix: still `2026_12_18_000003_`.

### E08-T03 · Last attempt RPC — `S`
**Why:** Seeing what you lifted last time is the main reason people track workouts; the query must be fast and follow decision D6.

**Scope**
- `last_attempt(exercise uuid, users text[], exclude_session uuid)` returning, per user: `session_id`, `session_date`, list of sets (`set_number`, `weight_kg`, `reps`), and `note`.
- "Last" = most recent session (by `started_at`, fallback `scheduled_at`) other than `exclude_session` in which that user has at least one set for the exercise. Cancelled sessions are ignored.
- One call returns data for all participants (avoids N requests).
- Only returns data for users the caller can see (session co-participants), via security-definer checks.

- *Handoff (E06-T07):* the exercise library's page (`/{locale}/exercises/{id}`) has a "My last attempt" card fed by `actions.ViewLibraryExercise` → `LibraryExercise.LastAttempt` (`{usedAt}` from `exercise_usage` today; client type `ExerciseAttempt` in `resources/js/features/exercises/library.types.ts`, rendered in `ExerciseDetailContent`). Add the sets (and note) of the caller's last attempt from this RPC there, e.g. "Dec 10 · 60×8, 60×8, 57,5×7".

**Out of scope:** "Best ever" attempt (E09).

**Acceptance criteria**
- [x] Returns an empty entry for a user who has never done the exercise. — `TestTheLastAttemptIsTheLatestOtherSessionWithSets`: "Landmine press" answers `{userId, lastAttempt: null}` for Jonas and Rūta; the library page's `lastAttempt` is `null` for someone else (`TestTheExercisePageShowsTheExerciseAndTheLastAttempt`, `TestDeletingAnExerciseASessionUsesConflicts`).
- [x] Ignores the current session, cancelled sessions, and sessions where the user has no sets for the exercise. — same test: Jonas's last attempt is the session 10 days ago (`60×8, 60×8, 57.5×7`, note "Seat 4"), not the session being logged (his 65×5), a cancelled one 2 days ago, a later one he only took part in (Rūta's sets) nor an older one; Rūta's is a planned session by `scheduled_at` 1 day ago over a started one 5 days ago.
- [x] Returns data for all requested participants in one call. — one `GET /actions/sessions/{id}/last-attempts` answers every exercise of the session × every accepted participant, from one SQL query (`actions.LastAttemptsSQL`); `?exercise=` narrows to one exercise.
- [x] A caller cannot get last attempts of users who aren't in the session with them. — `TestLastAttemptsAreOnlyOfTheSessionsParticipants`: an outsider gets `404 NOT_FOUND`, an invitee `403 FORBIDDEN`; `?user=` with an invitee, an outsider and an unknown id answers only the member asked for (others left out, even with history of the exercise); an exercise outside the session answers nothing; malformed `?user=` / `?exercise=` → `422 VALIDATION`; after Rūta leaves, her attempts stop coming and she can't read it.
- [x] Responds in under 50 ms for a user with 2 years of data (index check in PR). — `TestLastAttemptsAreFastWithTwoYearsOfData` (skipped by `-short`): 10 users × 2 years (312 sessions, 7 488 sets each), the whole session (6 exercises × 2 participants) or one exercise: p95 11–21 ms locally across runs (p50 10–12 ms); it logs the `EXPLAIN (ANALYZE, BUFFERS)`: index-only scan on the new `session_sets (user_id, exercise_id, session_id)` per pair, the same index for the sets.

**Depends on:** E08-T01

**Done (E08-T03):**
- **Built as.** "RPC" = the action **`ViewSessionLastAttempts(ctx, userID, sessionID, LastAttemptsFilter{ExerciseID *uuid.UUID, ParticipantIDs []int64})`** (`actions/last_attempts.go`) behind **`GET /actions/sessions/{session}/last-attempts`** (`?exercise=<uuid>` one exercise; `?user=<id>` repeatable, some participants), answering `[{exerciseId, participants: [{userId: "12", lastAttempt: null | {sessionId, sessionDate, sets: [{setNumber, weightKg: "57.50", reps}], note}}]}]` (exercises in the session's order, participants by id). "Security-definer checks" = the action: the caller must be an accepted member (invitee `ErrNotSessionMember` → 403, anyone else `ErrSessionNotFound` → 404), and only the session's accepted participants and the session's exercises are answered. `users text[]` / `exclude_session` = the participants (default: all) / the session itself. The query (`findLastAttempts`, exported SQL `LastAttemptsSQL` for the load test's EXPLAIN) is one statement for all (exercise, user) pairs: `unnest(?::uuid[]) × unnest(?::bigint[])`, then per pair a lateral pick of the latest session (`coalesce(started_at, scheduled_at) desc, id desc`) among those holding the user's sets of the exercise, not cancelled, not the current one; its sets (`json_agg` by set number) and the user's note there.
- **Migration** `2026_12_18_000003_add_session_sets_exercise_id` (next free prefix: `2026_12_18_000004_`): `session_sets.exercise_id` (not null, backfilled with the write trigger disabled for that statement), filled by `check_session_set_write` on insert from the session exercise (whatever the writer sent, so the previous release keeps inserting during a deploy) and unchangeable (`GS007`); index `session_sets (user_id, exercise_id, session_id)`. Without it the query read all of a user's sets per pair: p95 ≈ 38 ms at 2 years and growing with history; with it 11–21 ms and it reads only that exercise's sessions. No foreign key (the session exercise's restrict reference already keeps the exercise; an FK would need an index led by `exercise_id` for exercise deletes).
- **Library (E06-T07 hand-off).** `LibraryExercise.LastAttempt` is now the caller's `*LastAttempt` (same query, no session excluded) instead of `{usedAt}`; `ExerciseAttempt` is gone. The card reads "December 10 · 60×8, 60×8, 57.5×7" / "gruodžio 10 d. · 60×8, 60×8, 57,5×7" and "Note: …" (see design-system.md). New format presets `weightValue` ("57,5", no unit or grouping) and `recentDate` (month and day this year, else the long date); **`formatSetList(sets, format)`** in `resources/js/features/logging/format-sets.ts`; client types `LastAttempt`, `LastAttemptSet`, `SetValues` in `features/logging/logging.types.ts`.
- **Decisions.**
  - **Non-participants are left out, not refused**: asking for someone who isn't (or is no longer) an accepted participant just omits them, so a prefetch doesn't fail when someone leaves meanwhile and nothing tells whether that user exists. Malformed ids are `VALIDATION` rather than dropped (dropping a bad `?user=` would widen the answer to everyone).
  - **Only the session's exercises**: sharing a session shows each other's last attempts of what is in it, not of any exercise.
  - The current session never counts, even when it isn't the latest (e.g. editing a completed session while a later one exists): D6's "most recent other session", by date, not "before this one". A planned session with sets counts by `scheduled_at`. Sets in a session the user later left still count (Q4: their history).
  - The library's last attempt ignores cancelled sessions now (D6), while "Only exercises I've done" (`exercise_usage`) still counts their sets.
  - Arrays are bound as Postgres arrays, not JSON: `jsonb_array_elements_text` is estimated at 100 rows each, which pushed the plan over `jit_above_cost` and JIT compilation alone took ≈ 230 ms.
- **Not verified:** production data volumes or the production planner (the local plan uses a sequential scan of `gym_sessions` while it is small); screen readers read "60×8" as "60 times 8" / "60 x 8".

**Hand-offs from E08-T03:**
- **T05 (auto-load):** prefetch with `GET /actions/sessions/{id}/last-attempts` (whole session) on load, and `?exercise=<catalog exercise id>` after adding one (the session exercise must exist: other exercises answer nothing). Match by `exerciseId` (the catalog id, `entry.exercise.id`) and `userId` (decimal string). Write the client call with `requestJson()` and a zod schema (none exists yet: no caller in T03). Render sets with `formatSetList(lastAttempt.sets, format)` (joins with ", "; for "60×8 · 60×8 · 57,5×7" map with the same `weightValue` preset and join " · ") and the date with `format.recentDate(new Date(lastAttempt.sessionDate))`; "First time" when `lastAttempt` is `null`; link with `sessionId` (the participant may have left it: their session page can 404 for the reader). "Copy all" = `LogSet` per `lastAttempt.sets` entry.
- **T06 (notes):** `lastAttempt.note` is already there ("Last note: …").
- **T08 (PR):** previous bests can ride on the same endpoint (another lateral per pair over `session_sets (user_id, exercise_id, session_id)`, sessions before the current one).
- **T07:** nothing to sync; refetch the last attempts when the participants change (accepted invite, leave).
- **Tests:** `last_attempts_test.go`: `getLastAttempts`, `readLastAttempts`, `describeLastAttempts` ("squat Jonas: 60.00×8 (Seat 4)" / "never"), `pastSession(…, pastLog{sets, notes})`, `startSessionAt`, `seedTwoYearsOfTraining`. `recordExerciseUse` now also dates its session.

### E08-T04 · Exercise card with per-participant logging — `M`
**Why:** This is where users spend most of their time in the gym; logging sets for each person must be fast, clear and one-handed.

**Scope**
- Exercise card (expanded): name; **participant switcher** (avatar + name chips; defaults to the current user). Machine, tags and card actions (move, remove, note, Copy all) are in the card's "⋯" menu, not on the main view.
- **Desktop (≥ 1024 px):** instead of the switcher, all participants' columns are shown side by side (last time, sets, kg/reps inputs and add button per person), with the session's exercise list on the left.
- For the selected participant:
  - Set list: `#`, weight, reps; tap a set to edit inline; swipe or menu to delete.
  - **Add set** row: weight and reps NumberSteppers + **✓ Add** button.
- Collapsed card: a single line with the exercise name and **your own** result, e.g. "Bench press · 4 × 8 · 82.5 kg" ("Not started" when you have no sets). Not a total set count across participants. Other participants' summaries appear when the card is expanded and their chip is selected.
- Only one card expanded at a time; expanding scrolls it into view.
- Optimistic updates (TanStack Query) with rollback and a toast on error.
- Haptic feedback on add (where supported).

**Out of scope:** Last-attempt pre-fill (E08-T05), notes (E08-T06), realtime (E08-T07).

**Acceptance criteria**
- [x] Logging a set when values are pre-filled takes 1 tap (**Add**); changing weight and adding takes ≤ 3 taps. — `session-set-logging.test.tsx`: "logs a set like the previous one with one tap, at once" (one click on **Add set 3** sends 82.5 × 8, shows it, vibrates) and "changes the weight and adds in two taps" (+2.5 kg, Add → 85 kg).
- [x] Switching participant shows that person's sets and inputs without reloading. — "switches participant without reloading and logs for them" (no reload; Jonas's "1 × 10 · 60 kg", his set, the weight stepper at 60, Add logs for him).
- [x] Editing and deleting a set work and are kept after reload. — `TestSetsAreLoggedEditedAndDeletedForAnyMember` (PATCH / DELETE, the page's `loggedExercises` after a reload: edited values, renumbered); "edits a set inline", "deletes a set at once and puts it back when that fails"; in the browser an added and a deleted set were kept after reloading.
- [x] A failed save shows the set as failed with **Retry**, and nothing is lost. — "keeps a set that couldn't be saved, with Retry sending the same set" ("Not saved." + Retry, the same request again, then saved), "discards a set that couldn't be saved"; `TestSendingASetAgainSavesItOnce` (the client's id: a retry after a lost answer doesn't log it twice); in the browser offline → Not saved → back online → Retry → saved and kept after reload.
- [x] Usable one-handed on a 360 px phone: Add button and steppers in the lower half of the screen. — opening a card scrolls its Add set row to just above the Add exercise bar; measured in the browser at 360 × 640: steppers from y = 323, Add at y = 391 (390 × 844: 527 / 595).
- [x] The collapsed summary shows the current user's result correctly (unit test of summary formatter, both locales). — `format-sets.test.ts` "sums up the sets in en / lt" ("4 × 8 · 82.5 kg" / "4 × 8 · 82,5 kg", mixed "3 × 6–8 · 85 kg", bodyweight "3 × 12", "Not started" / "Nepradėta"); "shows the signed-in user's own result on the collapsed card".
- [x] On desktop, every accepted participant has a logging column and sets can be added in any column without switching. — "logs in any participant's column from 1024 px" (an Add set form per participant, no chips, Jonas's column logs for him); `orderLoggingParticipants` test (accepted only, the signed-in user first); browser at 1280 px with three participants.

**Depends on:** E08-T02, E02-T05

**Done (E08-T04):**
- **Built as.** Endpoints (`handlers/sessions/logging.go`, errors through `support/respond`): **`POST /actions/session-exercises/{id}/sets`** `{id?, participantId: "12", weightKg: "82.5", reps}` → the set as the page shows sets (`actions.SessionLogSet`: `{id, userId, setNumber, weightKg: "82.50", reps, recordedBy, createdAt, updatedAt}`), **`PATCH /actions/sets/{id}`** `{weightKg, reps}` → the set, **`DELETE /actions/sets/{id}`** → `null`. The weight is a decimal string (0..9999.99, ≤ 2 decimals, no exponent), reps 1..999 → else `VALIDATION`. New action **`LogSetWithID(ctx, userID, setID, sessionExerciseID, participantID, values)`** (`LogSet` delegates with a new id): the client chooses the set's id, and sending it again answers the saved set (idempotent Retry); an id taken by another exercise's or participant's set is the new `ErrSetIDTaken` → `CONFLICT`. `actions.NewSessionLogSet(set)` converts a model set for the answers. "Optimistic updates (TanStack Query)" = **`useSetLog`** on the Inertia props (decision below).
- **Front end.** Phones: `SessionExerciseCard` (collapsed: own summary) → `ExerciseLogging` (`ParticipantSwitcher` chips, the chosen participant's summary, `ParticipantSetLog`: `SetRow`s with inline edit and ×, `AddSetForm` with `SetStepperFields`). From 1024 px (`useMediaQuery`): `SessionExerciseNav` (exercise list with the short summary "4 × 8", drag handles, Add exercise) + `DesktopExerciseLog` (one column per accepted participant). `SessionExerciseMenu` (machine and tags as menu `details`, Move, Remove) replaces the menu code of `SessionExerciseItem`; `SessionActionsMenu` gained `details`. The page passes `participants` (`orderLoggingParticipants`: accepted, the signed-in user first). Haptics: `triggerHapticFeedback()` (`lib/utils/haptics.ts`, `navigator.vibrate(10)` where it exists).
- **Decisions.**
  - **No TanStack Query.** The session's sets are already the page's `loggedExercises` prop, which adds, moves and removes (E08-T02) reload; a query cache would be a second copy of the same data to keep in step with Inertia. `useSetLog` keeps only this device's **changes** (keyed by set id: add / update / delete with `saving` / `failed` / `saved`) on top of the props: a change shows at once; once saved it asks for `router.reload({ only: ["loggedExercises"] })` and is dropped when that reload (or a later one) lands, so nothing flickers; a failed one stays with Retry (the same request) or Discard (rollback). That is what `onMutate` / rollback / `useMutationState` would give, in ≈ 200 lines without a dependency. Inertia 3's own `optimistic` visits need Inertia (page) endpoints, not the JSON actions, and drop a failed change instead of keeping it for Retry. Revisit if E08-T07 wants a normalized cache.
  - **Client-generated set ids now** (cheap: one `uuid` field): Retry can't duplicate a set whose answer was lost, and E08-T07 can match realtime echoes of this device's sets by id.
  - **Summary rule** (`formatSetSummary`): sets × reps (one value, or the range "6–8" when they differ) · the heaviest set's weight; all sets at 0 kg → no weight ("3 × 12"); none → "Not started". A failed new set doesn't count; a saving one does. Desktop's exercise list shows the short "4 × 8" (`formatSetCount`, "—" without sets).
  - **Failures:** a save that fails for a reason Retry can fix (network, server error, validation) stays as failed with **Retry**; a delete that fails puts the set back (rollback) with Retry in the toast; an out-of-date refusal (`LOCKED`, `CONFLICT`, `NOT_FOUND`, `FORBIDDEN`) drops the change, says why and reloads the page (as E07/E08-T02 do); a delete answered `NOT_FOUND` (deleted by someone else) counts as done.
  - A set being saved can't be edited or deleted until it is (its row stays focusable); a failed new set can only be retried or discarded.
  - **Delete** is the mock-up's × per row (no swipe, no confirmation); edit by tapping the values.
  - The chosen participant stays chosen across cards (logging for a buddy through a circuit), defaulting to the signed-in user; desktop shows everyone at once.
  - **Machine and tags** live in the ⋯ menu as read-only lines; read-only sessions keep that menu (details only). On phones the drag handle is gone (it was desktop-only); dragging moved to the desktop exercise list; Move up / Move down stay in the menu.
  - Phones scroll an opened card's bottom into view (`scrollBlock: "end"`) so Add and the steppers are in the lower half; desktop keeps `nearest`.
- **Deviations:** see design-system.md (chips rather than SegmentedControl, NumberSteppers in desktop columns, × instead of swipe). No migration (next free prefix still `2026_12_18_000004_`).
- **Not verified:** real phones (haptics only exist on Android; iOS Safari has no Vibration API), touch one-handed use beyond the measured positions, screen readers beyond accessible names / live regions in tests; many participants (5+) on a 360 px phone (chips wrap).

**Hand-offs from E08-T04:**
- **T05 (last attempt):** replace `getNextSetDefaults(sets)` (`features/logging/next-set-defaults.ts`; called in `ParticipantSetLog` for `AddSetForm.defaults`) with the D6 rule (last attempt's set N, else this session's previous set, else empty weight / 10 reps): give it the participant's `LastAttempt` too. Render "Last time …" in `ExerciseLogging` (under the chips, where the chosen participant's summary is) and in each `DesktopExerciseLog` column. Prefetch with `GET /actions/sessions/{id}/last-attempts` in `SessionExerciseList` (it has `entries`, `participants`) or as a lazy Inertia prop. **Copy all** goes in `SessionExerciseMenu`'s items; log each set with `setLog.logSet(entry.id, participantId, values)` (one optimistic change each, client ids) or add a bulk endpoint.
- **T06 (notes):** **Add note** in `SessionExerciseMenu` items (it needs the chosen participant: pass it down from `ExerciseLogging`/the desktop column); the note line goes under the sets in `ParticipantSetLog`.
- **T07 (realtime):** on a set event, reload `loggedExercises` (the same partial reload `useSetLog.reloadSets` uses); this device's own changes stay overlaid until a reload contains them and are keyed by the set id the client chose (`SetChange` map in `useSetLog`), so an echo with that id is the same set (no duplicate). Note: `AddSetForm` keeps a user's stepper changes (draft) until Add; a reload doesn't reset it. "Recorded by someone else" avatars: `SessionLogSet.recordedBy` is on the page; `DisplayedSet` would need it.
- **T08 (PR):** the PR badge goes in `SetRow` (the mock-up's ochre "PR" after the values); `DisplayedSet` is the row's data.
- **Tests:** Go `tests/feature/session_sets_test.go`: `logSetOverHTTP`, `updateSetOverHTTP`, `deleteSetOverHTTP`, `newSet(participant, weight, reps, setID)`, `answeredSet(response)`, `pageSets` ("participant:number:weight×reps" from the page). Vitest `session-set-logging.test.tsx`: `renderLog()`, `finishReload(entries)`, `getSetRows(name)`, `showDesktopLayout()` (matchMedia ≥ 1024 px), `deferResult()` (an answer the test resolves).

### E08-T05 · Auto-load last attempt — `M`
**Why:** Pre-filling last time's numbers saves typing and shows the target to beat — a key requirement.

**Scope**
- When an exercise card is opened, fetch `last_attempt` for all accepted participants in one request (prefetched when the card is added or the session loads).
- Show one muted reference line for the selected participant: "Last time 60×8 · 60×8 · 57,5×7" (date and last note in the line's details/tooltip).
- Pre-fill the **Add set** inputs:
  - Set N → last attempt's set N.
  - After last attempt's set count, or if no last attempt: repeat the participant's previous set in this session.
  - No history at all: weight empty, reps 10 (placeholder).
- **Copy all** in the card's "⋯" menu: logs all last-attempt sets at once as new sets (editable afterwards).
- Clear visual difference between reference values (muted, italic label "Last time") and logged values.
- Link on the reference block to that previous session's summary.

**Out of scope:** Progression suggestions (e.g. "+2.5 kg").

**Acceptance criteria**
- [x] Opening an exercise shows each participant's last attempt and the inputs pre-filled within 300 ms (data prefetched). — one `GET …/last-attempts` when the page loads (`session-exercise-list.test.tsx` "prefetches the last attempts once, then an added exercise's own"; opening a card asks for nothing: "shows last time and pre-fills set 2 with last time's set 2"). Measured in the browser from the tap to the "Last time" line and filled steppers: 22 / 24 ms at 390 px, 16 / 15 ms at 360 px (the request itself took 6.5 ms on the server, and was done before any tap).
- [x] For set 2, inputs show last time's set 2; for set 4 when last time had 3 sets, inputs repeat this session's set 3. — `next-set-defaults.test.ts` and "shows last time and pre-fills set 2 with last time's set 2", "repeats this session's set 3 for set 4 when last time had 3 sets"; in the browser last time 60×8 · 60×8 · 57,5×7 pre-filled 60×8, 60×8, 57.5×7, then 57.5×7 again for set 4.
- [x] A participant who never did the exercise sees "First time" and empty weight. — "says First time and leaves the weight empty without history" ("—" kg, 10 reps); desktop "shows last time in every desktop column".
- [x] **Copy all** creates the same number of sets with the same values, and they can be edited. — `TestCopyingSetsLogsThemInOrderOnce` (3 sets after an existing one as sets 2–4 in order, sent again → nothing doubled, one taken id → none logged, a copy edited); "copies all of last time's sets at once, in order, editable once saved", "retries the copied sets that couldn't be saved together, in order"; in the browser Doris's 40×10 · 40×10 · 37,5×9 became three rows, then edited inline.
- [x] Reference values can never be mistaken for logged sets (design review in both themes). — the line is muted 14 px with an italic "Last time" and the lifter's "60×8" shorthand (no unit, no rows, no ×); logged sets are 18 px medium "60 kg × 8" rows with a number and ×. Screenshots at 390 px EN light / dark, 360 px LT light / dark, 1280 px EN light / LT dark (see design-system.md).

**Depends on:** E08-T03, E08-T04

**Done (E08-T05):**
- **Built as.** Data: `GET /actions/sessions/{id}/last-attempts` once per page load for every exercise and accepted participant (again when the participants change), then `?exercise=<catalog id>` for an exercise added later: **`useLastAttempts`** (`features/logging/components/use-last-attempts.ts`, client call `fetchLastAttempts` in `last-attempt-actions.ts` through `requestJson()` with the zod `sessionLastAttemptsSchema`) → a lookup `(exerciseId, participantId) → loading | unavailable | ready {lastAttempt, canOpenSession}`. Not a lazy Inertia prop: the epic asked for the endpoint, and a page prop would reload with every set. **`LastAttemptLine`** renders "Last time 60×8 · 60×8 · 57,5×7" (`formatSetList(sets, format, " · ")`) or "First time" under the chosen participant's result (phones) and in each desktop column. **`getNextSetDefaults(sets, lastAttemptSets)`** is D6's rule. **Copy all**: `useCopyLastAttemptItems` → `SessionExerciseMenu.loggingItems` → `useSetLog.logSets` → new **`POST /actions/session-exercises/{id}/sets/batch`** `{participantId, sets: [{id, weightKg, reps}]}` (1..50 sets, ids distinct) → the sets in order; action **`actions.LogSets(ctx, userID, sessionExerciseID, participantID, []NewSet{ID, Values})`**, which `LogSetWithID` now delegates to (shared `insertSetOnce`).
- **Backend change:** `ParticipantLastAttempt.canOpenSession` (`json:"canOpenSession"`): whether the reader may open the last attempt's session (accepted or invited there, `FindSession`'s rule; one extra query `findOpenableSessions`). `TestALastAttemptOpensOnlySessionsTheReaderIsIn`.
- **Decisions.**
  - **Link only when the reader can open it** (`canOpenSession`): a buddy's last attempt is often in a session the reader wasn't in, and a link to a 404 is worse than none. The link is "Open that session" inside the line's details (with "Done on December 14" and the note); the session page is the "summary" until a summary page exists (Q13).
  - **Details = a native `<details>`** (tap / Enter to open), not a tooltip: tooltips don't work on touch, and the details hold a link.
  - **Batch endpoint for Copy all**, not N requests: parallel `POST …/sets` are numbered in arrival order, so 60×8 · 60×8 · 57,5×7 could come out shuffled; one transaction keeps the order and is all-or-none. Each set still has its client id (idempotent resend, T07 echoes). A failed copy shows every set failed; **Retry** on any sends the batch's still-failed sets together, in order.
  - **Copy all only while the participant has no sets of the exercise** (else it would double what they started), and only when they have a last attempt; phones offer it for the chosen participant ("Copy last time: Jonas"; "Copy all from last time" when logging alone), desktop one item per column. A toast "3 sets copied from last time." confirms it.
  - **Read-only lists** (cancelled, locked) fetch nothing and show no line: for an old session "last time" would be a later session (T03 never counts the current one).
  - A failed fetch shows no line (not an error): the Add set row falls back to this session's sets; it is fetched again when the participants change or on the next page load.
  - The last attempt's note shows in the details ("Note: …"); T06 owns "Last note: …" in the reference block.
- **Fixed a flaky test (T04's unidentified failure):** `sessions-tabs.test.tsx` "brings the row back with a toast on …" and `buddies-page-content.test.tsx` "rolls back with a toast …" asserted the restored row right after the toast. `useOptimistic` reverts only when the async transition ends, in a render after `showToast` (called inside the transition), so under CPU load the assertion raced it. Reproduced 4 of 6 times with two shuffled full runs at once; they now wait for the row (`findByText` / `waitFor`): 6 of 6 and 15 of 15 stress runs green.
- **Deviations:** the mock-up's line has no disclosure; ours has a chevron and opens to the date / note / link (the epic's "details/tooltip"). The mock-up's "First time — no history yet" is "First time" (desktop mock-up's wording) on both. The line's 44 px height (touch target) adds a little space under the result. No migration (next free prefix still `2026_12_18_000004_`).
- **Not verified:** real phones / slow networks (the 300 ms holds once prefetched; a page opened offline shows no line), screen readers beyond accessible names, more than 50 sets copied at once (refused as `VALIDATION`).

**Hand-offs from E08-T05:**
- **T06 (notes):** the last attempt's note is `lastAttempt.note` in `LastAttemptLine`'s details ("Note: …"); move it to a visible "Last note: …" line there if the design wants it always shown. **Add note** goes into `SessionExerciseMenu`'s `loggingItems` (see `useCopyLastAttemptItems` for building items per participant: phones the chosen one, desktop every column).
- **T07 (realtime):** `useLastAttempts` refetches the whole session when the participant list changes (`participantKey`); a set event needs nothing (the current session never counts). `logSets` changes are keyed by the client ids like single adds (`batchSetIds` on the add request), so their echoes match.
- **T08 (PR):** previous bests can ride on the same endpoint and `useLastAttempts`' lookup (add a field to `ParticipantLastAttempt`).

### E08-T06 · Notes per participant per exercise — `S`
**Why:** Lifters note things like seat height, grip or pain; notes per person per exercise help next time.

**Scope**
- Notes field (Textarea) opened from **Add note** in the card's "⋯" menu, for the selected participant; once a note exists it shows as one muted line under the sets.
- Autosave 800 ms after typing stops, plus on blur; status "Saving…" / "Saved".
- Max 1000 characters with counter after 800.
- Last attempt's note shown in the reference block ("Last note: seat 4").
- Anyone in the session can edit any participant's note (D2); `updated_by` shown as a small avatar if not the participant.

**Out of scope:** Session-level notes; rich text.

**Acceptance criteria**
- [x] Typing a note and leaving the page without clicking anything still saves it. — `session-exercise-notes.test.tsx`: "saves a note typed when the page is left without clicking anything" (an Inertia visit unmounts the list), "saves a note typed when the page is closed (pagehide / visibilitychange)", "saves when the card closes or another participant is chosen"; `note-actions.test.ts` "puts the note in a request that outlives the page, with the CSRF token" (`keepalive`, `X-XSRF-TOKEN`). In the browser, typing and at once going to another URL, following the Back link (Inertia) and closing the tab each saved the last text (read back from the page).
- [x] The 1001st character is not accepted and the counter warns from 800. — "doesn't take the 1001st character and counts from 800" (no counter at 799, "800 / 1000" in the field's description, a paste cut at 1000, terracotta "1000 / 1000"); `TestAnyMemberSavesAParticipantsNoteAndTheLastSaveWins` (1000 "ž" saved, 1001 → `VALIDATION`); in the browser 1200 typed characters left 1000.
- [x] Last time's note is visible when logging the same exercise in the next session. — `session-set-logging.test.tsx` "shows last time's note, then the date and a link to that session" ("Last note Seat 4" visible without opening the line); in the browser "*Last note* Seat 4" under "Last time …" (phones and each desktop column).
- [ ] Concurrent edits: the last save wins and the other user sees the update (after E08-T07). — **last save wins** (server upsert; this device's saves go one at a time): `TestAnyMemberSavesAParticipantsNoteAndTheLastSaveWins`, "sends a newer note only after the one being saved, so the newest wins", "shows the reloaded note once its own save is in, the last save winning"; a reload never replaces what is being typed ("keeps what is being typed when the page reloads with someone else's note"). **Seeing it live** is E08-T07's (today: on the next reload).

**Depends on:** E08-T01, E08-T04

**Done (E08-T06):**
- **Built as.** Endpoint **`PUT /actions/session-exercises/{id}/notes/{participant}`** `{note}` (handler `sessions.SaveNote`, action T01's `SaveSessionExerciseNote`): trims; blank deletes and answers `null`, else the note as the page has it (`actions.NewSessionLogNote`); over 1000 characters → `VALIDATION`, a missing `note` field → `VALIDATION` (never a delete by accident), participant not a member → `CONFLICT`, removed exercise → `NOT_FOUND`, locked → `LOCKED`. The page's **`SessionLogNote.updatedBy` is now `{id, displayName, avatarUrl}`** (was an id string; one more parallel query in `ViewSessionLog` for the notes' editors, who may have left the session; `null` once the user is gone). Client: `saveNote()` (`note-actions.ts`, zod `noteBodySchema` / `savedNoteSchema`) → **`useNoteLog`** (`components/use-note-log.ts`: this device's saves over the `loggedExercises` prop like `useSetLog`, the open field) → **`ParticipantNote`** (the line, under the sets in `ParticipantSetLog`) and **`NoteEditor`** (the Textarea) ← **`useNoteItems`** (**Add note** / **Edit note** in `SessionExerciseMenu.loggingItems`, after Copy all). `LastAttemptLine` shows "*Last note* Seat 4" in its summary. Shared `reloadLoggedExercises()` (`reload-logged-exercises.ts`) for both hooks.
- **Leaving the page.** Every note save is a `fetch` with **`keepalive: true`** (`requestJson`'s new `isKeptAlive`): it carries the session cookie and `X-XSRF-TOKEN` like any other request, so the CSRF check passes (`navigator.sendBeacon` can't send that header). The field saves what is unsaved on unmount (Done, Esc, card closed, another participant, an Inertia visit), on `pagehide` and on `visibilitychange` to hidden; a save made as the page hides doesn't wait behind one still under way. After the page is gone, nothing reloads.
- **Decisions.**
  - **One save at a time per note**: while one is under way the newest text waits and goes after it (texts typed in between are skipped), so an older save can't overwrite a newer one; between people the server's upsert means the last save wins. A reload never replaces the open field's text; the line shows this device's save until a reload after it lands, then the server's (possibly someone's later note).
  - **The field stays open until Done / Esc** (or the card / participant changes): blur saves but doesn't close it, so the "Saved" status is seen. "Saving…" / "Saved" show once this field sent something; "Not saved." with **Retry** (and a toast) when a save fails; an out-of-date refusal (locked, cancelled, removed) says so and reloads, as sets do.
  - **Counter**: from 800 characters, "812 / 1000" in foreground 14 px tabular (the field's description), terracotta at 1000; the field's `maxLength` and a slice keep it at 1000 (UTF-16 units: never more than the server's 1000 characters).
  - **The line**: muted 14 px "*Note* Seat 4", one line (truncated) as a 44 px button "Edit Rūta's note: Seat 4"; the 26 px avatar of whoever saved it last when that isn't the participant ("Saved by Jonas." for screen readers). Read-only sessions show the whole note as text.
  - **Menu**: **Add note** (no note) / **Edit note**, `NotebookPen`; "Add note: Jonas" with several participants (phones: the chosen one; desktop: one per column). Choosing it opens the card. `SessionMenuItem.shouldSkipFocusReturn` (new) runs the item once the menu has closed and keeps focus off ⋯, so the field gets it.
  - **Last note** sits in `LastAttemptLine`'s summary (one line, all of it once opened), not in the details any more; the "Note: …" detail is gone.
- **Deviations:** no mock-up draws notes; the design follows "Last time" (italic label, muted 14 px). The field has a ghost **Done** (the epic names none). No migration (next free prefix still `2026_12_18_000004_`).
- **Not verified:** real phones (iOS Safari's `pagehide` / keepalive when the app is swiped away; checked in Chromium only), a lost connection while leaving (a failed kept-alive save is lost with the page), screen readers beyond accessible names and descriptions.

**Hand-offs from E08-T06:**
- **T07 (realtime):** on a note event reload `loggedExercises` (the same `reloadLoggedExercises`); the open `NoteEditor` keeps its own text, and `useNoteLog`'s change for that note gives way when its own reload lands, so an echo of this device's save changes nothing visible. Notes have no client id: an echo is "the same note" by `(session exercise, participant)` with this device's text. "The other user sees the update": the line shows the reloaded note; an open field on the other phone keeps its text (last save wins when it saves).
- **T08 (PR):** nothing here; `ParticipantNote` sits between the sets and Add set row in `ParticipantSetLog`.

### E08-T07 · Realtime sync between participants — `M`
**Why:** Buddies often log on their own phones; everyone should see the same session without refreshing.

**Scope**
- Supabase Realtime channel per session (`session:{id}`) listening to inserts/updates/deletes on `session_exercises`, `session_sets`, `session_exercise_notes`, `session_participants` and the session row, filtered by `session_id`.
- Merge events into the TanStack Query cache; ignore echoes of the user's own optimistic changes (match by client-generated id).
- Show a small avatar on sets recorded by someone else.
- Presence: avatars of participants currently viewing the session.
- Reconnect handling: on reconnect or tab focus, refetch the session.
- Connection indicator only when offline ("Offline – changes will sync").

**Out of scope:** Full offline mode with a queue (post-MVP).

**Acceptance criteria**
- [ ] A set logged on phone A appears on phone B within 2 seconds.
- [ ] No duplicate sets appear on the phone that logged them.
- [ ] Exercise reorders, new exercises and status changes (e.g. completed) also sync.
- [ ] After turning flight mode on and off, the session refreshes and shows all changes.
- [ ] Users who aren't members receive no events (RLS on realtime verified).
- [ ] e2e test with two browser contexts.

**Depends on:** E08-T04

### E08-T08 · Personal record highlight — `S`
**Why:** A small celebration of a new best motivates users, without making the UI loud.

**Scope**
- When a set is logged, compare it to the participant's previous best for that exercise (from sessions before this one): **weight PR** (heaviest weight at ≥ 1 rep) and **e1RM PR** (Epley).
- Show a small muted-ochre "PR" chip on the set and a short toast "New personal record: 62,5 kg".
- Uses the shared metrics library (E09-T01); previous bests prefetched with the last attempt.
- First-ever attempt is not a PR.

**Out of scope:** PR history page (part of E09-T03).

**Acceptance criteria**
- [ ] Logging a heavier weight than ever before shows the PR chip and toast once.
- [ ] Editing the set down below the record removes the chip.
- [ ] Bodyweight (0 kg) exercises use reps PR instead of weight.
- [ ] Results match E09 dashboards for the same data (shared tests).
- [ ] No bright colors or large animations (design review).

**Depends on:** E08-T04, E09-T01
