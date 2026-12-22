# Performance

What was measured in E10-T03, the rules that keep it so, and how to measure again. All numbers are from **December 2026 on one machine** (4 vCPU Intel Xeon at 2.3 GHz): the production build in the containers of [`docker-compose.yml`](../docker-compose.yml) with its limits, behind Traefik 3.8 set up as Coolify does (HTTPS, gzip). Not yet measured on the real server: see [On the server](#on-the-server-to-do).

## Loading a page

The session page is budgeted at **200 kB of first-load JavaScript** (gzipped): the app, the page and its language's messages with all their static imports. `npm run check:bundle` measures every page in the build and fails in CI when one is over its budget (`FIRST_LOAD_BUDGETS` in [`scripts/bundle/first-load.mts`](../scripts/bundle/first-load.mts)).

| Page | Before | Now |
|---|---|---|
| Session | 333.6 kB | **189.4 kB** |
| Progress overview | 298.7 kB | 204.2 kB |
| Home | 291.2 kB | 192.1 kB |
| Landing | 252.9 kB | 158.4 kB |
| Exercise progress (Recharts, only here) | 418.1 kB | 320.0 kB |

Since E10-T05 every page is about 2.5 kB larger (session page: 192.0 kB): the privacy policy's text is part of the messages. The installable app (E10-T06) added 0.4 kB (session page: 192.4 kB, Home: 195.2 kB); the install hint's card loads only when it is due.

What moved out of the first load, and when it arrives:

| Part | Loads |
|---|---|
| Echo and Pusher (26 kB) | right after the page has rendered |
| Sentry (33 kB) | when the page rests, or at once when there is an error to report; errors before that wait and are handed over |
| Menus, confirmations, the session's sheets, the exercise picker and form, sonner | when the page rests, or with the first press |
| The other language's messages | with a visit in that language |
| The ICU parser (8 kB) | never: the build compiles the messages (`scripts/i18n/compile-messages.mts`) |
| zod's method API | never: the browser's schemas use `zod/mini` |

Lighthouse 13.9 (mobile, medians of 5 runs, signed in with five years of history):

| Page | Simulated throttling (Lighthouse's default): score · LCP | | Applied throttling: score · LCP | |
|---|---|---|---|---|
| | Before | Now | Before | Now |
| Landing | 100 · 0.9 s | 100 · 0.9 s | 86 · 3.3 s | 94 · 2.52 s |
| Home | 94 · 0.9 s | 99 · 0.9 s | 79 · 4.0 s | 89 · 3.1 s |
| Session | 94 · 0.9 s | 97 · 0.9 s | 77 · 4.3 s | 87 · 3.2 s |
| Progress | 90 · 1.0 s | 94 · 0.9 s | 79 · 4.0 s | 86 · 3.4 s |

**The applied column is the honest one for a first visit.** Every page is drawn by JavaScript, and the simulation doesn't count the deferred scripts its first paint waits for. Applied throttling (`--throttling-method=devtools`: 562 ms per request, 1.5 Mbit/s, CPU 4× slower) does, so the goal of LCP under 2.5 s is **not met there on the three signed-in pages**, and the landing page just misses it. Later visits load no JavaScript at all (next section). What is left is one 150 kB chunk of React and Inertia; the next steps would be Brotli-compressed assets (about 35 kB less) or server-side rendering, which needs a Node process beside the app.

## Static files

- Vite's files (`/build/assets/…`) have a hash in their name and are answered with `Cache-Control: public, max-age=31536000, immutable` (`publicFiles` in `bootstrap/app.go`). The service worker keeps them too, so they survive the browser clearing its HTTP cache ([architecture.md](architecture.md#installed-app)).
- `/service-worker.js` and the manifests are answered with `Cache-Control: no-cache`: a browser must notice a new one. Pages and the other public files have no such header.
- The app doesn't compress; Coolify's proxy does (*Enable gzip compression*, on by default: keep it on).

## Database

The `demo-load` seeder makes ten times the demo data: 30 lifters with 5 years each, 11 200 sessions and 180 000 sets. On it, `TestReadsAreFastWithTenTimesTheDemoData` holds every query a page or endpoint reads with under 150 ms at the p95.

- Slowest queries (p95 of 50): training sessions by tag 35 ms, the training overview 32 ms, the history tab 23 ms; everything else under 20 ms. Whole pages take up to 90 ms (the progress overview with a tag filter).
- **No index was missing.** `EXPLAIN (ANALYZE, BUFFERS)` shows sequential scans of `gym_sessions` and `session_exercises` only where a lifter owns a tenth of the table, where Postgres rightly prefers them.
- `session_sets_user_id_created_at_index` wasn't used once in the run. It is kept; drop it if production's `pg_stat_user_indexes` agrees.

## Load

`npm run load-test` lets virtual users train at once: each opens Home, starts a session, logs a set about every 3 s (a real pause is a minute or more) and opens the session and progress pages in between.

With 20 users for 90 s, the stack held to two CPU cores (the recommended server) and the test on the other two:

| | Measured | Limit in `docker-compose.yml` |
|---|---|---|
| Logging a set, round trip | p50 9 ms, **p95 16 ms**, max 71 ms (without a real network) | goal: p95 under 300 ms |
| `app` | CPU 5 % (peak 18 %), memory 18 MiB | 1 CPU, 256 MiB |
| `db` | CPU 15 % (peak 38 %), memory 168 MiB | 1.5 CPU, 1 GiB |
| `queue` | CPU 1 % (peak 10 %), memory 9 MiB | 0.5 CPU, 256 MiB |
| `reverb` | CPU 0.4 % (peak 4 %), memory 8 MiB | 0.5 CPU, 256 MiB |
| All, with the proxy | 22 % of two cores' 200 % (peak 74 %) | |

100 users at the same pace still log a set in 34 ms (p95), with all services at 73 % of 200 % on average. The virtual users don't open WebSockets, so `reverb` was idle apart from the broadcasts it received.

The limits are several times what was needed: they keep a runaway service from taking the server down, not the app small. `GOMEMLIMIT` makes Go collect garbage harder before it reaches `mem_limit`. Together the services may use 1.75 GiB, which leaves a 4 GB server room for Coolify and the builds.

## Rules that keep it so

- Something a page only needs after a press goes behind `createLazyModule()` (`resources/js/lib/lazy/`) with `useLazyModule()`; where the opened thing brings its own trigger, `useModuleOnceOpened()`, so a button in focus isn't replaced. Not `React.lazy`: a chunk that can't load would take the page down. Say `ui.loadFailed` in a toast instead.
- Import menus, confirmations and toasts from `components/ui/{dropdown-menu,confirm-dialog,toast}`, not the files they load.
- Schemas in `resources/js` come from `zod/mini`; tests and scripts use `zod`.
- Report errors with `reportError()` / `reportMessage()` (`lib/sentry/error-reporting`), and import neither `@sentry/react` nor `laravel-echo` elsewhere, except as types.
- Recharts stays in the exercise progress page.
- A new query over logged data gets a line in `demo_load_test.go`.

## Measuring locally

```bash
npm run build && npm run check:bundle
go run . db:seed demo-load   # local only
npm run load-test            # the app on :8000 with APP_ENV=local; --users 20 --seconds 60 --pause 3
```

## On the server (to do)

Not possible from the repository; about half an hour, best on a staging copy of the stack:

1. **Lighthouse.** In Chrome's DevTools, in a window without extensions: *Lighthouse → Mobile → Performance* on the landing page, Home, a session and Progress, three runs each. Then again with *DevTools throttling*. Write the medians into the table above.
2. **Load.** Sign in with a **test account** (the sessions it makes are cancelled, but stay in the database), copy the value of the `laravel_session` cookie from DevTools → Application, and run from a computer near your users:

   ```bash
   LOAD_TEST_SESSION_COOKIE='<value>' npm run load-test -- https://<domain> --users 20 --seconds 90
   ```

   It exits with 1 when logging a set takes over 300 ms at the p95. Sign the account out afterwards.
3. **Meanwhile on the server:** `docker stats` (CPU is in percent of one core; compare it and the memory with the limits). All services together should stay under 70 % of the server.
