# E06 · Exercise Catalog

**Goal:** A shared catalog of exercises (name, description, machine, tags) that is fast to search and easy to extend from inside a session.
**Milestone:** M2 · Train together
**Depends on:** E04, E02-T04

---

### E06-T01 · Catalog schema & seed — `M`
**Why:** Exercises, machines and tags are the building blocks of every logged set; they need a clean, duplicate-free structure and useful starting content.

**Scope**
- Migrations for `machines`, `exercises`, `tags`, `exercise_tags` plus `exercise_translations` / `machine_translations` (decision Q2) — see [data-model.md](../data-model.md).
- `name_normalized` generated columns using `lower(f_unaccent(trim(name)))`.
- Uniqueness: machine `name_normalized`; exercise `(name_normalized, coalesce(machine_id, '00000000-…'))` (same name allowed on different machines, e.g. "Row" on Cable vs Machine).
- Trigram GIN indexes on `name_normalized` for exercises, machines and translation names.
- RLS: all signed-in users can read; insert with `created_by = uid()`; update/delete only own rows; exercises in use (referenced by `session_exercises`) cannot be deleted, only edited.
- Tags are seed-only (users can attach existing tags, not create new ones in MVP) — categories `muscle_group`, `movement`, `equipment`.
- Seed: ~40 tags (EN + LT), ~30 machines/equipment, ~60 common exercises with machine, description and tags, in EN and LT.

**Out of scope:** UI; user-created tags.

**Acceptance criteria**
- [x] `db:reset` creates all tables and seed data; running the seed twice creates no duplicates. — `go run . migrate:fresh --seed` builds every table and seeds 41 tags, 33 machines, 71 exercises (and the sample users); `TestSeedingTheCatalogTwiceAddsNothing` (`tests/feature/catalog_test.go`) seeds twice and compares every catalog table's count; `db:seed catalog` run twice by hand left counts and `updated_at` unchanged.
- [x] Inserting "bench press" when "Bench Press" exists on the same machine fails with a unique violation; on a different machine it succeeds. — `TestTheDatabaseRejectsADuplicateExerciseName` (raw insert → unique violation), `TestTheSameExerciseNameIsUniquePerMachine` (same machine → `ErrDuplicateExercise`, other machine → created), `TestExerciseNamesIgnoreAccentsCaseAndSpacing` ("  ukininko   EJIMAS " duplicates "Ūkininko ėjimas" without a machine; the same name on a machine is fine), `TestMachineNamesAreUnique`.
- [x] RLS tests: user B cannot update or delete user A's exercise or machine; anyone signed in can read all. — `TestOnlyTheCreatorChangesAnExercise`, `TestOnlyTheCreatorChangesAMachine` (B → `ErrNotCatalogOwner`, row unchanged; A updates and deletes), `TestNobodyChangesSeededEntries`, `TestEveryoneReadsTheWholeCatalog` (another user's exercise with its machine; a seeded one with tags and EN + LT). Rules live in `actions/catalog.go` (no RLS after the Laravel Go port; see Done note).
- [x] Deleting an exercise that is used in a session fails. — `TestAnExerciseUsedInASessionCannotBeDeleted`: with a stand-in for `session_exercises` (E08-T01) that references the exercise `on delete restrict`, `DeleteExercise` → `ErrExerciseInUse` and the exercise stays editable. Also `TestAMachineThatExercisesUseCannotBeDeleted` (`ErrMachineInUse`).
- [x] Every seeded exercise has at least one tag and both EN and LT names. — `TestEverySeededEntryHasTagsAndBothLanguages` (also EN + LT descriptions, machine names and tag labels), `TestTheSeedHasTheEntriesLaterTasksRelyOn` ("Spaudimas gulint", "Bench press", "Smith machine", "Hanteliai" / "Dumbbells", the auto-tagging slugs).

**Done (E06-T01):**
- **Built as** Laravel Go (the epic predates the port, PR #45): Postgres constraints plus authorization in Go actions instead of Supabase RLS; `uid()` is the signed-in user's `bigint` id; `db:reset` is `go run . migrate:fresh --seed`.
- **Migration** `2026_12_16_000000_create_catalog_tables` (each table guarded with `schema.HasTable`, indexes `if not exists`): `machines`, `machine_translations`, `exercises`, `exercise_translations`, `tags`, `exercise_tags` as in [data-model.md](../data-model.md#exercise-catalog). Generated `name_normalized = lower(f_unaccent(btrim(name)))` on machines, exercises and both translation tables, each with a GIN trigram index; unique machine name; unique exercise `(name_normalized, coalesce(machine_id, '00000000-…'))`; `exercises.machine_id` `on delete restrict`; `created_by` `on delete set null`. The migration helpers `createTableIfMissing` / `execAll` are in `database/migrations/migrations.go` (the user-search migration reuses `execAll`; same statements).
- **Models** `models/machine.go` (`Machine`, `IsOwnedBy`), `models/exercise.go` (`Exercise` with `Machine` and `Tags` relations, `IsOwnedBy`), `models/tag.go` (`Tag`, `TagCategory`, `TagSource`, `ExerciseTag` with the `exercise_tags` join row). `name_normalized` isn't a model field (generated; models write every field).
- **Actions** `actions/catalog.go`: `CreateMachine`, `RenameMachine`, `DeleteMachine`, `CreateExercise`, `UpdateExercise`, `DeleteExercise`, `FindExercise`, with errors `ErrMachineNotFound`, `ErrExerciseNotFound`, `ErrNotCatalogOwner`, `ErrDuplicateMachine`, `ErrDuplicateExercise`, `ErrMachineInUse`, `ErrExerciseInUse`. Names are stored canonical (trimmed, single spaces); writes run in a transaction (a savepoint inside a caller's), so a unique or foreign key violation is returned as the error above.
- **Seed** `database/seeders/catalog.json` (tags, machines, exercises in EN + LT; machine/exercise `key`s, tag `slug`s) and the `catalog` seeder (`catalog.go`): fixed v5 ids from the keys, insert-or-ignore then update of still-seeded rows (only when something changed), upserted translations, synced tags (`source = manual`). A name a user's own row already holds is skipped with a log warning. Listed before `database` in `seeders.All`; deploys run `./app db:seed catalog --force` after migrating (`docker-compose.yml`, CI's Docker smoke test, [deployment.md](../deployment.md#catalog-seed)).
- **Decisions / deviations.** No HTTP endpoints or UI: the scope has none, and the endpoints come with the tasks that call them (T02 search, T04 form, T06 machines, T07 library), so "signed in" is enforced there by `auth.Authenticate` on `/actions/…`. "RLS" = the actions' owner checks (`ErrNotCatalogOwner` → `FORBIDDEN`; the catalog is public to signed-in users, so there's nothing to hide behind `NOT_FOUND`). Seeded rows can't be changed by anyone. "Used in a session" is enforced by the database: E08-T01 must create `session_exercises.exercise_id` with `on delete restrict` (noted there); until then the test uses a stand-in table. Tag slugs are snake_case (`lower_back`, `rear_delts`) so they can be TS enum values in T05; the `custom` tag category and the `exercises.search_vector` column from data-model.md were dropped (no user tags in MVP; T02 searches names and translations, full text is out of scope). Timestamps are `timestamp` (UTC) like the other tables, not `timestamptz`. Machines got `updated_at` (T06 renames them). Seeded tags count as `manual`. Seeded "Bench press" exists on the barbell and the Smith machine, "Seated row" on the cable and row machines, "Squat", "Lateral raise" and "Crunch" twice too, to exercise the per-machine uniqueness.

**Already in place (E06-T01) for later tasks:**
- **T02 (search):** query `exercises.name_normalized` and `exercise_translations.name_normalized` with `lower(f_unaccent(btrim(?)))` on the input (trigram `%` / `similarity()`, prefix `like`); join `machines` + `machine_translations` for the machine name and `exercise_tags` + `tags` for tags. Seeded "Spaudimas gulint" / "Bench press" exist. `recent_exercises` needs E08's `session_exercises`.
- **T03 (picker):** "popular seeded exercises" for new users = exercises with `created_by is null`; pick a fixed list or order by name.
- **T04 (form):** `actions.CreateExercise` / `UpdateExercise` (`ExerciseFields{Name, Description, MachineID}`) and their errors; add the `/actions/exercises` endpoints with validation (name 2–80, description ≤ 500), map `ErrDuplicateExercise` → `CONFLICT`, `ErrNotCatalogOwner` → `FORBIDDEN`, `ErrMachineNotFound` → `VALIDATION`. Tags: write `exercise_tags` with `model.SyncWith` on the `tags` relation, `source` in the join values (`models.TagSourceAuto` / `TagSourceManual`; untested with uuid keys yet). Edit permission = `exercise.IsOwnedBy(user.ID)`.
- **T05 (auto-tagging):** tag slugs, categories and labels are in `database/seeders/catalog.json` (also the fixture for the "90% of seeded exercises" test: each exercise's `en.name`, `lt.name`, `machine` and hand-picked `tags`). Slugs include `chest`, `push`, `legs`, `quads`, `back`, `pull`, `biceps`, `triceps`, `dumbbell`, `barbell`, `cable`.
- **T06 (machines):** `actions.CreateMachine` / `RenameMachine` / `DeleteMachine`; `ErrDuplicateMachine` on a normalized-name clash, so "smith machine" → look up the existing row by `name_normalized` and select it. "Smith machine" and "Hanteliai / Dumbbells" are seeded (`machine_translations`).
- **T07 (library):** `actions.FindExercise` (machine, tags with `source`, translations); "Gym Tracker" when `createdBy` is `null`; `DeleteExercise` → `ErrExerciseInUse` for "Can't delete: used in sessions" once E08-T01 adds the restrict FK.

**Depends on:** E04-T03

### E06-T02 · Exercise search RPC — `S`
**Why:** The exercise picker is used in every session; search must be fast, forgiving of typos and accents, and work in both languages.

**Scope**
- `search_exercises(query text, limit int default 20)` SQL function returning `id, name, display_name (for locale), machine_name, tags[], score`.
- Ranking order: exact normalized match → prefix match → trigram similarity (≥ 0.3) → description contains query. Ties: exercises the caller used most recently, then alphabetically.
- Searches original names and translations; accent- and case-insensitive.
- `recent_exercises(limit int default 8)`: the caller's most recently logged exercises.
- Query length < 2 returns an empty result (UI shows recents instead).

**Out of scope:** Full-text search on long descriptions.

**Acceptance criteria**
- [x] "spaud" finds "Spaudimas gulint"; "bench" finds "Bench press"; "benhc" (typo) still finds "Bench press". — `TestSearchFindsExercisesInBothLanguages` (also "spaudimas gul" in EN shows "Bench press", "bench pr" in LT shows "Spaudimas gulint"), `TestSearchForgivesTyposCaseAndAccents` ("benhc", "KRUTINES" → "Krūtinės spaudimas", "  virsutine   trauka ", "Šquat") in `tests/feature/exercise_search_test.go`.
- [x] An exact match is always ranked first. — `TestAnExactMatchIsAlwaysFirst` ("squat", "Dip", "SPAUDIMAS GULINT", "pull-up", "Hack squat": the first result is the exact one and every exact match precedes every other result, even with "Front squat" used more recently), `TestSearchRanksExactThenPrefixThenTrigramThenDescription` (Kettle → Kettlebell halo → Heavy kettle carry → Ketle hold → a description match, strictly decreasing scores, `isExactMatch` only on the first).
- [x] Results include machine name and tags, so no extra request is needed per result. — `TestSearchResultsCarryTheMachineAndTags` (machine name and tag labels in the request's locale, original `name` next to `displayName`), `TestSearchFindsUserExercisesUnderTheirOwnName`; recents carry the same summary.
- [x] p95 under 100 ms with 10 000 exercises (seeded load test with `EXPLAIN ANALYZE` in the PR). — `TestExerciseSearchIsFastWithTenThousandExercises` seeds 10 000 exercises with descriptions and LT names (plus the catalog) and runs 200 searches (typos, prefixes, LT, accents, a common word, a description-only word, 2-letter queries): p95 ≈ 11 ms, max ≈ 14 ms locally (PostgreSQL 16); it fails above 100 ms. `EXPLAIN ANALYZE` of the slowest kinds of query is in the body of [PR #47](https://github.com/vilmis04/gym-tracker/pull/47) (7–15 ms execution, ~4 ms planning).
- [x] `recent_exercises` returns only the caller's exercises, newest first, without duplicates. — `TestRecentExercisesAreTheCallersNewestFirstWithoutDuplicates` (with a stand-in behind the `exercise_usage` view: Squat used three times and Deadlift once → Squat, Deadlift; another user's use isn't listed), `TestNobodyHasRecentExercisesBeforeSessionsAreLogged` (today's empty view), `TestEqualScoresRankRecentlyUsedThenAlphabetically` for the tie-break.

**Done (E06-T02):**
- **Built as** Go actions with SQL (`actions/exercise_search.go`: `SearchExercises`, `RecentExercises`) behind two signed-in JSON endpoints, not Postgres functions: the "RPC" of the epic is `GET /actions/exercises/search?q=&locale=&limit=` and `GET /actions/exercises/recent?locale=&limit=` (`handlers/exercises`, `support/result`; guests get `401`). "The caller" is the signed-in user; `display_name` is for `?locale=` (`lt` | `en`, else the request's language). Limits: search 20, recents 8 by default, at most 50 (`?limit=` outside 1–50 falls back to the default, as `r.QueryInto` drops invalid parameters). Client: `searchExercises()` / `fetchRecentExercises()` in `resources/js/features/exercises/search-exercises.ts` with zod schemas in `schemas.ts`; the server's minimum query length (2) is mirrored by `EXERCISE_SEARCH_MIN_QUERY_LENGTH` (shorter queries aren't sent).
- **Result** (`actions.ExerciseMatch`): `id`, `name` (as created), `displayName` (translation for the locale, else `name`), `machineId`, `machineName` (translated), `tags: [{slug, label}]` (label in the locale; ordered by category, slug), `score`, `isExactMatch`. Recents (`actions.ExerciseSummary`) are the same without `score` / `isExactMatch`.
- **Ranking.** The query is canonicalized like names (trimmed, single spaces) and normalized in SQL with `lower(f_unaccent(…))`, then matched against every `name_normalized` of the exercise and its translations (EN and LT, whatever the locale). Scores: exact name **4**; the name starts with the query **3.5**; a word of the name does (`% query%`) **3**; trigram **2 + mean(word_similarity, similarity)** (< 3) for names whose closest word has `word_similarity ≥ 0.3` (`<%` with `pg_trgm.word_similarity_threshold = 0.3`, set for the query's transaction only); the description (or a translation's) contains the query **1**. An exercise scores its best name. Ties: most recent use by the caller, then the display name (normalized), then the machine name, then id.
- **Decisions / deviations.** Word prefixes count as prefix matches but rank below a name prefix ("row" → "Rowing", then "Seated row"). Plain `similarity()` would miss the epic's own typo ("benhc" vs "bench press" is 0.2), so the 0.3 threshold applies to `word_similarity` (0.5 there) and the score averages both. Trigram and description matching need ≥ 3 characters: two letters share a trigram with every word starting with the first one, and a 2-letter infix is in almost every description. A tier is only computed when the tiers above found fewer exercises than the page holds (none of its rows could reach the page otherwise), which keeps common words and description-wide words fast. The description match is a trigram-indexed `like '%query%'`, not full-text search (out of scope).
- **Migration** `2026_12_16_000001_add_exercise_search`: stored generated `description_normalized = lower(f_unaccent(btrim(description)))` on `exercises` and `exercise_translations` with GIN trigram indexes (an expression index made every matching row unaccent its description again on recheck: 50–90 ms for a word in every description); the view **`exercise_usage(user_id bigint, exercise_id uuid, used_at timestamp)`**, empty until E08-T01 replaces it with logged sets (created only when missing, so a re-run never overwrites E08's). Searches and recents aggregate it (`max(used_at)` per exercise), so it may have one row per use.
- **Recently used / "used most recently"** depend on logged sets (E08-T01): until then every user's recents are empty and the tie-break falls through to alphabetical, with no branch in the code. Tests put a stand-in table behind the view in the test's transaction. Handoff note in E08-T01.

**Already in place (E06-T02) for later tasks:**
- **T03 (picker):** `searchExercises(query, { locale, limit?, signal? })` → `ExerciseMatch[]` and `fetchRecentExercises({ locale, limit?, signal? })` → `ExerciseSummary[]` (`resources/js/features/exercises/search-exercises.ts`, types in `exercises.types.ts`); both throw on failure, like `searchUsers()`. Pass `useLocale()`; abort stale requests with `signal` and debounce typing. Below `EXERCISE_SEARCH_MIN_QUERY_LENGTH` (2) `searchExercises` returns `[]` without a request: show recents. "Create '{query}'" ⇔ no result has `isExactMatch` (it compares every language's name). Bold match: `findMatchRanges(displayName, normalizeSearchText(query))` (`lib/utils/normalize-search-text`); a result may match through its other language's name or a typo, so some results have no range. Recents are empty for everyone until E08: the "popular seeded exercises" fallback (exercises with `createdBy` null) needs its own endpoint or a recents fallback, T03's call.
- **T04 (form):** the duplicate check can search the name and look for `isExactMatch` with the same `machineId`; the server's `ErrDuplicateExercise` stays the authority.
- **T05 (auto-tagging):** results carry tag slugs (snake_case, `TAG_SLUG_REGEX` in `features/exercises/schemas.ts`); move the tag slug schema to `lib/tags` when T05 adds `TagSlug`.
- **T06 (machines):** reuse the ranking: `machines.name_normalized` / `machine_translations.name_normalized` are trigram-indexed the same way; copy the tiers of `searchExercisesSQL` (exact 4, prefix 3.5, word prefix 3, `<%` trigram, gated tiers, `set_config` of the threshold in a transaction) without descriptions, and consider extracting the shared parts when there are two.
- **T07 (library):** `ExerciseSummary` (`exerciseSummaryColumns` / `exerciseSummaryJoins` / `exerciseTagsColumn` in `actions/exercise_search.go`) is the list row to reuse; search there can call `SearchExercises` (limit ≤ 50) but pagination and tag/machine filters need their own query (keyset on the ranking keys or offset). "Only exercises I've done" = `exists (select 1 from exercise_usage where user_id = ? and exercise_id = exercises.id)`.
- **Next migration prefix:** `2026_12_16_000002_`.

**Depends on:** E06-T01

### E06-T03 · Exercise picker (autocomplete) — `M`
**Why:** This is the main way users add exercises to a session: a searchable dropdown with suggestions and a button to create a new exercise when nothing is found.

**Scope**
- `ExercisePicker` built on the Combobox (E02-T04), backed by `search_exercises` and `recent_exercises`.
- Before typing: section "Recently used" (up to 8). While typing: ranked results.
- Shown as a bottom sheet on mobile. Each result: exercise name (bold match) and machine name (muted). Tags are not shown in results, to keep the list easy to scan.
- When there's no exact normalized match: footer button **"+ Create '{query}'"**, which opens the create form (E06-T04) with the name pre-filled.
- Props: `onSelect(exercise)`, `excludeIds` (already in the session; shown as "Already added" and selectable to jump to it).

**Out of scope:** The create form itself (E06-T04).

**Acceptance criteria**
- [x] Opening the picker without typing shows the user's recent exercises (or popular seeded ones for new users). — `GET /actions/exercises/suggestions` (`actions.SuggestExercises`): `TestUsersWhoLoggedExercisesAreSuggestedTheirRecentOnes` (recent, newest first, a user's own exercise included; another user who logged nothing gets popular ones), `TestNewUsersAreSuggestedPopularSeededExercises` (the curated order in EN and LT, never a user's exercise of the same name, `?limit=`). UI: `exercise-picker.test.tsx` "lists recent exercises under “Recently used”…", "lists popular exercises for a user with no recent ones…", "loads the suggestions again each time it opens"; checked in the browser on `/dev/ui`.
- [x] Typing shows ranked results within 300 ms of the last keystroke on a normal connection. — The search runs 200 ms after the last keystroke (`SEARCH_DEBOUNCE_MS`; "searches from two characters, 200 ms after the last keystroke…" asserts nothing at 199 ms and the request at 200 ms), stale requests are aborted, and the server answers in ~2–6 ms locally (p95 ≈ 11 ms with 10 000 exercises, E06-T02), leaving ~90 ms for the network. Not measured on a real phone connection.
- [x] "Create '{query}'" appears only when no exact normalized match exists, and opens the form with the name pre-filled. — The Combobox's new `isExactMatch` prop takes the server's `isExactMatch` (every language's name): "offers no Create when a result's name in any language equals the query" ("spaudimas gulint" → English "Bench press"), "offers Create while no result is an exact match and passes the trimmed query" (`onCreate("bench")`), Combobox "asks isExactMatch…" and "heads the initial items, keeps them for queries too short to search…" (no create under 2 characters). The form itself is E06-T04: `onCreate(name)` is the hook it plugs into (the `/dev/ui` demo shows a toast).
- [x] Exercises already in the session are marked "Already added". — `excludeIds`: "marks exercises already in the session and still selects them" (badge, accessible name, `onSelect(exercise, { isAlreadyAdded: true })`); browser check with the `/dev/ui` stand-in session list (EN, LT "Jau pridėtas").
- [x] Fully usable by keyboard and on a 360 px phone screen. — The Combobox's ARIA combobox pattern (↑ / ↓ / Home / End / Enter / Esc, `aria-activedescendant`, focus back to the trigger; "opens from a custom trigger and returns focus to it"); Playwright on `/dev/ui` with the keyboard only (Enter opens, Enter picks, focus on the trigger, Enter reopens) and screenshots at 360 px (LT light and dark: long Lithuanian names wrap) and 390 px: no horizontal scroll, no console errors.

**Done (E06-T03):**
- **Built as** `ExercisePicker` (`resources/js/features/exercises/components/exercise-picker.tsx`, types in `exercise-picker.types.ts`) on the Combobox: props `onSelect(exercise, { isAlreadyAdded })`, `onCreate(name)`, `excludeIds`, optional `trigger` (the owner's button), `disabled` / `className` (default trigger). The label "Add exercise" titles the phone sheet. Rows: `displayName` with the bold match, `machineName` muted, "Already added" badge; no tags.
- **Suggestions (the "popular seeded" fallback, decided here):** one endpoint, `GET /actions/exercises/suggestions?locale=&limit=` → `{ source: "recent" | "popular", exercises: ExerciseSummary[] }` (`actions.SuggestExercises`, `handlers/exercises.Suggestions`): the user's recent exercises, else seeded exercises with `exercises.popular_rank` in rank order. The rank comes from a curated, ordered `popular` list of 12 exercise keys at the top of `catalog.json` (the big compound lifts first: bench press, squat, deadlift, lat pulldown, overhead press, leg press, seated row, dumbbell curl, triceps pushdown, pull-up, Romanian deadlift, lateral raise), written by the catalog seeder (an unknown key fails the seed; rows dropped from the list get `null` again). Migration `2026_12_16_000002_add_exercise_popular_rank` (nullable `smallint`, partial index; idempotent, backwards compatible). One request instead of recent-then-popular, and the source picks the heading ("Recently used" / "Popular exercises"). Until E08 every user gets the popular list. The client's `fetchRecentExercises()` was replaced by `fetchExerciseSuggestions()` (no other caller); the `/recent` endpoint stays for later screens.
- **Loading:** suggestions load when the picker mounts and again on each opening (`useExerciseSuggestions`, `onOpenChange`), keeping the last list meanwhile; a failure leaves the list empty without an error (typing still works). Search: `searchExercises(query, { locale, signal })` through the Combobox's debounce/abort.
- **Combobox (generic, tested):** new `initialItemsHeading`, `minQueryLength` (the picker passes `EXERCISE_SEARCH_MIN_QUERY_LENGTH`, so one character keeps the suggestions instead of "No results" and "Create “a”"), `isExactMatch(item, normalizedQuery)`, `onOpenChange`, and `trigger` (single mode). Documented in [design-system.md](../design-system.md#combobox-e02-t04).
- **Not mounted in the app yet:** no session page exists (E07/E08 aren't built). It is previewed on `/dev/ui` (live endpoints; sign in with `/dev/sign-in` locally) with the default trigger and with an **Add exercise** button, and a stand-in session list for `excludeIds`. E08-T02 mounts it on the session page (handoff note there).
- **Design:** the canvas's "Add exercise" artboard was read; deviation: full-height sheet on phones (the Combobox's, for the on-screen keyboard) instead of the mock-up's 620 px bottom sheet with a handle; the 13 px machine line snapped to 14 px. See [design-system.md](../design-system.md#exercise-picker-e06-t03).

**Already in place (E06-T03) for later tasks:**
- **T04 (form):** wire `onCreate(name)` to open the create form (full screen on phones, dialog on desktop) with `name` pre-filled (trimmed; canonicalize spaces on save as `CreateExercise` does). The picker closes on Create; after saving, call the same handler as `onSelect` with the new exercise (an `ExerciseSummary`-shaped object: `id, name, displayName, machineId, machineName, tags`) so it is added to the session; the back arrow can reopen the picker (it starts with an empty query). The suggestions refresh on the next opening, so the new exercise shows up in search at once (no client cache to invalidate). The duplicate check can call `searchExercises(name, …)` and look for `isExactMatch` with the same `machineId`.
- **T05 (auto-tagging):** the picker deliberately shows no tags; nothing to change there. Results still carry `tags[{slug,label}]` if a later screen wants them.
- **T06 (machines):** build `MachinePicker` on the same Combobox: `onSearch` → a machine search endpoint, `minQueryLength` if the server has a minimum, `isExactMatch` from the server if it matches translations (else the default label comparison is enough), `allowCreate` + `onCreate` → create in one tap, then select it via `value`/`onChange` (single mode holds a value, unlike the exercise picker). `initialItemsHeading` is there for "Recently used" machines if wanted. Copy `ExercisePicker`'s structure (`exercise-picker.tsx`, `use-exercise-suggestions.ts`).
- **T07 (library):** `ExerciseSummary` rows and `searchExercises()` are shared; the library's search field is a plain input with its own paginated query, not the Combobox. `/actions/exercises/recent` is still available (`RecentExercises`); "popular" exercises are `popular_rank is not null and created_by is null`.
- **E08 (session page):** see E08-T02's note.
- **Next migration prefix:** `2026_12_16_000003_`.

**Depends on:** E06-T02, E02-T04

### E06-T04 · Create / edit exercise form — `M`
**Why:** When an exercise isn't in the catalog, users must be able to add it in a few seconds without leaving the session.

**Scope**
- Form as a full screen opened from the picker (mobile) / dialog (desktop), with fields:
  - **Name** (required, 2–80 chars), pre-filled from the search
  - **Machine** (optional; Combobox with create-new, E06-T06)
  - **Tags** (optional): auto-suggested tags (E06-T05) shown as removable chips under "Tags · suggested from the name", plus a **+ Tag** chip to add more; they update as name/machine change until the user edits tags manually.
  - **Description** (optional, ≤ 500 chars), collapsed behind "Add description".
- Primary button **Create and add to session** (when opened from a session); back arrow returns to the search.
- Zod schema shared between client and Server Action.
- Duplicate check before submit (debounced) and on save: "This exercise already exists" with **Use existing**.
- After creating from the picker, the new exercise is selected and the user returns to the session.
- Edit mode for exercises the user created (same form). Non-owners see read-only details.

**Out of scope:** Images/videos; deleting exercises (only unused own exercises can be deleted, from the library page).

**Acceptance criteria**
- [ ] Creating an exercise from the picker takes the user back to the session with the new exercise added.
- [ ] An empty or 1-character name shows a translated validation error and nothing is saved.
- [ ] Entering an existing name (any case or accents) on the same machine shows the duplicate message with a working **Use existing**.
- [ ] Suggested tags appear for names like "Bench press" and can be removed before saving.
- [ ] Only the creator sees the Edit action; others can view but not edit.
- [ ] Saved data shows correctly in the picker and library right away.

**Depends on:** E06-T03, E06-T05

### E06-T05 · Rule-based auto-tagging — `S`
**Why:** Tags make search and dashboards (per muscle group) useful, but users rarely add them by hand; auto-suggestions fill the gap.

**Scope**
- `lib/tags/autoTag(name: string, machineName?: string): TagSlug[]` — pure function.
- Rule dictionary (`lib/tags/rules.ts`) of keyword stems in EN and LT → tag slugs, e.g.:
  - `bench|chest|fly|krūtin|spaudimas gulint` → `chest`, `push`
  - `squat|leg press|pritūp|kojų` → `legs`, `quads`
  - `row|pull|lat|trauk` → `back`, `pull`
  - `curl|bicep|bicepsas` → `biceps`; `tricep|dip|pushdown` → `triceps`
  - Machine-based: `dumbbell|hantel` → `dumbbell`; `barbell|štang` → `barbell`; `cable|lyn` → `cable`
- Accent-insensitive, word-boundary-aware matching; returns unique slugs, max 5.
- Saved with `source = 'auto'`; tags the user adds are `source = 'manual'`.
- Tags the user removed are remembered on the form so they aren't re-added during the same edit.

**Out of scope:** AI tagging (post-MVP, Q10).

**Acceptance criteria**
- [x] Fixture test: at least 90% of seeded exercises get at least one correct tag, and none get a clearly wrong muscle group. — `auto-tag.test.ts` runs `autoTag()` on every seeded exercise in EN and in LT, each with its machine's name in that language (142 cases from `database/seeders/catalog.json`, validated with zod): "gives at least 90% of the seeded exercises a correct tag" (correct = an auto tag among the hand-picked tags; today 142 / 142, and the test lists any that lose it) and "never gives a seeded exercise a muscle group it doesn't train" ("clearly wrong" = an auto tag of category `muscle_group` that isn't among the hand-picked tags; 0 today, stricter than "clearly").
- [x] "Spaudimas gulint" and "Bench press" both produce `chest` and `push`. — "tags bench press as chest and push in both languages".
- [x] "Squash" does not produce `legs` (word boundaries respected). — "matches whole words and stems only from a word's start" ("Squash" → nothing, "Lateral raise" → no `lats`, "Lat pulldown" → `lats`, "Atitraukimas" → no `back` though it contains "trauk").
- [x] Function runs on both client (live suggestions) and server, with no network calls. — Pure TypeScript with no imports but `normalizeSearchText()` and the rules; the test file runs in Vitest's **Node** environment (no DOM) with `fetch` stubbed and asserted unused after every test. The Go server doesn't run it (see Done note): the browser computes suggestions and the server validates what it saves.
- [x] Adding a keyword rule requires only editing `rules.ts` (documented in the file). — The header of `resources/js/lib/tags/rules.ts` documents the syntax, matching and ordering; "AUTO_TAG_RULES have keywords that are words or stems" and "only use the seeded tags" catch malformed rules, and the fixture tests catch rules that mis-tag the seed.

**Done (E06-T05):**
- **Built as** `autoTag({ name, machineName })` → `TagSlug[]` in `resources/js/lib/tags/auto-tag.ts` with the dictionary `AUTO_TAG_RULES` in `rules.ts`; `TagSlug` (`tag-slug.ts`, all 41 seeded slugs, keys SCREAMING_SNAKE) and `TagSource` (`tag-source.ts`, `auto` | `manual`) enums; types in `tags.types.ts`. The tag slug zod schema moved from `features/exercises/schemas.ts` to `lib/tags/schemas.ts` (`tagSlugSchema`, still the snake_case regex, so a tag seeded later doesn't break responses).
- **Matching.** Name and machine name go through `normalizeSearchText()` (reused: trim, lowercase, no accents) and are split into words on anything but letters and digits. A keyword matches whole words; a word ending in `*` is a stem (matches words starting with it, for plurals and Lithuanian endings); multi-word keywords match consecutive words ("spaudim* gulint"). A rule applies when a keyword matches and none of its `except` keywords does. Muscle and movement rules read only the exercise's name; equipment and cardio rules (`shouldMatchMachineName`) read the machine's name too, since a machine name says little about muscles ("Pull-up bar" under "Hanging leg raise", "Pec deck" under "Reverse fly"). Unique slugs, at most `AUTO_TAG_LIMIT` (5), in rule order (muscle groups first, equipment last).
- **Rules.** The epic's examples, adjusted where the fixture showed them wrong: `bench` alone would tag "Bench dip" and "Preacher curl bench" as chest, so the chest rule uses `bench press*` (and `bench*` → the `bench` equipment tag); `fly` → `chest`, `isolation` (a fly isn't a push) except "reverse" / "atgal" (rear delts); `kojų` → only `legs` (not `quads`: leg curls, adductions) and not for leg raises; `lat` is a whole word (not "lateral"); `curl` skips leg curls; `trauk*` skips the Romanian deadlift; `štang*` skips EZ and T-bar; `cable*|lyn*` → `cable`; plus rules for shoulders, rear delts, traps, arms, legs, glutes, core, carries, cardio and the remaining equipment. The seed is the tuning set, so the fixture score is optimistic: a few names outside the seed are tested too ("Incline dumbbell fly", "Hantelių trauka gulint", "Sumo deadlift", "Kojų kėlimas gulint").
- **Client and server (design decision).** The epic's "runs on client and server" assumed a Node server; the server is Go now. Options weighed: (a) TypeScript only: the browser suggests, sends each tag with its `source`, the server validates; (b) rules in a shared JSON file with a TypeScript and a Go matcher and a shared fixture in both test suites; (c) running the TypeScript in Go (an embedded JS engine). Chosen **(a)**: `source` grants nothing (it only records how a tag got onto the user's own exercise, which only its creator can edit, and the user could pick the same tags by hand), so recomputing it on the server adds no security, while (b) doubles the matcher (two Unicode normalizations and word splitters to keep identical) and breaks "only edit `rules.ts`", and (c) is a heavy dependency for a dictionary lookup. The server's part: `actions.CreateExercise` / `UpdateExercise` take `ExerciseFields.Tags []ExerciseTagChoice{Slug, Source}` and save them with `model.SyncWith` on the `tags` relation (works with uuid keys), rejecting a slug that isn't seeded (`ErrUnknownTag`) or a source other than `auto` / `manual` (`ErrInvalidTagSource`, `models.TagSource.IsValid()`), atomically with the exercise. Tags are the complete set: an update replaces them (no `Tags` → none). A slug sent twice is saved once, as `manual` if either says so. If a server-side caller ever needs suggestions (an import, a backfill), revisit (b) then.
- **Form helpers** (`tag-selection.ts`, pure, for E06-T04): a `TagSelection` is `{ tags: TagChoice[], removedSlugs: Set<TagSlug> }`. `applyTagSuggestions({ selection, suggestedSlugs })` replaces the auto tags with fresh suggestions (keeping chips in place, appending new ones), keeps manual tags, and never re-adds a removed slug; `addTag()` adds a tag as `manual` (or makes a suggested one manual) and forgets an earlier removal; `removeTag()` removes a tag of either source and remembers it.
- **Deviations.** `autoTag` takes `{ name, machineName }` instead of positional arguments (the codebase destructures parameters). No migration, endpoint or UI: the scope has none; T04 adds the endpoint and form. Not run against real users' names; the "≥ 90%" is measured on the seed only.

**Already in place (E06-T05) for later tasks:**
- **T04 (form):** compute suggestions with `useMemo(() => autoTag({ name, machineName }), [name, machineName])` (machine name in the form's locale; no debounce needed, it's a few hundred string comparisons) and keep the tags in state as a `TagSelection` starting `{ tags: [], removedSlugs: new Set() }` (editing: the exercise's tags with their `join.source`). On each new suggestion list call `applyTagSuggestions({ selection, suggestedSlugs })`; a chip's remove button calls `removeTag()`, **+ Tag** calls `addTag()`. "They update as name/machine change until the user edits tags manually" is the form's call: stop applying suggestions after the first manual edit, or keep applying them (removed slugs stay out either way). Send `tags: selection.tags` (`[{ slug, source }]`) and pass them to `ExerciseFields.Tags`; map `ErrUnknownTag` / `ErrInvalidTagSource` → `VALIDATION`. Validate on the server with the same rules as the client (each `slug` a string, `source` `in("auto", "manual")`, a maximum count, e.g. 12, of the T04's choosing); on the client a zod schema with `z.enum(TagSlug)` and `z.enum(TagSource)`. Chip labels: `FindExercise` / search results carry labels; the full tag list for **+ Tag** needs a small endpoint or Inertia prop with `tags` (slug, label in the locale, category).
- **T06 (machines):** nothing to wire: the form passes the selected machine's name to `autoTag()`. Equipment rules match machine names in EN and LT ("Hanteliai", "Lyninis treniruoklis", "Smito treniruoklis"); a new machine named e.g. "Kettlebell rack" gets `kettlebell` automatically.
- **T07 (library):** tag filters read `exercise_tags` regardless of `source`; `TagSlug` / `tagSlugSchema` validate a `?tags=` URL parameter. `source` is in `FindExercise`'s tags (`join.source`) if the detail page wants to show which were suggested.
- **Adding a rule:** edit `AUTO_TAG_RULES` in `resources/js/lib/tags/rules.ts` and run `npm test`. A new tag needs a seed change first (`catalog.json`), then a `TagSlug` member (the test compares them).
- **Next migration prefix:** `2026_12_16_000003_` (T05 added none).

**Depends on:** E06-T01

### E06-T06 · Machine management — `S`
**Why:** Many exercises depend on the machine (e.g. "Chest press" on two different machines); users need to pick or add machines easily.

**Scope**
- `MachinePicker` (Combobox) backed by a `search_machines(query)` RPC (same ranking idea as exercises).
- "+ Create '{query}'" creates a machine with just a name (2–60 chars) in one tap, with a duplicate check by normalized name.
- Machines created by the user can be renamed by them (from the library page).

**Out of scope:** Machine photos, gym location of machines.

**Acceptance criteria**
- [ ] Typing "smith" suggests "Smith machine"; "hantel" suggests "Hanteliai / Dumbbells".
- [ ] Creating a new machine selects it in the exercise form immediately.
- [ ] Creating "smith machine" when "Smith Machine" exists selects the existing one instead of creating a duplicate.
- [ ] RLS: only the creator can rename a machine.

**Depends on:** E06-T01, E02-T04

### E06-T07 · Exercise library page — `S`
**Why:** Outside sessions, users want to browse exercises, check details and jump to their progress for one exercise.

**Scope**
- Page `/[locale]/exercises` (linked from Progress and the avatar menu): search field, filters by tag (multi, AND) and machine, toggle "Only exercises I've done".
- Infinite scroll / pagination (30 per page).
- Exercise detail page: name, machine, description, tags, created by (name or "Gym Tracker" for seeded), "My last attempt" summary, link **View my progress** (E09-T03), Edit/Delete for owners (delete only if unused).

**Out of scope:** Favorites.

**Acceptance criteria**
- [ ] Filtering by "legs" + "barbell" shows only exercises with both tags.
- [ ] Search and filters are kept in the URL (back button restores them).
- [ ] Scrolling 300+ exercises stays smooth on a mid-range phone.
- [ ] Detail page shows the user's last attempt if one exists.
- [ ] Owner can delete an unused exercise; a used exercise shows "Can't delete: used in sessions".

**Depends on:** E06-T02
