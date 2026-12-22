# Gym Tracker

Track gym sessions together with your gym buddies: log weights, reps and notes for everyone in the session and follow progress over time.

Stack: [Laravel for Go](https://laravel.com/go) (Postgres, Google sign-in, Reverb) · Inertia + React · Tailwind. Languages: EN / LT. Light and dark themes. Self-hosted on Coolify.

See [docs/](docs/README.md) for the product vision, architecture, data model, design system, roadmap and backlog.

## Prerequisites

- **Go 1.27** (the version in [`go.mod`](go.mod))
- **Node.js 22** (LTS, 22.22.2 or newer; pinned in [`.nvmrc`](.nvmrc)) and npm 10+
- **PostgreSQL 16** (local install or `docker run -p 5432:5432 -e POSTGRES_HOST_AUTH_METHOD=trust postgres:16-alpine`)
- Docker, only to build the production image

## Getting started

```bash
git clone https://github.com/vilmis04/gym-tracker.git
cd gym-tracker
npm ci
cp .env.example .env               # then fill in values (see below)
go run . key:generate --force      # writes APP_KEY into .env
createdb gym_tracker               # or point DATABASE_URL at another database
go run . migrate --seed            # tables, the exercise catalog, a test user with buddies, demo users with training
```

Then run the Go server and Vite (two terminals):

```bash
go run . serve
```

```bash
npm run dev
```

Open [http://localhost:8000](http://localhost:8000): it redirects to `/lt` or `/en` (your browser language) and shows the landing page. With `APP_ENV=local`, [/dev/sign-in](http://localhost:8000/dev/sign-in) signs you in as the seeded `test@example.com` without Google (`?email=` picks another seeded user, e.g. `demo@example.com` with six months of training; with `&name=` a missing one is created, for browser scripts). Real Google sign-in needs `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` ([Authentication](#authentication-google)).

Live updates (buddies, and a session between its members) need Reverb and a queue worker: set `BROADCAST_CONNECTION=reverb` and the `REVERB_APP_*` values in `.env`, then also run `go run . reverb:start` and `go run . queue:work --sleep=1`. With `BROADCAST_CONNECTION=log` the app works the same, and pages update when they reload.

## Scripts

| Command                      | What it does                                                                                                               |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `go run . serve`             | Serve the app on port 8000 (`SERVER_PORT`)                                                                                 |
| `go run . migrate`           | Run pending migrations (`--seed` seeds, `migrate:fresh --seed` rebuilds and reseeds)                                       |
| `go run . db:seed catalog`   | (Re)seed the exercise catalog from `database/seeders/catalog.json`; idempotent, deploys run it                             |
| `go run . db:seed demo`      | Six months of training for three buddies (`demo@example.com`, …), up to last week; repeatable, local only                  |
| `go run . db:seed demo-load` | Ten times the demo data, to measure performance with (docs/performance.md); local only                                     |
| `go run . queue:work`        | Run queued jobs (broadcasts)                                                                                               |
| `go run . metrics:success`   | Print the success metrics as totals ([docs](docs/deployment.md#success-metrics))                                           |
| `go run . account:delete`    | Delete accounts by id, as their owners can in Settings                                                                     |
| `go run . reverb:start`      | WebSocket server for live updates (port 8080)                                                                              |
| `go test ./...`              | Go feature tests (needs Postgres; see [Tests](#tests))                                                                     |
| `npm run dev`                | Vite dev server (hot reload)                                                                                               |
| `npm run build`              | Build assets into `public/build`                                                                                           |
| `npm run docker:build`       | Build the production image `gym-tracker` ([Docker](#docker))                                                               |
| `npm run lint`               | ESLint; fails on any warning                                                                                               |
| `npm run typecheck`          | `tsc --noEmit`                                                                                                             |
| `npm run format`             | Format with Prettier (sorts Tailwind classes); `format:check` only checks                                                  |
| `npm run check:contrast`     | WCAG contrast of the key design-token pairs in both themes                                                                 |
| `npm run check:colors`       | Fail on raw hex/`rgb()`/`hsl()` colors in `resources/` outside `resources/css/app.css`                                     |
| `npm run i18n:check`         | Missing keys, empty values and ICU errors in `messages/*.json`                                                             |
| `npm test`                   | Frontend unit and component tests (Vitest + Testing Library, jsdom)                                                        |
| `npm run test:coverage`      | The same with a coverage report in `coverage/`                                                                             |
| `npm run og:images`          | Screenshot the link preview images into `public/og-image-{lt,en}.png` ([Link previews](#link-previews))                    |
| `npm run web-app:images`     | Draw the icons, splash screens and manifests of the installed app ([docs](docs/architecture.md#installed-app))             |
| `npm run load-test`          | Virtual users logging sets, with response times ([docs](docs/performance.md#on-the-server-to-do))                          |
| `npm run smoke-check -- URL` | Check a deployment from outside: health, HTTPS, headers, languages, privacy contact; only reads                            |
| `npm run e2e`                | End-to-end tests: two members training together, on the full running stack ([tests/README.md](tests/README.md#end-to-end)) |

Before opening a PR run `npm run lint && npm run typecheck && npm run format:check && npm run check:contrast && npm run check:colors && npm run i18n:check && npm test && npm run build && go vet ./... && go test ./...`.

## CI

Every pull request and push to `main` runs lint, typecheck, formatting, the design-token checks, translations, the asset build, frontend unit tests, `go vet` and the Go tests against Postgres, the end-to-end tests, and builds and smoke-tests the Docker image. See [docs/ci.md](docs/ci.md).

## Docker

```bash
npm run docker:build
docker run --env-file .env -e DATABASE_URL=postgres://… -p 8000:8000 gym-tracker
```

One image runs every process: `./app` serves (port 8000), `./app queue:work` runs jobs, `./app reverb:start` serves WebSockets (port 8080), `./app migrate --force` migrates. Settings are read from the environment at runtime, so the same image runs anywhere. [`docker-compose.yml`](docker-compose.yml) is the production stack.

## Deployment

Coolify deploys `docker-compose.yml` (app, queue worker, Reverb and Postgres) after CI passes on `main`; the app container migrates before it serves. Setup, environment variables, rollback and backups: [docs/deployment.md](docs/deployment.md).

## Backend

[Laravel for Go](https://laravel.com/go) (`go.laravel.com`). Its guides are in the module (`go doc`, or `$(go env GOMODCACHE)/go.laravel.com@v0.3.0/docs`), and `.agents/skills/` has the agent skills that ship with it.

| Path                    | What lives there                                                                    |
| ----------------------- | ----------------------------------------------------------------------------------- |
| `main.go`, `bootstrap/` | Application setup: middleware, shared Inertia props, head defaults                  |
| `routes/`               | `web.go` (pages per language, `/actions/*` JSON endpoints), `api.go`, `channels.go` |
| `handlers/`             | One package per page or endpoint group                                              |
| `actions/`              | Buddy rules (requests, cooldown, search, invites), exercise catalog and search      |
| `models/`, `database/`  | Models, migrations, factories, seeders (`catalog.json`: seeded exercise catalog)    |
| `events/`               | `BuddyConnectionChanged`, broadcast on `private-users.{id}`                         |
| `support/`              | Localization (`/lt`, `/en`, locale cookie), JSON results, head helpers              |
| `messages/`             | Translations, shared by Go (page titles) and React                                  |

The signed-in pages fetch JSON endpoints under `/actions` (`support/result`: `{ "ok": true, "data": … }` or `{ "ok": false, "error": "VALIDATION" | "NOT_FOUND" | … }`); `resources/js/lib/http/request-json.ts` calls them with the CSRF token and checks the answer with zod.

## Authentication (Google)

Google is the only sign-in (`go.laravel.com/auth/social`). In the [Google Cloud console](https://console.cloud.google.com/apis/credentials) create an OAuth client ID of type "Web application" with the authorized redirect URI `${APP_URL}/auth/google/callback`, and put its ID and secret in `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`. A user is found by their Google account ID, else by verified email, else created; name, email and photo follow Google on every sign-in. Sessions live in the database; "remember me" keeps users signed in, and signing out ends remember-me logins on all devices.

## Live updates (Reverb)

A buddy request, acceptance, decline or removal broadcasts `BuddyConnectionChanged` to both users' private channels through the queue. The browser listens with Laravel Echo (`resources/js/features/buddies/components/use-buddy-notifications.ts`), reloads the page's props and shows a toast for new requests and accepted ones. The browser learns where Reverb is from the server's shared props (`REVERB_CLIENT_*`, falling back to `REVERB_*`).

## Error tracking (Sentry)

Optional. With `SENTRY_DSN` set, the browser reports errors to Sentry (`resources/js/lib/sentry/`), with emails, tokens and cookies scrubbed. `ENABLE_TEST_ERROR_PAGE=true` serves `/debug/error` to check it (`?throw=server` fails on the server).

## Tests

- **Go:** `go test ./...`. Feature tests in `tests/feature` send requests through the whole app (Google sign-in faked, broadcasts recorded) against copies of the database `DATABASE_URL` names (`gym_tracker_test_N`, created automatically).
- **Frontend:** `npm test`. Component tests render with real messages (`tests/helpers/render-with-intl.tsx`) and a stubbed Inertia page (`tests/helpers/inertia-page.ts`).
- **End-to-end:** `npm run build && npm run e2e`. Playwright starts the app, Reverb and a queue worker and runs a shared workout with two users on a phone and on desktop.

See [tests/README.md](tests/README.md).

## Design tokens and dev pages

Colors, type, radius and spacing are CSS variables in [`resources/css/app.css`](resources/css/app.css) ([docs/design-system.md](docs/design-system.md)). With `APP_ENV=local` (or `ENABLE_DEV_PAGES=true`) the server also serves [/dev/tokens](http://localhost:8000/dev/tokens), [/dev/ui](http://localhost:8000/dev/ui) and [/dev/format](http://localhost:8000/dev/format).

## Link previews

The landing page's `og:image` is `public/og-image-{locale}.png`, a screenshot of `/dev/og-image/{locale}`. After changing the card, its messages or the tokens, run `npm run og:images` against the local server (needs `npx playwright install chromium` once) and commit the PNGs.

## Project structure

```
actions/ bootstrap/ events/ handlers/ models/ routes/ support/   Go application
database/        migrations, factories, seeders
messages/        lt.json, en.json
resources/css    app.css (design tokens, Tailwind)
resources/js     pages/ (Inertia pages), layouts/, components/, features/, lib/
resources/views  app.html (the HTML shell)
public/          favicon, link preview images, the installed app's manifests, icons, splash screens and service worker; build/ is generated
tests/           feature/ (Go), unit/ + helpers/ + setup/ (Vitest), e2e/ (Playwright)
scripts/         design-token, translation, OG image and deploy scripts
```
