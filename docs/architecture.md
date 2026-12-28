# Architecture

## Tech stack

| Concern | Choice | Notes |
|---|---|---|
| Backend | **[Laravel for Go](https://laravel.com/go)** (`go.laravel.com`) | One binary: web server, migrations, queue worker, Reverb |
| Frontend | **Inertia** + **React** + TypeScript, built with **Vite** | Server routes render Inertia pages; JSON endpoints for interactive actions |
| Auth | **Google** sign-in through `go.laravel.com/social` | Only Google; sessions in the database |
| Database | **PostgreSQL 16** | Migrations in Go (`database/migrations`) |
| Realtime | **Reverb** (WebSockets) + **Laravel Echo** in the browser | Events are broadcast through the queue |
| Styling | **Tailwind CSS** + CSS variables (design tokens) | See [design-system.md](design-system.md) |
| UI primitives | **shadcn/ui** (Radix) | |
| i18n | **use-intl** on the client, the same `messages/*.json` on the server | Locales `lt` (default), `en` |
| Validation | Laravel Go validation on the server, **zod** (`zod/mini` in the browser) for every response the browser reads | |
| Testing | `go test` with `laraveltest` (feature tests on Postgres), **Vitest** + Testing Library, **Playwright** end to end | See [tests/README.md](../tests/README.md) |
| Error tracking | **Sentry** (`@sentry/react` in the browser) | Optional; off without `SENTRY_DSN`; loads after the page (`lib/sentry/error-reporting`) |
| CI | GitHub Actions | [ci.md](ci.md) |
| Hosting | **Self-hosted Coolify**, Docker Compose (app, queue, reverb, Postgres) | [deployment.md](deployment.md) |

## System overview

```
┌──────────────┐  Google OAuth  ┌──────────┐
│   Browser    │ ─────────────▶ │  Google  │
│ Inertia app  │ ◀──────────────┤          │
└──┬────────┬──┘                └──────────┘
   │ HTTP   │ WebSocket (Echo, private users.{id})
┌──▼─────┐ ┌▼────────┐
│  app   │ │ reverb  │◀── publish ──┐
│ :8000  │ │ :8080   │              │
└──┬─────┘ └─────────┘         ┌────┴────┐
   │ SQL (sessions, cache, jobs)│  queue  │
┌──▼────────────────────────────┴─────────┐
│              PostgreSQL                 │
└─────────────────────────────────────────┘
```

## Request flow

- **Pages.** Every page lives under `/lt/…` or `/en/…` (`routes/web.go`: one route group per locale with `localization.Localized`, which keeps the `locale` cookie in step). A path without a locale redirects to the visitor's language: the cookie, then `Accept-Language`, then Lithuanian (`support/localization`). Handlers in `handlers/*` render an Inertia page from `resources/js/pages/*` with typed props; the page head (title, description, Open Graph) comes from `support/pagehead`.
- **Actions.** Interactive changes (`/actions/…`, signed in only) answer JSON in one contract, `support/result`: `{"ok": true, "data": …}` or `{"ok": false, "error": CODE}` with codes `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `VALIDATION`, `CONFLICT`, `LOCKED` (423: a session past its edit window), `TOO_MANY_REQUESTS` (429: over a rate limit), `UNKNOWN` that the UI translates. The browser calls them with `requestJson()` (`resources/js/lib/http`), which parses every response with a zod schema, and then reloads the page's props with Inertia.
- **Business rules** live in `actions/` (e.g. `SendBuddyRequest`, `AnswerBuddyRequest`, `SearchUsers`, `CreateExercise`, `UpdateExercise`, `ViewExercise`, `SearchExercises`, `SuggestExercises`, `ListLibraryExercises`, `ViewLibraryExercise`, `DeleteExercise`, `CreateSession`, `StartSession`, `ChangeSessionStatus`, `InviteToSession`, `FindSession`, `FindActiveSession`, `ListRecentLocations`, `ListUpcomingSessions`, `ListSessionInvitations`, `CountPendingSessionInvitations`, `ListSessionHistory`, `ListTrainingSessions`, `ListAgenda`, `FindLastCompletedSession`, `FindHomeSessions`, `FindOnboardingProgress`, `AddSessionExercise`, `RemoveSessionExercise`, `MoveSessionExercise`, `LogSet`, `LogSetWithID`, `UpdateSet`, `DeleteSet`, `SaveSessionExerciseNote`, `ListSessionLog`, `ViewSessionLog`, `ViewSessionLastAttempts`, `ViewExerciseProgress`, `ListLoggedExercises`, `ViewSessionSummary`, `ViewTrainingOverview`, `ListExerciseOverviews`), called by handlers and covered by feature tests. A page whose sections need independent queries loads them concurrently with `task.Run` (`handlers/home`: one query per section, all in the initial props). Checks that refuse a request (404, 403) come before `task.Run`, not inside it: the first error cancels the other queries, and a cancelled query closes its database connection, the only one a test has.
- **Metrics** (E08-T08, E09-T01): one definition of the estimated 1RM, personal bests, personal records and a session's metrics (top set, volume, reps, sets) in TypeScript (`resources/js/lib/metrics`) and SQL (`estimated_one_rep_max()`, `actions.PreviousBestsSQL`, `actions.buildSessionMetricsSQL`), run against the same cases (`tests/fixtures/metrics/`). On the session page the server answers each lifter's best before the session and the page marks the sets that beat it, so a record shows while it saves and every member sees the same after a reload. Progress is computed by the server (`ViewExerciseProgress`, `ViewSessionSummary`): queries in `actions/` with their access rule, not database functions. The browser only formats those numbers (`pages/SessionSummary.tsx`, `/progress/session/{id}`). The exercise progress page (`pages/ExerciseProgress.tsx`, `/progress/exercise/{id}`) gets the whole history at once and filters it by the time range, in the user's time zone, in the browser: metric and range are only in the URL. It is the one page that imports Recharts, which stays in its chunk; the sparklines and the activity heatmap are plain SVG and HTML. The progress overview (`pages/Progress.tsx`, `/progress`, E09-T05) loads three queries at once: `ViewTrainingOverview` (numbers and heatmap, also for Home), `ListExerciseOverviews` and `ListTrainingSessions`; tab and order are only in the URL. Its tag filter (`?tags=legs,back`, E09-T06) is read by both sides: the browser filters the exercises by the tags they carry, the server the volumes, matching days and sessions, so a changed tag reloads only `trainingOverview` and `sessions` (`useOverviewSelection()`). `actions.ReadTagSlugs` drops unknown slugs, here and in the library. Months, weeks and days are the reader's (`localization.Location`, from the time zone cookie). History's exercise and PR counts come from the same `buildSessionMetricsSQL` (`actions.SessionHistorySQL`).
- **Auto-tagging** (E06-T05) is a pure TypeScript function (`autoTag()`, rules in `resources/js/lib/tags/rules.ts`) the form calls as the user types; it sends each tag with its source (`auto` / `manual`) and the server only checks the slugs are seeded tags and the source is valid. The server doesn't recompute suggestions: the source grants nothing, and one rule file stays the only place to edit.

## Authentication & authorization

1. "Continue with Google" goes to `/auth/google/redirect`; the callback (`handlers/sociallogin`) finds the user by Google id, or links an existing user without a Google id by **verified** email, or creates one with the page's language. An unverified email, a denied consent or an email of a user with another Google account returns to sign-in with an error.
2. `auth.Authenticate` protects the signed-in pages and every `/actions/…` endpoint; guests go to `/{locale}/sign-in`. `auth.RedirectIfAuthenticated` sends signed-in users from the landing and sign-in pages to Home.
3. Signing out (`POST /sign-out`) ends the session and rotates the remember token.
4. Authorization is in the actions: a user only answers requests sent to them, only removes their own connections, and search never returns emails or the user themselves. The exercise catalog is readable by every signed-in user; only an entry's creator changes or deletes it, and seeded entries nobody does. A machine's name is unique in every language (its translations count), so creating a machine that exists selects it instead. A gym session is visible to its accepted participants and invitees only (anyone else gets `NOT_FOUND`); its owner edits, invites (buddies only, checked only at invite time) and removes, any member starts, completes and reopens it (reopen only within 7 days of completing), and only the owner cancels; a cancelled session takes no more changes. Only the invitee accepts or declines their invitation; an accepted participant other than the owner can leave (and no longer sees the session); only the owner sees who declined, left or was removed. Database triggers keep the lifecycle and the invitation states valid whoever writes (see [data-model.md](data-model.md#gym_sessions)). What members log (exercises, sets, notes) is read and written by members only, for any member (D2), while the session is editable; each logging action runs as the **acting user** (`set_config('app.acting_user_id', …)` in its transaction), and triggers repeat the checks and fill `added_by` / `recorded_by` / `updated_by` from it (see [data-model.md](data-model.md#logged-data-e08-t01)). Progress is of the user's own sessions; someone else's shows only for sessions both are accepted participants of (D8).
5. **Preferences.** Language and theme apply on the device first (locale in the URL and cookie, theme in local storage), then `PATCH /actions/preferences` saves them on the user. The first page after a sign-in gets a `signedIn` flash with the saved preferences, which `ApplySavedPreferences` applies on that device, or saves the device's choice when the user never chose.

6. **Deleting the account** (E10-T05, `DeleteAccount`): one transaction that locks the user's sessions, then the user, so nothing can be added meanwhile. Owned sessions go to the participant who joined first; the triggers accept a new owner only while `app.deleting_user_id` names the old one. It signs out every browser. The rules: [privacy.md](privacy.md#deleting-an-account).

## Installed app

The app can be installed on a phone's home screen (E10-T06). It needs a connection: nothing is logged offline.

- **Manifest**: `public/app-{lt,en}.webmanifest`, linked by the page head in the page's language (`share` in `bootstrap/app.go`). Both have the same `id`, so they are one app. Icons, splash screens and manifests are written by `npm run web-app:images` from the design tokens and messages; a unit test fails when the committed files are out of date.
- **Service worker** (`public/service-worker.js`, registered by `RootLayout`): answers only `/build/assets/…` from its cache. Those files have their content's hash in the name, so a kept one is never outdated. Pages, Inertia responses and `/actions/…` hold personal data and never go through it; keep it so. The build's version is in the worker's address: a deploy installs a new worker, which takes over when the app's old pages are closed and deletes the old cache.
- **Hint** (`features/install-hint`): `isInstallHintDue` is true on Home from the second completed session until `users.install_hint_shown_at` is set. The browser claims it (`POST /actions/install-hint/claim`) when the card is on the screen, and only the first claim shows it. Computers, browsers that can't install the app and the installed app don't claim it.

## Realtime

Buddy connection changes dispatch an event (`events/buddies.go`) that is broadcast **through the queue** to the private channels `users.{id}` of both users. `routes/channels.go` authorizes a channel only for its own user (`POST /broadcasting/auth`). In the browser `BuddyNotifications` (mounted by the signed-in layout) listens with Echo, reloads the page's props (throttled, and again when the tab returns or the socket reconnects, since missed events are not replayed), and shows a toast for a new request or an accepted one.

When someone deletes their account, `BuddyAccountDeleted` (an empty payload) makes their buddies' pages reload, and sessions that can still change get a `SessionChanged` without an actor.

A gym session is synced live between its accepted members (E08-T07). Every write in `actions/session_logging.go` and `actions/sessions.go` (exercises added, moved, removed; sets; notes; status and details; invitations, leaving, removal) dispatches `events.SessionChanged` (`{sessionId, change, actorId, sessionExerciseId, setIds, participantId}`: ids only) inside its transaction, so it goes out only after the commit, through the queue, to the **presence channel** `presence-sessions.{id}`. `routes/channels.go` lets a user join it only while they are an accepted member (`sessions.ChannelMember` → `actions.IsSessionMember` → `is_session_member()`); the member info is the user id. `requestJson()` sends the tab's socket id (`X-Socket-ID`) and the event is sent with `broadcast.ToOthers`, so the tab that made the change doesn't get its own echo. In the browser `useSessionSync` (mounted by `pages/Session.tsx`) reloads `loggedExercises` (and the session's own props for status and participant changes), throttled to one reload per 500 ms, and again on focus, `online` and a reconnect; `useSetLog` and `useNoteLog` keep this device's pending changes on top of a reload. What failed to save while offline is sent again when the browser is back online, and after 1, 3 and 10 seconds more (`useRetryWhenOnline`), because `online` often comes before requests get through. Such reloads go through `reloadInBackground()` (`lib/inertia`), which drops a network error instead of reporting it: the next reload catches up. The channel's presence list is the "Here now" avatars; "Offline – changes will sync" shows while the browser or the socket is offline. To stay under 2 s the queue worker polls every second (`queue:work --sleep=1`).

## Code structure

```
main.go, bootstrap/        app setup (providers, middleware)
routes/                    web.go (pages, actions, dev pages), throttles.go (rate limits), api.go (/api/health, /api/health/queue), channels.go
handlers/<area>/           HTTP handlers → Inertia pages or JSON results
actions/                   business rules (buddies, exercise catalog, exercise and machine search, gym sessions, session logging, session sync: IsSessionMember, session metrics and progress, account export and deletion, retention, install hint, success metrics, health)
commands/                  account:delete and metrics:success, run by hand on the server
models/                    User, BuddyConnection, Machine, Exercise, Tag, GymSession, SessionExercise, SessionSet, SessionExerciseNote
events/ listeners/ jobs/   broadcast events and queue wiring
database/                  migrations, factories, seeders (catalog.json: the seeded exercise catalog; demo: local training data; demo-load: ten times that), schema
services/                  app services and config from env (Reverb client, Sentry, privacy contact, dev pages)
support/                   localization, pagehead, result, respond, security (headers and CSP)
messages/{lt,en}.json      UI text for client and server; `npm run i18n:check` keeps them in sync
resources/
  css/app.css              Tailwind + design tokens
  js/app.tsx               Inertia entry (providers, Echo, Sentry)
  js/pages/                one component per Inertia page
  js/layouts/              root and signed-in layouts
  js/components/           ui/ (shadcn), common/ (app shell, preferences, language, theme)
  js/features/<feature>/   components and client logic of a feature
  js/lib/                  http, web-app (service worker, install prompt), lazy (chunks loaded on demand), i18n, formatting, utilities, tags (auto-tagging rules), metrics (E09-T01 definitions, mirrored in SQL)
tests/feature/             Go feature tests
tests/unit/                Vitest tests of scripts
tests/e2e/                 Playwright tests: two members' browsers against the whole stack
```

## Conventions

- **No hard-coded UI strings**: every text is a message key; CI fails on missing ones.
- **No hard-coded colors**: design tokens only (`npm run check:colors`).
- **Dates** are stored in UTC and formatted with `useFormat()` (`resources/js/lib/i18n/format`); the browser writes its time zone to the `TIME_ZONE` cookie so server and client agree.
- **Schema** changes only through new migrations; they run when the app starts, so keep them backwards compatible with the running version.
- **Accessibility**: WCAG 2.1 AA; every interactive element is keyboard reachable and labeled; `PageAnnouncer` (root layout) announces each Inertia visit. axe and keyboard, zoom and motion tests run in `npm run e2e` ([accessibility.md](accessibility.md)).
- **Security headers and rate limits**: an inline script needs `nonce="{{cspNonce}}"`, a new outside host goes into the policy in `support/security`, and an endpoint that scripts could abuse gets a limit from `routes/throttles.go`. A new endpoint that takes an id must be tried with someone else's in `tests/feature/access_control_test.go` ([security-review.md](security-review.md)).
- **First load**: what a page only needs after a press loads on demand (`resources/js/lib/lazy`); `npm run check:bundle` holds the session page under 200 kB of JavaScript ([performance.md](performance.md)).

## Environments

| Env | App | Database | Realtime |
|---|---|---|---|
| Local | `go run . serve` + `npm run dev` | local Postgres | `go run . reverb:start` (optional) |
| Production | Coolify Docker Compose | `db` service in the same stack | `reverb` service behind Coolify's proxy |

Configuration comes from environment variables, documented in `.env.example`.

## Non-functional requirements

| Area | Target |
|---|---|
| Performance | LCP < 2.5 s on a mid-range phone (4G); what is met and measured: [performance.md](performance.md) |
| Availability | One server; app containers are stateless, so recovery = redeploy the last good commit. Containers are checked at `/up`; uptime monitoring uses `/api/health` (with the database) and `/api/health/queue`. Nightly backups, restored by a tested script ([deployment.md](deployment.md#database-backups)) |
| Security | Every action authorizes the user; rate limits and a strict Content-Security-Policy; no secrets in the image or the client bundle ([security-review.md](security-review.md)) |
| Privacy | Users see only their own data and their buddies' public profile; search never shows emails. Users export their data and delete their account in Settings ([privacy.md](privacy.md)) |
| Accessibility | WCAG 2.1 AA, contrast checked in both themes |
| Observability | Sentry (release = commit SHA, same as `/api/health`), container logs in Coolify; alerts in [deployment.md](deployment.md#monitoring) |
