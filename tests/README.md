# Tests

| Level                                | Tool                                       | Where                                            | Command                           |
| ------------------------------------ | ------------------------------------------ | ------------------------------------------------ | --------------------------------- |
| Feature (HTTP, database, broadcasts) | `go test` + `go.laravel.com` `laraveltest` | `tests/feature/*_test.go`                        | `go test ./...`                   |
| Unit, component                      | Vitest + React Testing Library + jsdom     | next to the code: `resources/js/**/*.test.ts(x)` | `npm test` · `npm run test:watch` |
| Scripts                              | Vitest (Node)                              | `tests/unit/scripts/`                            | part of `npm test`                |
| End-to-end (two browsers)            | Playwright (library, Chromium)             | `tests/e2e/*.e2e.mts`                            | `npm run e2e` (local stack)       |

CI runs all of them on every PR ([docs/ci.md](../docs/ci.md)), except the end-to-end check ([End-to-end](#end-to-end)).

```
tests/
  tests.go             tests.New(t, …): a test client on a fresh copy of the database
  feature/             Go feature tests: auth_test.go (Google sign-in, sign-out, redirects),
                       buddies_test.go (requests, search, invites, broadcasts),
                       catalog_test.go (exercise catalog: seed, uniqueness, owner rules),
                       exercise_search_test.go (exercise search ranking, recents, picker suggestions, 10 000-exercise load test),
                       exercise_tags_test.go (saving an exercise's tags with their source),
                       exercise_form_test.go (exercise create / edit / read endpoints, validation, duplicates, owner only, tag list),
                       machines_test.go (machine search, suggestions, create-or-select, rename by the creator only),
                       sessions_test.go (gym session lifecycle, visibility, invitations, owner rules, buddy removal, edit lock),
                       session_form_test.go (new session form and endpoint, session page, last trained together),
                       session_lists_test.go (Sessions page: Upcoming, Invitations and their count, History pages; its counts are in session_summary_test.go),
                       session_invitations_test.go (accept / decline / leave endpoints, who sees which participants),
                       session_management_test.go (session page: edit, start / complete / reopen / cancel, invite, remove, LOCKED),
                       session_logging_test.go (session exercises, sets and notes: members only, D2, acting user, renumbering, edit lock, checks, exercise_usage),
                       session_exercises_test.go (session page's exercise list: add / remove / move endpoints, loggedExercises prop, LOCKED / cancelled),
                       session_sets_test.go (set endpoints: log / edit / delete for any member, idempotent client ids, validation, LOCKED / cancelled; Copy all batch: in order, all or none),
                       session_notes_test.go (note endpoint: any member, last save wins, blank deletes, 1000 characters, members only, editor's name on the page),
                       session_sync_test.go (live sync: every session write broadcasts SessionChanged after commit, the sender's socket left out, members-only presence channel),
                       last_attempts_test.go (last attempt endpoint: D6, participants only, canOpenSession, 2-year load test with EXPLAIN, also of the session log with previous bests),
                       personal_records_test.go (E08-T08: estimated_one_rep_max and the session page's previousBests against the shared metric cases),
                       exercise_progress_test.go (E09-T01: ViewExerciseProgress against the shared session metrics and the demo seed, periods, only shared sessions of others, 2-year load test with EXPLAIN),
                       exercise_progress_page_test.go (E09-T03: the exercise progress page: the reader's whole history only, never logged, 404s, which exercises the switcher offers),
                       session_summary_test.go (E09-T01: ViewSessionSummary: totals, change since the attempt before, participants only, unfinished and cancelled sessions; E09-T02: the summary page and its 404s, totals and History's counts against the demo seed's sets, Home's last session),
                       demo_seed_test.go (the demo seed runs again, never in production),
                       training_overview_test.go (E09-T05: the progress overview and desktop Home with a fixed clock: months, weeks and the streak in the reader's time zone, which sessions count, the demo seed's numbers, heatmap and sparklines against its summaries and progress, the page, the week agenda),
                       progress_tag_filter_test.go (E09-T06: ?tags= on the progress overview: any tag, volumes, matching days and sessions, against the demo seed's summaries; unknown slugs; Home unfiltered),
                       home_test.go (Home: active session, Up next, pending counts matching their pages, onboarding),
                       app_test.go (locales, page head, preferences, channels, health, dev pages, local sign-in)
  fixtures/metrics/     personal-records.json: metric cases shared by the TypeScript (resources/js/lib/metrics/metrics.test.ts) and SQL (personal_records_test.go) tests, so both compute the same (E08-T08); session-metrics.json: the same for a session's metrics and records (session-metrics.test.ts, exercise_progress_test.go); demo-progress.csv: the demo seed's progress, one line per lifter, exercise and session (same tests)
  e2e/                 session-sync.e2e.mts: two members' phones in two browser contexts (E08-T07)
  helpers/             Vitest helpers: renderWithIntl(), stubInertiaPage() / createPage(), createTestUser(), createFakeEcho(), createExerciseAttempt()
  setup/unit.ts        Vitest setup: jest-dom, an Inertia mock, browser APIs jsdom lacks
  unit/scripts/        tests of scripts/ (deploy scripts against a fake Coolify server,
                       raw-color guard, contrast check, translations check)
  unit/radix-dependencies.test.ts  one copy of the Radix layer packages (a Popover inside a Dialog needs it)
```

## Feature tests (Go)

- They need Postgres at `DATABASE_URL` (from `.env`). Each test gets its own database, a copy named `gym_tracker_test_N`, so tests can run in parallel. No built assets are needed.
- Start with `client := tests.New(t)` (or `tests.New(t, laraveltest.Env(map[string]string{…}))` for a setting), arrange data with factories (`client.Create(factories.User, …)`), act as a user with `client.ActingAs(&user)`.
- The client follows redirects: `AssertRedirect` checks the first hop; later assertions (Inertia page, props, flash) apply to the page it ended on.
- Google is faked: `client.FakeSocial(social.Google, &social.Profile{…})` or `FakeSocialDenied`.
- Broadcasts: `broadcasttest.New(client).AssertBroadcasted(func(e events.X, b broadcasttest.Broadcast) bool { … })`; `describeSessionChanges` (`session_sync_test.go`) lists a session's changes as "sets by Rūta for Jonas (set )". Channel authorization needs the `reverb` connection (`laraveltest.Env` with `BROADCAST_CONNECTION=reverb` and `REVERB_APP_*`): any other refuses every private channel; `authorizeChannel(client, &user, channel)` posts to `/broadcasting/auth`.
- Time: `client.FreezeSecond()`, `client.Travel(…)`.
- Seeded data: `client.Seed("catalog")` adds the exercise catalog (tags, machines, exercises) for the test; other tests start with an empty catalog.
- Tables of later epics: a test may create a stand-in in its own transaction (rolled back with it), as E06 did for `exercise_usage` until E08-T01 (now `recordExerciseUse` logs a real, dated set). A regular table, not a temporary one: Postgres won't let a temporary table reference a permanent one.
- Logged data (sets, notes, session exercises) is written as an acting user: the actions set it; raw SQL in a test calls `actAs(t, client, &user)` first (`session_logging_test.go`), or the triggers refuse (`GS006`). The setting lasts until the test's transaction ends.
- Load tests: `TestExerciseSearchIsFastWithTenThousandExercises` seeds 10 000 exercises and checks the search's p95; `TestLastAttemptsAreFastWithTwoYearsOfData` seeds 2 years of sessions for 10 users (`seedTwoYearsOfTraining`), checks the last attempt's p95 (< 50 ms) and logs the query's `EXPLAIN (ANALYZE, BUFFERS)` (`go test -run LastAttemptsAreFast -v ./tests/feature/`). `TestProgressIsFastWithTwoYearsOfData` does the same for a year of exercise progress, the logged exercises, a session summary, a page of History, Home's last session, the training overview, the exercise overviews and the whole progress overview (also filtered by tag) and Home pages (< 150 ms). `go test -short` skips them. Inside a test's transaction autovacuum can't run, so they flush the GIN indexes' pending lists and analyze the tables themselves.
- Dated sessions: `startSessionAt` (`last_attempts_test.go`) moves a session's start (and completion) to a given time; `pastSession` logs sets and notes in a completed session dated so (`pastLog`).
- Actions can be called directly with `client.Context()` (see `catalog_test.go`); their writes run as savepoints, so a rejected write (unique or foreign key violation) doesn't break the test's transaction.

- The demo seed's progress (`fixtures/metrics/demo-progress.csv`) is written by SQL and checked by TypeScript. After a deliberate change of `database/seeders/demo_plan.go` or a metric, write it again with `UPDATE_METRIC_FIXTURES=1 go test ./tests/feature/ -run TheDemoSeedMatches`, read the difference and run `npm test`: TypeScript must agree.

## Unit and component tests

- Put `*.test.ts(x)` next to the code. Import `describe`/`it`/`expect`/`vi` from `vitest` (no globals).
- Query the DOM like a user: `getByRole` first, `getByText` next, test ids last; interact with `@testing-library/user-event`.
- No network, no server. `@inertiajs/react` is mocked in `tests/setup/unit.ts`: `usePage()` returns a guest page; set the page, user, props or flash with `stubInertiaPage({ url, user, props, flash })`, which also returns the `visit`, `get`, `reload` and `post` spies. `<InfiniteScroll>` is replaced by its markup (the items element and the `next` slot, with `hasMore` from the stubbed page's `scrollProps`), since the real one reads Inertia's own page.
- Translations: render with `renderWithIntl(ui, { locale: "en" })` (`@tests/helpers/render-with-intl`, default `lt`) to assert on the real texts.
- Live updates: mock `@/lib/realtime/echo` (`getEcho`, `getSocketId`) and return `createFakeEcho().echo` (`@tests/helpers/fake-echo`): it records private and presence channels and delivers broadcasts (`broadcast(channel, event, payload)`), presence members (`here`, `joining`, `leaving`) and connection states (`changeState`); see `buddy-notifications.test.tsx`, `session-sync.test.tsx`.
- Charts: jsdom has no layout, so Recharts draws nothing until `Element.prototype.clientWidth` / `clientHeight` are stubbed (`exercise-progress-page.test.tsx`).
- Code that must also run outside the browser: put `// @vitest-environment node` first (see `lib/tags/auto-tag.test.ts`, which also uses `database/seeders/catalog.json` as its fixture, parsed with zod).
- Fake timers with user-event: `vi.useFakeTimers()`, `userEvent.setup({ advanceTimers: vi.advanceTimersByTime })` and `vi.stubGlobal("jest", { advanceTimersByTime: vi.advanceTimersByTime })`.
- Shell scripts are tested by running them with `bash` against a local fake HTTP server (needs `bash`, `curl`, `jq`).

Coverage: `npm run test:coverage` (text summary, HTML in `coverage/`).

## End-to-end

`npm run e2e` (`tests/e2e/session-sync.e2e.mts`) drives two members' phones (390 px) in two Chromium contexts against the running local stack: `go run . serve`, `go run . reverb:start` and `go run . queue:work --sleep=1`, with `APP_ENV=local` and `BROADCAST_CONNECTION=reverb` in `.env`, after `npm run build`. It signs in fresh users through `/dev/sign-in?email=…&name=…` (so it runs again on the same database), makes them buddies with a session, and checks presence, a new exercise, a set (< 2 s, "Logged by …", once on the phone that logged it), a note, a reorder, flight mode (`context.setOffline`: the offline notice, a set logged offline sent once back, the other's set shown), a completed status and an outsider's refused subscription; it prints one line per check and exits 1 on a failure. `E2E_BASE_URL` points it elsewhere. It uses the `playwright` library (no browsers are downloaded: `npx playwright install chromium` once if there is none) without traces. Not in CI yet: it needs the whole stack and a browser; E10-T01 brings the e2e suite to CI.

## Writing tests

- Each test arranges its own data; never rely on another test's leftovers or on order.
- New endpoint or rule → Go feature test. New client logic or component → Vitest test next to it.
- Keep tests lint- and type-clean (`npm run lint`, `npm run typecheck`, `gofmt`, `go vet`).
