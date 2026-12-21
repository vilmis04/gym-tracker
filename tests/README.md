# Tests

| Level                                | Tool                                       | Where                                            | Command                           |
| ------------------------------------ | ------------------------------------------ | ------------------------------------------------ | --------------------------------- |
| Feature (HTTP, database, broadcasts) | `go test` + `go.laravel.com` `laraveltest` | `tests/feature/*_test.go`                        | `go test ./...`                   |
| Unit, component                      | Vitest + React Testing Library + jsdom     | next to the code: `resources/js/**/*.test.ts(x)` | `npm test` · `npm run test:watch` |
| Scripts                              | Vitest (Node)                              | `tests/unit/scripts/`                            | part of `npm test`                |

CI runs all of them on every PR ([docs/ci.md](../docs/ci.md)).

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
                       session_lists_test.go (Sessions page: Upcoming, Invitations and their count, History pages),
                       session_invitations_test.go (accept / decline / leave endpoints, who sees which participants),
                       session_management_test.go (session page: edit, start / complete / reopen / cancel, invite, remove, LOCKED),
                       session_logging_test.go (session exercises, sets and notes: members only, D2, acting user, renumbering, edit lock, checks, exercise_usage),
                       session_exercises_test.go (session page's exercise list: add / remove / move endpoints, loggedExercises prop, LOCKED / cancelled),
                       session_sets_test.go (set endpoints: log / edit / delete for any member, idempotent client ids, validation, LOCKED / cancelled; Copy all batch: in order, all or none),
                       session_notes_test.go (note endpoint: any member, last save wins, blank deletes, 1000 characters, members only, editor's name on the page),
                       last_attempts_test.go (last attempt endpoint: D6, participants only, canOpenSession, 2-year load test with EXPLAIN),
                       home_test.go (Home: active session, Up next, pending counts matching their pages, onboarding),
                       app_test.go (locales, page head, preferences, channels, health, dev pages)
  helpers/             Vitest helpers: renderWithIntl(), stubInertiaPage() / createPage(), createTestUser()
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
- Broadcasts: `broadcasttest.New(client).AssertBroadcasted(func(e events.X, b broadcasttest.Broadcast) bool { … })`.
- Time: `client.FreezeSecond()`, `client.Travel(…)`.
- Seeded data: `client.Seed("catalog")` adds the exercise catalog (tags, machines, exercises) for the test; other tests start with an empty catalog.
- Tables of later epics: a test may create a stand-in in its own transaction (rolled back with it), as E06 did for `exercise_usage` until E08-T01 (now `recordExerciseUse` logs a real, dated set). A regular table, not a temporary one: Postgres won't let a temporary table reference a permanent one.
- Logged data (sets, notes, session exercises) is written as an acting user: the actions set it; raw SQL in a test calls `actAs(t, client, &user)` first (`session_logging_test.go`), or the triggers refuse (`GS006`). The setting lasts until the test's transaction ends.
- Load tests: `TestExerciseSearchIsFastWithTenThousandExercises` seeds 10 000 exercises and checks the search's p95; `TestLastAttemptsAreFastWithTwoYearsOfData` seeds 2 years of sessions for 10 users (`seedTwoYearsOfTraining`), checks the last attempt's p95 (< 50 ms) and logs the query's `EXPLAIN (ANALYZE, BUFFERS)` (`go test -run LastAttemptsAreFast -v ./tests/feature/`). `go test -short` skips both. Inside a test's transaction autovacuum can't run, so they flush the GIN indexes' pending lists and analyze the tables themselves.
- Dated sessions: `startSessionAt` (`last_attempts_test.go`) moves a session's start (and completion) to a given time; `pastSession` logs sets and notes in a completed session dated so (`pastLog`).
- Actions can be called directly with `client.Context()` (see `catalog_test.go`); their writes run as savepoints, so a rejected write (unique or foreign key violation) doesn't break the test's transaction.

## Unit and component tests

- Put `*.test.ts(x)` next to the code. Import `describe`/`it`/`expect`/`vi` from `vitest` (no globals).
- Query the DOM like a user: `getByRole` first, `getByText` next, test ids last; interact with `@testing-library/user-event`.
- No network, no server. `@inertiajs/react` is mocked in `tests/setup/unit.ts`: `usePage()` returns a guest page; set the page, user, props or flash with `stubInertiaPage({ url, user, props, flash })`, which also returns the `visit`, `get`, `reload` and `post` spies. `<InfiniteScroll>` is replaced by its markup (the items element and the `next` slot, with `hasMore` from the stubbed page's `scrollProps`), since the real one reads Inertia's own page.
- Translations: render with `renderWithIntl(ui, { locale: "en" })` (`@tests/helpers/render-with-intl`, default `lt`) to assert on the real texts.
- Live updates: pass a fake Echo to the component (see `buddy-notifications.test.tsx`).
- Code that must also run outside the browser: put `// @vitest-environment node` first (see `lib/tags/auto-tag.test.ts`, which also uses `database/seeders/catalog.json` as its fixture, parsed with zod).
- Fake timers with user-event: `vi.useFakeTimers()`, `userEvent.setup({ advanceTimers: vi.advanceTimersByTime })` and `vi.stubGlobal("jest", { advanceTimersByTime: vi.advanceTimersByTime })`.
- Shell scripts are tested by running them with `bash` against a local fake HTTP server (needs `bash`, `curl`, `jq`).

Coverage: `npm run test:coverage` (text summary, HTML in `coverage/`).

## Writing tests

- Each test arranges its own data; never rely on another test's leftovers or on order.
- New endpoint or rule → Go feature test. New client logic or component → Vitest test next to it.
- Keep tests lint- and type-clean (`npm run lint`, `npm run typecheck`, `gofmt`, `go vet`).
