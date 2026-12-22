# E09 · Progress Dashboards

**Goal:** Overview pages with multiple slices — user per session and user per exercise — so progress over time is easy to see.
**Milestone:** M3 · See progress
**Depends on:** E08

---

### E09-T01 · Metrics library & RPCs — `M`
**Why:** Every dashboard, PR badge and comparison must calculate numbers the same way; one definition avoids confusing differences.

**Scope**
- Metric definitions (TS in `lib/metrics`, mirrored in SQL):
  - **Top set**: heaviest weight in a session (tie → more reps).
  - **Estimated 1RM** (Epley): `w × (1 + reps / 30)`, only for reps ≤ 12; `w` when reps = 1.
  - **Volume**: Σ weight × reps.
  - **Total reps**, **set count**.
  - **Bodyweight exercises** (all weights 0): use total reps and max reps instead.
  - **PR**: a session's metric higher than all earlier sessions.
- RPCs:
  - `exercise_progress(exercise, user, from, to)` → one row per session: date, session_id, top set, best e1RM, volume, total reps, sets, is_pr flags.
  - `session_summary(session, user)` → per exercise: sets, volume, top set, delta vs last attempt, PR flags; plus totals and duration.
- Access: own data, or a co-participant's data only for shared sessions (D8).
- Fixture dataset (seed script `db:seed:demo`) with ~6 months of realistic data for 3 users.

**Out of scope:** Charts.

**Acceptance criteria**
- [x] TS and SQL produce identical results on the fixture dataset (shared test). — the demo seed's six months of three lifters: `TestTheDemoSeedMatchesTheSharedProgress` compares what SQL answers with `tests/fixtures/metrics/demo-progress.csv` (568 lines), `session-metrics.test.ts` computes every line of the same file in TypeScript. Hand-computed edge cases in `session-metrics.json` run through both too (`TestSessionMetricsMatchTheSharedCases`, which also checks that the session summary answers the same).
- [x] e1RM for 100 kg × 5 = 116,7 kg; for reps > 12 e1RM is not calculated. — `"116.67"` (the display rounds) and `null` in `session-metrics.json`, both sides.
- [x] Bodyweight exercises return reps-based metrics and no weight PRs. — `isBodyweight`, total / max reps, volume 0, no e1RM and only the `reps` record; cases "bodyweight sessions have reps, no weight records" and "bodyweight and weighted sets mix".
- [x] A user cannot get progress for someone else's non-shared sessions (RLS test). — `TestSomeoneElsesProgressIsOnlyOfSharedSessions` and `TestOnlyParticipantsReadASessionSummary`. There is no Postgres RLS for web users: the rule is in the actions, like every other read's.
- [x] `exercise_progress` for 1 year of data responds in under 150 ms. — `TestProgressIsFastWithTwoYearsOfData` (a year read out of two, five users): p95 ≈ 5 ms; the session summary p95 ≈ 18 ms.

**Depends on:** E08-T01

**Note from E08-T08 (built early, extend rather than replace):** the PR chip needed part of this task first.
- **Pre-built:** TS `resources/js/lib/metrics/` — `estimateOneRepMaxHundredths(set)` (Epley as above, rounded to 0.01 kg with integer arithmetic so halves round like Postgres), `findPersonalBest(sets)` (heaviest weight at ≥ 1 rep, best e1RM of a weighted set, most reps of a 0 kg set), `findPersonalRecords(sets, previousBest)` (per set: `weight` / `estimated_one_rep_max` / `reps` / none; a set must beat the earlier sessions *and* the sets before it in the session; the first time is never a PR). SQL: `estimated_one_rep_max(weight_kg numeric, reps integer)` (migration `2026_12_18_000004_add_estimated_one_rep_max`) and `actions.PreviousBestsSQL` (each participant's best before a session: earlier by `coalesce(started_at, scheduled_at)`, then id; cancelled skipped), answered as `previousBests` on the session page's `loggedExercises`. Shared cases: `tests/fixtures/metrics/personal-records.json`, run by `resources/js/lib/metrics/metrics.test.ts` and `tests/feature/personal_records_test.go` (the start of the first criterion's shared test; the second criterion's 100 × 5 = 116.67 is in it).
- **Then still to build (done below):** top set, volume, total reps, set count, session-level bodyweight metrics, the two RPCs, the access rule (D8), the demo seed, the 150 ms load test, and fixture cases for all of them (add to the same file, or a sibling read the same way). Session-level PR = "a session's metric higher than all earlier sessions", which agrees with T08: a session has a PR exactly when one of its sets has one.

**Done (E09-T01):**
- **The two "RPCs" are actions, not SQL functions:** `actions.ViewExerciseProgress(ctx, readerID, userID, exerciseID, period)` and `actions.ViewSessionSummary(ctx, readerID, userID, sessionID, locale)`. Every read in this app is a query in `actions/` next to its access rule; database functions are only for formulas used inside several queries (`estimated_one_rep_max`, `is_session_member`). So there is **no migration** (next free prefix still `2026_12_18_000005_`), and no endpoint yet: T02 and T03 call the actions from their page handlers.
- **One query defines the metrics:** `buildSessionMetricsSQL(setsFilter, sessionsFilter)` (`actions/session_metrics.go`) gives `session_metrics`, one row per exercise and session, with record flags against all earlier sessions and an `attempt_number`. Filter by date or access only *after* it, or the records are wrong. TypeScript mirror: `summarizeSets(sets)` and `findSessionRecords(sets, previousBest)` in `resources/js/lib/metrics/session-metrics.ts`.
- **Metrics of a session** (`SessionMetrics`): `setCount`, `totalReps`, `maxReps`, `volumeKg`, `topSet {weightKg, reps}`, `bestEstimatedOneRepMaxKg` (`null` without a weighted set of ≤ 12 reps), `isBodyweight` (every set at 0 kg). One weighted set makes the session weighted, so an exercise can change from one to the other over time.
- **Records** (`records: ("weight" | "estimated_one_rep_max" | "reps")[]`) use T08's rule: a session has one exactly when one of its sets shows the PR chip (checked over the whole demo data). Volume and total reps have no records. `[]` for the first time.
- **`ViewExerciseProgress`** answers `ExerciseAttempt[]`, oldest first: `sessionId`, `sessionDate` (UTC), `sets`, the metrics, `records`, `canOpenSession`. `ProgressPeriod{From, To}` is half-open (From included, To not), `nil` = open. Records look at the history before `From`.
- **`ViewSessionSummary`** answers `userId`, `startedAt` / `completedAt` (feed `useSessionDuration`), `totals {exerciseCount, setCount, totalReps, volumeKg, recordCount}` and `exercises` in the session's order: the `ExerciseSummary` in the locale, the attempt's fields, `note`, `previousAttempt` and `change` (signed; both `null` the first time). Exercises without a set of the participant are left out. `recordCount` counts **exercises** with a record, not sets or kinds.
- **Access (D8).** Progress: all your own sessions, or someone else's only where you are both accepted participants now; whoever shares none reads as an empty list. Summary: accepted participants only, about an accepted participant (`ErrSessionNotFound`, `ErrNotSessionMember` for invitees, `ErrParticipantNotFound`). Someone who left a session keeps its sets in their own progress (Q4) but can't open it: `canOpenSession` is false.
- **Decisions.**
  - *Delta "vs last attempt" = the latest session **before** this one* (records' order), not D6's "most recent other session": otherwise the summary of an old session would compare with what came after it. For the latest session both are the same.
  - A co-participant's records, `change` and `previousAttempt` also use their sessions the reader wasn't in, as the session page's PR chips and last attempts already do. Only the *rows* of progress are limited to shared sessions.
  - A cancelled session counts nowhere, but its own summary reads like its page (sets and what they beat).
- **Demo seed:** `go run . db:seed demo` (this app's `db:seed:demo`): `demo@example.com` (Mantas, three times a week), `demo-egle@example.com`, `demo-tomas@example.com`, buddies, 26 weeks ending last week; see [data-model.md](../data-model.md#seed-data). It can run again, and refuses to run unless `APP_ENV` is `local` or `testing`.
- **Not verified:** the planner on production volumes.

**Hand-offs from E09-T01:**
- **E09-T02:** `ViewSessionSummary` in the page's handler (map its errors to 404), `FindSession` for the title, date and participant switcher. For a bodyweight exercise show `change.totalReps` / `maxReps`; else `topSetWeightKg`, and when that is `0.00`, `topSetReps`. Link `previousAttempt` only when `canOpenSession`.
- **E09-T03:** `ViewExerciseProgress` with `reader = user` (D10) and no period gives every range in one read (≈ 5 ms for two years), so metric and range can change in the browser without a reload; `records` marks the PR points (`weight` for Top weight, `estimated_one_rep_max` for Est. 1RM; none for Volume; `reps` is bodyweight's and about a single set, not total reps). Offer the reps metrics only when every session `isBodyweight`. Link a point only when `canOpenSession`. An unknown exercise answers `[]`: use `ViewLibraryExercise` for the 404.
- **E09-T05 / T06:** `buildSessionMetricsSQL("logged.user_id = ?", "session.status <> 'cancelled'")` gives every exercise's sessions at once (sparklines, latest top set, records this month = rows with a record flag, volume per day); filter by tag after it or on `logged.exercise_id`, by month only after it.

### E09-T02 · Dashboard: user per session — `M`
**Why:** Right after a workout and later in history, users want a clear summary of what they did and whether they improved.

**Scope**
- Page `/[locale]/progress/session/[sessionId]`.
- Participant switcher (defaults to the current user; other participants of the session can be selected).
- Totals: duration, exercises, sets, total volume, number of PRs.
- Per exercise: sets list, top set, volume, delta vs last attempt (↑ / ↓ / = with value, muted colors), PR chips, note.
- Link from each exercise to its progress page (E09-T03).
- Shown after **Complete session** and reachable from History and Home.

**Out of scope:** Sharing the summary outside the app.

**Acceptance criteria**
- [x] Totals and per-exercise numbers match the logged sets (fixture test). — `TestTotalsMatchTheLoggedSetsOfTheDemoSeed` adds up the demo seed's sets of every lifter and completed session on its own and compares the summary's totals (and History's counts); per exercise, T01's shared cases (`TestSessionMetricsMatchTheSharedCases`). The page prints the server's numbers (`session-summary-page.test.tsx`).
- [x] Delta arrows compare to the participant's last attempt (D6); "First time" when there's none. — `TestTheSummaryPageShowsTheChosenParticipant`; up, down, same and first time in `session-summary-page.test.tsx`. "Last attempt" is the latest one before this session (T01's decision).
- [x] Switching participant shows that person's summary for the same session. — the same Go test (`?participant=`), and in the browser: a chip, Back and a shared link.
- [x] Non-participants get a 404. — the same Go test: a stranger, an invitee, an unknown or malformed participant or session.
- [x] Readable on a 360 px phone in both themes and languages. — checked in the browser at 360, 390 and 1280 px, light and dark, EN and LT: no horizontal scroll, no console errors.

**Depends on:** E09-T01, E07-T05

**Done (E09-T02):** the look is in [design-system.md](../design-system.md#session-summary-e09-t02).
- **Page** `SessionSummary` at `/{locale}/progress/session/{session}` (`handlers/sessions/summary.go`, `sessions.Summary`): props `session` (as on the session page) and `summary` (`ViewSessionSummary`). `?participant={userId}` says whose, the reader without it; `getSessionSummaryPath(locale, sessionId, participantId?)` builds the link. No migration, no JSON endpoint.
- **UI** in `resources/js/features/progress/`: `SessionSummaryTotals`, `SummaryExercise`, `TopSetChange`, and `progress.types.ts` (`ExerciseAttempt`, `MetricsChange`, … mirror the Go structs). The switcher is E08's `ParticipantSwitcher`, now with a `label`.
- **The change is the top set's:** kilograms when the weight changed, else reps, else "= Same". Bodyweight top sets always change in reps, so one rule covers both.
- **Entry points.** **Complete session** opens the summary in the session page's place in history (Back doesn't reopen a session that looks active). It stays on the page while a set or note isn't saved, because leaving would lose it. History's completed rows, Home's new **Last session** row and **View summary** on a completed session's page open it too; its **Open session** link leads back.
- **History** rows read "5 exercises · with Jonas" with "2 PR" at the end: `SessionListItem.results {exerciseCount, recordCount}` (`null` in the other lists), the reader's own, from the list's one query (`SessionHistorySQL`: the page first, then the metrics of only its exercises; p95 ≈ 10 ms with two years of data). A cancelled session counts no PRs there. `FindLastCompletedSession` is the same query for Home.
- **Decisions.** Cancelled, planned and active sessions have a summary too (their status is in the subtitle); without sets it is an empty state. A cancelled session has no duration ("—"). "Last time" links to that session's page, not its summary: the participant shown may have left it. One PR chip per exercise, so the chips add up to the PR total.
- An exercise's name opens the reader's progress at it (since T03; its library page before).
- **Not verified:** a human design review (Q13: no mock-up); screen readers beyond the accessible names.

**Hand-offs from E09-T02:**
- **E09-T03:** in `features/progress/components/summary-exercise.tsx` change the name's `href` from `getExercisePath` to the exercise's progress page (`/{locale}/progress/exercise/{exercise.id}`), always the reader's own (D10); add the expectation to `session-summary-page.test.tsx` and update design-system.md → Session summary. Points and rows open `getSessionSummaryPath(locale, sessionId)` when `canOpenSession`. Reuse `ExerciseAttempt` from `progress.types.ts` and add the page to `SIGNED_IN_PAGES` in `app.tsx`, or it renders without the app shell.
- **E09-T05:** "By session" can use `ListSessionHistory` and `SessionRow` (exercise and PR counts included). Home already has the **Last session** row below Up next; decide whether desktop's stats replace it.
- **E09-T06:** the summary has no tag filter; its exercises carry their `tags`.

### E09-T03 · Dashboard: user per exercise — `M`
**Why:** The main progress view: how one exercise developed over time.

**Scope**
- Page `/[locale]/progress/exercise/[exerciseId]`.
- Exercise selector (Combobox limited to exercises the user has logged) at the top.
- Metric selector: **Top weight**, **Est. 1RM**, **Volume**, **Total reps** (bodyweight: reps metrics only); a 2 × 2 button grid on mobile.
- Range selector: 1M / 3M / 6M / 1Y / All (default 3M). On mobile it's in the exercise header menu, so the main view stays on the default 3M; desktop shows it next to the metric buttons.
- Line chart (Recharts, chart tokens) with PR points marked; tooltip with date, value and sets.
- Headline instead of stat tiles: current best in large type, with the change over the selected range in absolute value **and** percent ("+10 kg · +14% in 3 months").
- History list: date, sets (e.g. "60×8, 60×8, 57,5×7"), top set; newest first; paginated. Shown below the chart on desktop; on mobile it's reached by scrolling below the metric buttons.
- Only the current user's data is shown (D10).
- Selected metric and range stored in URL params.

- *Handoff (E06-T07):* add the link **View my progress** to the exercise library's page (`ExerciseDetailContent` in `resources/js/features/exercises/components/exercise-detail-content.tsx`, `/{locale}/exercises/{id}`) pointing at this page; it was left out while this page didn't exist.

**Out of scope:** Buddy comparison (E09-T04).

**Acceptance criteria**
- [x] Chart, tiles and table show the same data for the selected range and metric. — all three render one filtered list (`buildExerciseProgress`, `exercise-progress.test.ts`); headline, chart label and rows checked together in `exercise-progress-page.test.tsx`.
- [x] Tapping a chart point or table row opens that session's summary. — `exercise-progress-page.test.tsx`, and in the browser by touch and mouse. Not for a session the user left (`canOpenSession`): it would be a 404.
- [x] With fewer than 2 sessions, a friendly empty state replaces the chart ("Log this exercise again to see progress"). — one session ever; when only the range has too few it says so and offers **Show all time**; for an estimated 1RM without two estimates it says what one needs.
- [x] Chart is readable in both themes, at 360 px, and has an accessible text alternative (summary label plus the history list). — checked in the browser at 360, 390 and 1280 px, light and dark, EN and LT.
- [x] The change shows both the absolute value and the percent, in both locales. — "+10 kg · +14% in 3 months" / "+10 kg · +14 % per 3 mėnesius"; only the absolute value when it starts at 0.
- [x] Changing metric/range doesn't reload the page and can be shared via URL. — `router.replace` sends no request (checked in the browser); a reload opens the same.

**Depends on:** E09-T01

**Done (E09-T03):** the look is in [design-system.md](../design-system.md#exercise-progress-e09-t03).
- **Page** `ExerciseProgress` at `/{locale}/progress/exercise/{exercise}` (`handlers/progress`, `progress.Exercise`): props `exercise`, `loggedExercises` (`actions.ListLoggedExercises`: the reader's, last done first, without ones only in cancelled sessions; p95 ≈ 4 ms with two years of data) and `attempts` (`ViewExerciseProgress` with reader = user and no period). An unknown exercise is a 404, one never logged an empty state. No migration, no JSON endpoint.
- **Metric and range live in the URL only:** `?metric=top_weight|estimated_one_rep_max|volume|total_reps|max_reps&range=1m|3m|6m|1y|all`, read and written by `parseProgressSelection()` / `getExerciseProgressPath()` (`features/progress/progress-paths.ts`). Unknown values fall back to the defaults (3 months; the exercise's first metric). Switching replaces the history entry, so Back leaves the page; another exercise is a new entry that keeps both.
- **Metrics:** Top weight, Est. 1RM, Volume and Total reps; an exercise with only 0 kg sets in its **whole** history has **Most reps** (`maxReps`) and Total reps. One that got a weight later (pull-ups) is a weighted one, its bodyweight sessions at 0 kg.
- **Definitions** (`buildExerciseProgress`):
  - *Range:* calendar months back from today in the user's time zone, the first day included (`filterByRange`; May 31 − 3 months = February 28).
  - *Best:* the highest value in the **range**, not of all time.
  - *Change:* the range's **last session minus its first**, so it can be negative next to a high best (a deload). The percent is of the first value; left out when that is 0. "No change" at 0; no change line with one session; All time says "since {date of the first}".
  - *Est. 1RM:* sessions without an estimate are left out of the chart, the best and the change; the history still lists them, with "—".
- **PR marks** are the server's `records` of the shown metric: `weight` on Top weight, `estimated_one_rep_max` on Est. 1RM, `reps` on Most reps. Volume and Total reps mark none (the mock-up does): a PR is about one set everywhere else in the app.
- **Chart:** Recharts 3.11 (with `react-is` at React's version, its peer), only in this page's chunk (≈ 120 kB gzip). The y axis fits the values, not 0. Points press-able within 18 px, the closest wins.
- **History:** the range's sessions, 10 at a time in the browser, each with the metric's value, so it is the chart's table.
- **Links:** the exercise page's **View my progress** (once there is an attempt), the session summary's exercise names (always the reader's own progress) and each other through the title's Combobox.
- **Renamed exercises** show their current name; deleting one that has sets is refused by the catalog, so no history is orphaned.
- **Not verified:** a human design review; a screen reader beyond names and roles; iOS Safari.

**Hand-offs from E09-T03:**
- **E09-T05:** link rows of "By exercise" with `getExerciseProgressPath(locale, exerciseId)`. `ListLoggedExercises` is that list's order and rule (cancelled left out); extend it or `buildSessionMetricsSQL` for sparklines. Draw sparklines and the heatmap as plain SVG: importing Recharts there would put its 120 kB in Home's and the overview's chunks. `getMetricValue`, `isMetricRecord` and `useMetricFormat` give values and their text; `format.signedWeight` / `signedCount` / `signedPercent` the trend. The page's back arrow leads to `/progress`; until the overview exists that is still the placeholder.
- **E09-T06:** `loggedExercises` carry their `tags`, but this page has no tag filter.

### E09-T04 · Compare with buddy — `S`

> **Dropped from MVP (decision D10, mock-up review):** progress shows only your own data. Kept below for reference only; do not implement.

**Why:** Training together is motivating; comparing progress with a buddy on the same exercise adds to that, within privacy limits.

**Scope**
- "Compare with" selector on the exercise progress page listing buddies who have logged this exercise in sessions shared with the user.
- Overlays the buddy's series (different chart token, legend with names/avatars); tiles show both users side by side.
- Only data from shared sessions is used for the buddy (D8).
- Option to show values as % change from the start of the range (fairer comparison between different strength levels).

**Out of scope:** Leaderboards; comparing more than one buddy.

**Acceptance criteria**
- [ ] Only buddies with shared sessions for this exercise can be selected.
- [ ] The buddy's series contains only shared-session data (RLS + fixture test).
- [ ] The two series use clearly different, calm colors, with a legend, in both themes.
- [ ] "% change" mode starts both lines at 0%.

**Depends on:** E09-T03

### E09-T05 · Progress overview page — `M`
**Why:** Users need an entry point to see all their progress at a glance and drill into slices.

**Scope**
- Page `/[locale]/progress` with summary numbers: sessions this month, weekly streak (weeks in a row with ≥ 1 session), records this month (total volume dropped from the headline to keep it short). The same numbers and the 12-month heatmap also appear on desktop Home. Layout of this page is not designed yet (Q12).
- Slice tabs:
  - **By exercise:** list of logged exercises with sparkline (last 8 sessions, top weight or e1RM), latest top set, trend arrow, last date; sortable by last done / most improved / name.
  - **By session:** activity heatmap/calendar (last 12 months, earth-tone scale) + list of sessions linking to summaries.
- Each item links to the matching detail dashboard (E09-T02 / E09-T03).
- One RPC per tab (`progress_overview_exercises`, `progress_overview_sessions`) to keep it fast.

- *Handoff (E07-T07):* desktop Home exists (`pages/Home.tsx`, `handlers/home.Show`): active session card / **Start session**, onboarding, Up next, pending rows. Add the month numbers, the 12-month heatmap and the week agenda at `lg` between the active session card and Up next (`DesktopHome.dc.html`), loaded in the handler's `task.Run` (one query per section, in the initial props). The mock-up's date line and "Hi, {name}" header aren't built yet.
- *Handoff (E06-T07):* the placeholder Progress page links to the exercise library (`/{locale}/exercises`, **Browse exercises**), which belongs to the Progress nav section (`relatedSegments` in `nav-items.ts`); keep a way to it from this page (e.g. next to the "By exercise" tab).

**Out of scope:** Body weight / body measurements tracking.

**Acceptance criteria**
- [x] Tiles, sparklines and calendar match the underlying data (fixture test). — `TestTheOverviewMatchesTheDemoSeed`: half a year of three lifters, against each session's summary (days, volumes, records) and each exercise's progress (top sets), which T01 and T02 check against the logged sets. Months, weeks and streaks with a fixed clock in `training_overview_test.go`.
- [x] Page loads in under 1 second for a user with 300 sessions. — the whole request for 312 sessions: p95 ≈ 37 ms (`TestProgressIsFastWithTwoYearsOfData`, limit 150 ms). In a local browser with 355 sessions the list showed after 0.11–0.15 s, 0.4 s with an empty cache; no real network or phone was measured.
- [x] Every list item and calendar day with a session navigates to the correct detail view. — `progress-overview-page.test.tsx`; in the browser every one-session day of the demo user's heatmap answered 200. A day with several sessions lists them.
- [x] Empty state for new users with a link to start a session. — the same test, and in the browser.
- [x] Calendar colors pass contrast against the background in both themes. — `npm run check:contrast`: every step ≥ 3:1 on the background and on the empty square (lowest 3.04:1). The empty square itself is quiet on purpose; it says nothing a training day's name or the count doesn't.

**Depends on:** E09-T02, E09-T03

**Done (E09-T05):** the look is in [design-system.md](../design-system.md#progress-overview-e09-t05).
- **Page** `Progress` at `/{locale}/progress` (`progress.Index`), three queries at once: `trainingOverview` (`ViewTrainingOverview`: the numbers and the heatmap), `exercises` (`ListExerciseOverviews`) and `sessions` (`ListTrainingSessions`, 20 per page). Actions, not RPCs (T01). Both tabs come with the page; `?tab=sessions` and `?sort=most_improved|name` only rewrite the URL. No migration, no JSON endpoint.
- **Which sessions count:** started ones (active or completed) the user is an accepted participant of, with or without sets. Not planned, cancelled, unanswered or left ones.
- **Days, weeks, months** are the reader's time zone (its cookie); a session belongs to the day it started. Weeks begin on Monday.
- **Weekly streak:** weeks in a row up to this one; this week without a session yet doesn't break it.
- **Records this month** adds up the `recordCount` of this month's sessions, so it equals the "2 PR" on their rows: exercises with a record per session, not sets. Records compare with the whole history, sessions left included.
- **Heatmap:** this week and the 52 before. A day's step is its volume in quarters of the busiest day shown, so it is the reader's own scale; a day of bodyweight sets, or none, has the lightest step.
- **Sparkline and trend:** the last 8 sessions' **top weight**, or most reps for an exercise only ever done at 0 kg, as its own page opens on (not e1RM, which sets over 12 reps don't have). The trend is the last of them minus the first. **Most improved** sorts by its percent; one that began at 0 kg has none and comes after those that grew, before those that didn't; a single session is last.
- **Exercises** are `ListLoggedExercises`' (cancelled sessions left out), so sets of a session the user left still count there, as on the exercise's page.
- **Desktop Home** has the same numbers and heatmap and the agenda of the next 7 days (`ListAgenda`: planned sessions and invitations). Phones are unchanged. **Last session stays** on every size: it is the only row that says what the last session was. **Up next** hides while the agenda has it.
- **Browse exercises** is beside the order and in the empty state.
- **Not verified:** a human design review (Q12: no mock-up); a screen reader beyond names and roles; iOS Safari; load time over a real network.

**Hand-offs from E09-T05:**
- **E09-T06, list:** every item of `exercises` carries its `tags`, so the filter is client-side like the order: add `tags` to `ProgressOverviewSelection`, `getProgressOverviewPath()` and `parseProgressOverviewSelection()`, and filter before `ExerciseOverviewList`.
- **E09-T06, calendar:** the volume per day comes from the server without its exercises. Filter by tag in the `results` part of `TrainingSessionsSQL` (after `session_metrics`; the records need every set) through a parameter of `ViewTrainingOverview`; Home passes none. Reading `?tags=` on the server means a changed filter must reload `trainingOverview` (`only`), not just rewrite the URL. Decide whether days without a matching exercise stay marked: today a day without volume has the lightest step.
- **E09-T06, volume:** there is no volume number (dropped from the headline), so T06 adds one. Sessions, streak and records are not about an exercise: leave them unfiltered and say so.

### E09-T06 · Filters by tag / muscle group — `S`
**Why:** Users want to see progress for a muscle group (e.g. legs), not only one exercise at a time.

**Scope**
- Tag filter (multi-select chips, muscle-group tags first) on the overview page.
- Filters the **By exercise** list, the volume tile and the calendar intensity (volume of matching exercises only).
- Filter kept in the URL (`?tags=legs,back`).

**Out of scope:** Custom saved views.

**Acceptance criteria**
- [x] Selecting "legs" shows only exercises tagged legs and recalculates volume for them only. — `TestTheTagFilterMatchesTheDemoSeed`: half a year of three lifters, every day's volume against the matching exercises of each session's summary; `TestTagsFilterTheVolumesDaysAndSessions` for the month, bodyweight and untagged exercises; the list in `progress-overview-page.test.tsx`, and in the browser.
- [x] Multiple tags combine as OR (any matching tag), clearly labeled in the UI. — "Filter: exercises with any of the chosen tags" and "6 exercises tagged Back or Legs"; an exercise with two of the tags counts once (the same tests).
- [x] Reloading or sharing the URL keeps the filter. — `TestTheProgressPageReadsTheTagsOfItsURL`, `progress-paths.test.ts`, and in the browser: reload, a pasted link, Back from a session.
- [x] Clearing filters restores the full overview. — `progress-overview-page.test.tsx`, and in the browser.

**Depends on:** E09-T05

**Done (E09-T06):** the look is in [design-system.md](../design-system.md#progress-tag-filter-e09-t06).
- **URL:** `?tags=back,legs` beside `tab` and `sort` (`ProgressOverviewSelection.tags`), always in `TagSlug`'s order so one filter is one link. Browser and server (`actions.ReadTagSlugs`, now shared with the library) both drop unknown slugs; only unknown ones is no filter. Every change replaces the history entry, as the tab and order do: Back leaves the page, and Back from an exercise or session returns to the same filter.
- **Who filters what:** the browser the exercises, at once, by the tags they carry; the server the volumes, matching days and sessions, so a tag change reloads only `trainingOverview` and `sessions`. `useOverviewSelection()` keeps the newest choice while requests overlap.
- **An exercise's tags are its own.** Machines have none; a machine only suggests tags when the exercise is created (E06-T05). Suggested and chosen tags count alike. An exercise without tags is under none.
- **Decisions.**
  - *Volume:* T05 dropped it from the headline, so it appears only while filtering, as **Volume this month**, the period of the numbers above. Sessions, streak and records are always of all training, and the page says so.
  - *Days with only other exercises* stay in the heatmap, hollow, and stay links: hiding them would say "no session", which is false. Matching bodyweight days get the lightest step, as without a filter.
  - *The session list is filtered too* (beyond the scope's three parts): sessions the user logged a matching exercise in, so it agrees with the filled squares. Its rows keep the whole session's exercise and PR counts.
  - *Offered tags* are those of the user's exercises; a chosen one always shows, or a shared link's tag couldn't be taken off.
- **Speed:** the filtered page with 312 sessions p95 ≈ 48 ms (`TestProgressIsFastWithTwoYearsOfData`). No migration. Home passes no tags.
- **Not verified:** a human design review (no mock-up); a screen reader beyond names and roles; iOS Safari.

### Epic wrap-up (E09)

T01, T02, T03, T05 and T06 are done; T04 is dropped (D10). What later work must know:
- **E10-T01 (e2e):** the happy path can end at the session summary, which **Complete session** opens, then `/progress`. `go run . db:seed demo` gives three lifters half a year (needs `APP_ENV` `local` or `testing`). `router.replace` changes the URL a moment later: wait for it.
- **E10-T02 (accessibility):** listen with a real screen reader to the progress chart (its label plus the history list), the heatmap (a toolbar with one Tab stop) and the tag filter (toggle buttons, a status line). `--chart-1` and `--chart-4` are hard to tell apart when color-blind: add a shape or size.
- **E10-T03 (performance):** measured locally only: overview p95 ≈ 35 ms, 48 ms filtered, Home ≈ 30 ms, each with two years of data. Every read of `buildSessionMetricsSQL` covers the user's whole history, which records need. Recharts (≈ 120 kB gzip) must stay in the exercise progress page's chunk. Production's planner, network and phones are unmeasured.
- **E10-T04 (security):** who may read what is in the actions: `ViewSessionSummary` (accepted participants), `ViewExerciseProgress` (someone else's only for shared sessions, D8). The pages only pass the reader's own id, except the summary's `?participant=`.
- **E10-T05 (account deletion):** summaries, progress and records are computed from `session_sets`; nothing is stored besides them.
- **New tags or metrics:** a seeded tag also goes in `TagSlug`, at the seed's place (a test compares them). A changed metric changes TypeScript, SQL and `tests/fixtures/metrics/` together.
- **Known gaps:** no designer has seen the summary, the overview or the tag filter (Q12, Q13). The tag filter is only on the overview, not on the exercise progress page's switcher. In the exercise library a next page still loading when a filter changes can be added to the new results; the overview avoids that by remounting its list (`pages/Progress.tsx`), the library doesn't yet.
- **Next migration prefix:** `2026_12_18_000005_`; E09 added none.
