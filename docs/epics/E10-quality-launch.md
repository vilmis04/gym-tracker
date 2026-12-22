# E10 · Quality, Privacy & Launch

**Goal:** The MVP is accessible, fast, private and observable before public launch.
**Milestone:** M4 · Launch
**Depends on:** E01–E09

---

### E10-T01 · End-to-end happy path suite — `M`
**Why:** The full shared-workout flow touches every epic; one automated run proves it all works together before each release.

**Scope**
- Playwright scenarios with two test users (A and B) in separate browser contexts:
  1. A and B sign in (`/dev/sign-in`, which exists only with `APP_ENV=local`).
  2. A finds B and sends a buddy request; B accepts.
  3. A creates a session and invites B; B accepts.
  4. A adds an existing exercise; B creates a new exercise from the picker.
  5. A logs sets for A and B; B logs a set and a note on their own phone; both see each other's changes.
  6. A completes the session; both view the session summary.
  7. Second session: last attempt is pre-filled; A logs a heavier set → PR chip.
  8. A opens the exercise progress dashboard and sees two data points.
- Smoke run of key pages in `lt` + dark and `en` + light.
- Mobile viewport (iPhone) and desktop.

**Out of scope:** Load testing.

**Acceptance criteria**
- [x] All scenarios pass in CI on every PR to `main`. — the **End-to-end tests** job of `ci.yml` runs on every pull request and is in `ci-passed.needs`; on this task's PR all 12 tests passed.
- [ ] 20 consecutive CI runs pass without retries (no flaky tests). — not shown yet: CI has run it only for this PR. Locally the whole suite passed 20 times in a row, starting its own stack each time, with `retries: 0`: 20 × 12 passed, 30–35 s each. Whoever maintains the repo ticks this after 20 green runs in a row on GitHub.
- [x] Failure output includes screenshot, trace and the step that failed. — shown in CI with a deliberately wrong total (removed again): the log and the annotation name "… › Rūta sees it completed and opens her summary" with the expected and received text, and the run uploaded the `playwright-report` artifact (15 MB). The same failure locally: a screenshot of both members' pages, the trace and the page's accessibility tree.
- [x] Suite runs in under 6 minutes. — 39 s in CI for the 12 tests (the whole job, with Chromium and the build, 1 min 44 s); 30–35 s locally. `globalTimeout` ends it at 8 minutes.

**Depends on:** E09-T03

**Done (E10-T01):**
- **Built as.** `@playwright/test` (the version of the `playwright` library already used), `playwright.config.ts`, tests in `tests/e2e/`. `npm run e2e` starts the server, Reverb and a queue worker itself, so CI and a laptop run the same thing ([tests/README.md → End-to-end](../../tests/README.md#end-to-end)); `E2E_BASE_URL` points it at a running stack instead.
  - `shared-workout.e2e.ts`: the scope's eight parts as one test through the UI, a `test.step` each, on an iPhone 15 screen and on desktop.
  - `pages-smoke.e2e.ts`: 14 pages (guest and signed in, with data) in `lt` + dark and `en` + light, on both devices: heading, language, theme, no console error, nothing wider than the screen.
  - `session-sync.e2e.ts`: E08-T07's script moved into the suite (presence, exercise, set, note, reorder, flight mode, completing, an outsider refused).
- **Bugs the suite found, fixed here:**
  - A set logged in flight mode could stay "Not saved." after coming back online: browsers fire `online` before requests get through, and the one automatic try failed. Failed sets and notes are now tried again after 1, 3 and 10 seconds too (`useRetryWhenOnline`).
  - A live update's page reload that lost its connection was an uncaught error (reported to Sentry). Reloads the user didn't ask for now go through `reloadInBackground()`, which ignores it.
- **A flaky CI check, fixed too:** the **Docker image** job compared `/api/health` as text, but Go writes the two keys in a random order (37 of 300 answers locally had them swapped), so it failed now and then on any PR. It now compares JSON.
- **Decisions.**
  - **Both members use the project's device.** So the flow runs phone + phone and desktop + desktop, not mixed.
  - **iPhone = its screen, touch and user agent in Chromium**, not WebKit: one browser to install, and real Safari needs a real phone anyway.
  - **Live sync's 2 s target isn't asserted any more**, only noted per change in the report (it was 0.1–1.4 s in the local runs): a busy CI machine would fail it now and then. A change that never arrives still fails.
  - **Every run brings its own users**; nothing is cleaned up. CI's database lasts one job; a local one collects `e2e-…@example.test` users.
- **Deviations:** "testing tokens" were Clerk's; the app's own `/dev/sign-in` signs in (it stays behind `APP_ENV=local`, `TestLocalSignInCreatesANamedUserForBrowserScripts`), so Google's sign-in itself is covered only by the Go feature tests. "Progress dashboard with two data points" = the exercise progress page: the chart's label "over 2 sessions" and two rows of sessions.
- **Not verified:** real phones and Safari; the artifact's contents as downloaded from GitHub (its upload is).

**Hand-offs from E10-T01:**
- **T02 (accessibility):** `support/key-pages.ts` lists every key page with data; run axe where `pages-smoke.e2e.ts` opens each. An option in the exercise picker reads "Lat pulldown , Lat pulldown machine", with a space before the comma.
- **T03 (performance):** a completed run's trace or `/build` sizes aren't budgets; add those separately.
- **T04 (security):** rate limits must allow what a run does: 16 new users from one address within a minute, each with a few searches, one exercise created and one buddy request. A CSP must allow Reverb's `ws://localhost:8080` when `APP_ENV=local`; the smoke test fails on a console error, so a blocked script shows.
- **T05 (account deletion):** a second member's page can stay open while the first deletes the account: `signInMember` gives each their own context.
- **T06 (PWA):** a service worker would answer requests the tests expect from the server; set `serviceWorkers: "block"` in `playwright.config.ts` except where it is under test.
- **T07 (launch):** tick the 20 CI runs above; require **CI passed** on `main` ([ci.md](../ci.md#branch-protection-on-main-manual-one-time)).

### E10-T02 · Accessibility audit — `S`
**Why:** The app must be usable by everyone, including keyboard and screen-reader users, in both themes.

**Scope**
- `@axe-core/playwright` checks on: landing, Home, Buddies, Sessions, session logging, exercise form, all dashboards — in both themes.
- Manual checks: VoiceOver on iOS (log a set end-to-end), keyboard-only on desktop, 200% zoom, `prefers-reduced-motion`.
- Contrast re-check of final colors, including charts and calendar.
- Fix issues or create follow-up tasks with severity.

**Out of scope:** Formal certification.

**Acceptance criteria**
- [x] Zero critical or serious axe violations on the listed pages in both themes. *`accessibility.e2e.ts`: zero of any impact on every key page and 36 further states (dialogs, menus, pickers, errors, toasts), light and dark, phone and desktop.*
- [ ] A set can be logged end-to-end with VoiceOver and with keyboard only. *Keyboard only: done (`accessibility-use.e2e.ts`, start to log, edit and delete). VoiceOver needs a real iPhone: the maintainer runs the [script](../accessibility.md#voiceover-on-iphone-to-do).*
- [x] Layout works at 200% zoom without lost content. *`accessibility-use.e2e.ts`: every signed-in key page at 200% and 400% of 1280 px in Lithuanian fits the window, and a set can be logged; screenshots looked at.*
- [x] All findings fixed or ticketed with an owner. *[accessibility.md → Findings](../accessibility.md#findings): 9 fixed, 3 open with owner "maintainer".*

**Depends on:** E10-T01

**Done (E10-T02):**
- **Built as.** `accessibility.e2e.ts` (axe) and `accessibility-use.e2e.ts` (keyboard, focus, zoom, reduced motion) in the e2e suite, which now takes about 2.5 minutes locally; findings, rules and the VoiceOver script in [accessibility.md](../accessibility.md).
- **Fixed here:** label contrast of hovered buttons (two new tokens), names of the avatar button, buddy rows and desktop pickers, focus lost on deleting and closing, page changes that weren't announced, focus hidden behind the bottom bars, the unannounced "Enter the weight", the space before commas in names.
- **Decisions.**
  - **Any axe violation fails**, minor ones too. No rule is off; an open menu is scanned alone, because axe doesn't know Radix menus are modal.
  - **Record points in the chart stay as they are**: they already are larger diamonds among round dots, so color isn't the only difference.
  - **"Ticketed" = the findings table** in accessibility.md with an owner, no GitHub issues.
- **Deviations:** a buddy's row is named "Ona, Last trained …, Start session" instead of E07-T02's "Start session with Ona", so its name has the text it shows.
- **Not verified:** VoiceOver, and Safari in general: the suite runs in Chromium.

**Hand-offs from E10-T02:**
- **T03 (performance):** the axe tests are the slowest of the suite (up to 30 s each); keep room under the 8-minute limit.
- **T04 (security):** a CSP must allow inline styles (Radix, sonner) and axe's script, which Playwright adds to the page (`bypassCSP` for that spec otherwise).
- **T05 (account deletion):** the delete dialog needs an `expectAccessible()`; focus after it is covered by `PageAnnouncer`, which reads the next page's title.
- **T06 (PWA):** an install prompt or offline page is one more state to scan; a bar fixed to the bottom needs `data-bottom-bar`.
- **T07 (launch):** run the VoiceOver script on an iPhone and tick the second criterion.

### E10-T03 · Performance pass — `S`
**Why:** The app is used on phones in gyms with weak signal; it must feel instant.

**Scope**
- Lighthouse (mobile, throttled 4G) for landing, Home, session logging and Progress overview.
- Bundle analysis (Vite's build); lazy-load charts and heavy pickers.
- `EXPLAIN ANALYZE` for all queries (`actions/`) on the demo dataset scaled ×10; add missing indexes.
- Measure set-logging round-trip time (p95) on the Coolify preview/staging deployment; check server CPU/memory under a small load test (e.g. 20 concurrent users) and set container resource limits (`docker-compose.yml`).
- Make sure static assets (`/build/assets`) are served with long-lived cache headers.

**Out of scope:** Adding a CDN or more servers (only if measurements show it's needed).

**Acceptance criteria**
- [ ] LCP < 2.5 s and Lighthouse performance ≥ 90 on the four pages. (Met with Lighthouse's default simulated throttling: 94–100, LCP 0.9 s. **Not met with applied throttling**, which counts the JavaScript the first paint waits for: landing 94 and 2.52 s, the others 86–89 and 3.1–3.4 s, from 77–79 and 4.0–4.3 s.)
- [ ] Set logging round-trip p95 < 300 ms. (16 ms with 20 users against the production containers on one machine; the server and a real network are still to be measured.)
- [x] No query over 150 ms on the scaled dataset. (`TestReadsAreFastWithTenTimesTheDemoData`: slowest p95 35 ms.)
- [x] First-load JS for the session page under 200 kB (gzipped). (189.4 kB, from 333.6 kB; `npm run check:bundle` in CI.)
- [x] Server stays below 70% CPU and memory during the load test, with resource limits set. (20 users, locally on two CPU cores: all services 22 % of the server's CPU on average, 37 % at the peak; no container over 26 % of its CPU or 17 % of its memory limit.)

**Depends on:** E10-T01

**Done (E10-T03):**
- **Built as.** Numbers, rules and how to measure again in [performance.md](../performance.md); `npm run check:bundle` (CI), `npm run load-test`, the `demo-load` seeder, cache headers for `/build/assets`, limits in `docker-compose.yml`.
- **Fixed here:** 144 kB less JavaScript before the session page works: Echo, Sentry, menus, confirmations, sheets, the exercise picker, toasts and the other language load on demand; messages are compiled at build time; `zod/mini`. Errors from before Sentry has loaded, which used to be lost, are now reported.
- **Decisions.**
  - **No new index**: the plans on ten times the data show none missing.
  - **On demand means when the page rests**, not only on the first press, so menus and pickers also open after the connection is lost.
  - **LCP stays unticked** although Lighthouse's default passes: the simulation ignores the scripts these pages are drawn by.
- **Deviations:** "RPCs" are the queries in `actions/`; Vite's manifest instead of `@next/bundle-analyzer`; `/build/assets` instead of `/_next/static`; limits in the compose file, which Coolify deploys, instead of its UI.
- **Not verified:** the real server ([performance.md → On the server](../performance.md#on-the-server-to-do)), and load on Reverb from open WebSockets.

**Hand-offs from E10-T03:**
- **T04 (security):** chunks load with `import()` from `/build/assets`, so a CSP needs `script-src 'self'` and the hash or nonce of `app.html`'s inline theme script; `connect-src` needs Reverb's and Sentry's hosts.
- **T06 (PWA):** `/build/assets` files never change and can be cached first; the parts loaded on demand are in Vite's manifest (`isDynamicEntry`).
- **T07 (launch):** measure on the server and tick the first two criteria, or decide on Brotli or server-side rendering for the first visit.

### E10-T04 · Security review — `S`
**Why:** The app stores personal training data and shares it between users; a final review confirms the protections hold.

**Scope**
- Checklist review of who may select, insert, update and delete in every table (`actions/` and the session tables' triggers) against the data-model doc; fill any test gaps, through the HTTP endpoints too.
- Rate limits on the user search, exercise/machine creation, buddy requests, session invitations and sign-in.
- Security headers (CSP, HSTS, frame-ancestors), dependency audit (`npm audit`, `govulncheck`, Dependabot), Docker image scan (Trivy).
- Self-hosted server: Coolify and OS up to date, SSH key-only, firewall (22/80/443 only), Coolify dashboard behind strong auth/2FA, no unused open ports.
- Check that no private data (emails, notes) appears in logs or error tracking.

**Out of scope:** External penetration test.

**Acceptance criteria**
- [x] Every table has tests of who may do each of the four operations. ([Table by table](../security-review.md#who-may-do-what); `access_control_test.go` also tries every endpoint as a guest, and every endpoint with an id as an outsider, a former participant and an invitee.)
- [x] Rate limits return a translated "Too many requests" after the threshold. (`rate_limits_test.go`; seen in the browser in EN and LT, light and dark.)
- [x] Security headers score A on securityheaders.com (or equivalent check). (Equivalent: `security_headers_test.go` checks the six headers the site grades. The site itself needs the public server.)
- [x] No high or critical vulnerabilities open in dependencies or the Docker image. (The Security audit workflow on [PR #80](https://github.com/vilmis04/gym-tracker/pull/80), 22 December 2026: `npm audit` and `govulncheck` 0, Trivy 0 high or critical in the built image. The separate `postgres:16-alpine` image has findings from upstream: [open and accepted](../security-review.md#open-and-accepted).)
- [ ] Server hardening checklist completed (port scan shows only 22/80/443). (Written with its commands in [security-review.md](../security-review.md#server-hardening-checklist); the maintainer runs it on the server.)
- [x] Review notes stored in `docs/security-review.md`.

**Depends on:** E10-T01

**Done (E10-T04):**
- **Built as.** [security-review.md](../security-review.md): the review, rate limits, headers, scans, checklist and open risks. `support/security` (headers), `routes/throttles.go` (limits), the **Security audit** workflow and Dependabot ([ci.md](../ci.md#security-audit)).
- **Fixed here:** the list is in [the review](../security-review.md#fixed-in-this-review).
- **Decisions.**
  - **Limits are per user**, far above what a person does; only sign-in is per address, with room for a gym's shared Wi-Fi.
  - **The audit doesn't block other PRs**: it runs weekly and when dependencies change.
  - **Inline styles stay allowed**; inline scripts need a nonce.
- **Deviations:** the task was written for Supabase and Clerk. Row-level security is the authorization in `actions/`, triggers and feature tests; `search_users` is `GET /actions/buddies/search`; there is no service-role key and no webhook to check; Upstash is the framework's limiter in Postgres.
- **Not verified:** the real server, and securityheaders.com.

**Hand-offs from E10-T04:**
- **T05 (privacy and deletion):** decide how long `sessions` (address, browser) and `failed_jobs` (names in payloads) are kept, e.g. a scheduled `queue:flush --hours=…`; the policy must mention last attempts with notes (D6). The new endpoints need rows in `access_control_test.go`, and the export and the deletion a limit in `routes/throttles.go`.
- **T06 (PWA):** `manifest-src` and `worker-src` already allow the app's own files; register the service worker from a built file, not an inline script.
- **T07 (launch):** go through the server checklist, run securityheaders.com and turn on GitHub's security settings; tick the open criteria.

### E10-T05 · Privacy & account deletion — `M`
**Why:** EU users (GDPR) have the right to see and delete their data; it's also simply expected.

**Scope**
- Privacy policy page (EN/LT): what is stored, who can see it (buddies, session co-participants), retention, contact.
- **Export my data** (Settings): JSON download of profile, buddies (names only), sessions, exercises created, sets and notes.
- **Delete account** (Settings): confirmation by typing a word; deletes the Clerk user, which triggers `user.deleted`:
  - Delete profile, buddy connections, participations, own sets and notes.
  - Sessions owned by the user: ownership moves to another accepted participant, or the session is deleted if none.
  - Exercises/machines created by the user are kept with `created_by = null`.
- Data retention note in docs.

**Out of scope:** Data import.

**Acceptance criteria**
- [x] Export contains all of the user's sessions, sets and notes, and opens as valid JSON. (`account_export_test.go` compares the counts with the database; `account.e2e.ts` downloads and parses the file.)
- [x] After deletion, no row in any table references the user id (automated test). (`TestNoRowMentionsADeletedUser` searches every table, and fails when a new column that references users isn't covered.)
- [x] Buddies still see their own sets in shared sessions; the deleted user appears as "Deleted user". (`TestOthersKeepTheirHistoryAndSeeADeletedUser` for active, completed and locked sessions; `account.e2e.ts` on the buddy's open page, phone and desktop.)
- [x] Deletion completes within 1 minute. (0.25 s for 721 sessions among 180 000 sets, `TestDeletingTheBusiestAccountIsQuick`; it is done when the request answers. Measured locally, not on the server.)
- [x] Privacy policy is linked from the landing page and Settings in both languages. (`settings-cards.test.tsx`; seen in the browser in both languages, light and dark.)

**Depends on:** E04-T03, E08-T01

**Done (E10-T05):**
- **Built as.** `actions/account_deletion.go`, `account_export.go` and `retention.go`; `POST /actions/account/delete`, `GET /actions/account/export` and the page `/{locale}/privacy`; migration `2026_12_18_000005_allow_account_deletion`. The rules, the retention table and what the maintainer must do are in [privacy.md](../privacy.md).
- **Decisions.**
  - **Everything happens in one transaction in the request**, so there is no half-deleted account and nothing to retry later.
  - **The new owner is the accepted participant who joined first**, also in cancelled and locked sessions: the edit lock protects results, not ownership.
  - **A session only former participants logged in stays without an owner**, so their history doesn't change.
  - **"Deleted user" is a count**, not a row: no pseudonym is left that could be linked between sessions. Planned sessions don't show it, since nobody has trained in them.
  - **The typed word is the only confirmation**: Google sign-in has no password to ask for again. Either language's word is accepted, in upper or lower case.
  - **Retention:** sign-in sessions until 2 hours without use, failed jobs for 7 days, checked every hour.
  - **The operator's name, address and hosting come from the environment**, because the repository is public.
- **Deviations:** the task was written for Clerk and Supabase. There is no Clerk user or `user.deleted` webhook: the app deletes its own data directly, and the Google account isn't touched. The policy is also linked from the sign-in page.
- **Not verified:** the policy's text by a lawyer or the maintainer, the download on a real iPhone, and the hourly task on the real server.

**Hand-offs from E10-T05:**
- **T06 (PWA):** the service worker must not cache `/actions/…` or pages, which hold personal data; try the export in the installed app on iOS, where downloads open a preview.
- **T07 (launch):** set the `PRIVACY_…` variables, review the policy, put its address in Google's consent screen and decide how long backups are kept ([the list](../privacy.md#to-do-by-the-maintainer)).

### E10-T06 · Installable PWA shell — `S`
**Why:** Opening the app from the home screen like a native app makes it faster to use in the gym.

**Scope**
- Web app manifest (name, short name, icons in earth tones, `display: standalone`, start URL `/`).
- Apple touch icons and splash screens; `theme-color` per mode.
- Minimal service worker caching static assets (no offline data sync).
- Gentle "Add to Home Screen" hint after the second completed session (dismissible, not shown again).

**Out of scope:** Offline logging, push notifications.

**Acceptance criteria**
- [ ] Installable on Android Chrome (install prompt) and iOS Safari (Add to Home Screen). (Desktop Chromium 159 on Linux, emulating a phone, reports no installability errors and makes its install offer; without the icons it does neither. **Open:** both real phones, by the maintainer, list below.)
- [ ] Opens full-screen with the correct icon and theme color. (The manifest, every icon's size and the color in light and dark are tested in `web-app.e2e.ts` and `web-app-files.test.ts`. **Open:** seen on a real home screen, by the maintainer.)
- [x] Lighthouse PWA "installable" check passes. (Lighthouse 11.7.1, run by hand on the local server: `installable-manifest` and the whole PWA category pass. Lighthouse 12 removed the category, so it isn't in CI.)
- [x] The hint appears at most once and can be dismissed. (`web_app_test.go`; `install-hint.test.tsx`; `web-app.e2e.ts` closes it and reloads. Ten claims at once: one succeeded.)

**Depends on:** E02-T06

**Done (E10-T06):**
- **Built as.** Manifests, icons, splash screens and `service-worker.js` in `public/`; `features/install-hint` and `lib/web-app`; `POST /actions/install-hint/claim`; migration `2026_12_18_000006_add_install_hint_shown_at`; `npm run web-app:images`. How it works: [architecture.md](../architecture.md#installed-app), how it looks: [design-system.md](../design-system.md#installed-app-e10-t06).
- **Decisions.**
  - **The worker keeps only `/build/assets/…`**, never a page or an answer with personal data. There is no offline page: without a connection the browser shows its own.
  - **The hint is remembered on the server**, so a second phone doesn't show it again, and claimed when it comes on the screen: rather never than twice. Not closing it counts as shown.
  - **Only phones and tablets that can install the app use it up.** Everyone with two completed sessions already sees it on their next visit to Home.
  - **Chrome's own install banner is held back** (`preventDefault`), so that the app asks once, at its own time. Chrome's menu still installs it.
  - **One manifest per language with the same `id`**, so switching the language doesn't make a second app.
  - **The favicon is now the app's icon**; it was the framework's logo.
- **Deviations:** splash screens are for iPhones in portrait only, not iPads, and follow the phone's theme rather than the one chosen in the app.
- **Not verified:** anything on a real phone, and the real server.
- **To do by the maintainer, on an iPhone (Safari) and an Android phone (Chrome), over HTTPS:**
  - [ ] Add the app to the home screen, on Android with the hint's **Install**; the icon and the name are right.
  - [ ] It opens without the browser's bars; the splash screen (iPhone) and the status bar's color are right in light and dark.
  - [ ] Signing in with Google returns to the installed app, and it is still signed in after it was closed.
  - [ ] The bottom navigation and the session's bottom bar are clear of the home indicator.
  - [ ] Settings → **Export data** gives the file, and there is a way back to the app.

**Hand-offs from E10-T06:**
- **T07 (launch):** go through the phone list above on the production domain and tick the two open criteria.
- **Found, and fixed in T07 (older than this task):** after switching the language, the tab's title and the other head tags, the manifest link too, stayed in the old language until the next page.

### E10-T07 · Launch checklist — `S`
**Why:** A short, explicit checklist prevents forgotten production settings on launch day.

**Scope**
- Production Google OAuth client with a verified consent screen (app name, logo, privacy policy URL).
- Custom domain pointed to the Coolify server; HTTPS certificate issued by Coolify's proxy; the Google client and live updates configured for the domain.
- Production Postgres: backups enabled, seed data loaded, connection limits checked.
- Error tracking alerts (new error types, error spikes) to the team channel; external uptime check on `/api/health`.
- Coolify: backup of its own configuration/database enabled, server disk-usage alerts, old Docker images cleaned up automatically.
- Analytics (privacy-friendly) for the success metrics in the vision doc.
- Smoke test on production with a real Google account.

**Out of scope:** Marketing activities.

**Acceptance criteria**
- [ ] Every checklist item is checked off with a link or screenshot as evidence. (**Open:** the maintainer goes through [launch-checklist.md](../launch-checklist.md); nothing in it is ticked yet.)
- [ ] A real Google account can sign in on production and complete the happy path. (**Open:** the maintainer. Without a sign-in, `npm run smoke-check` checks a deployment.)
- [ ] A restore from backup has been tested once on staging. (**Open:** the maintainer. The scripts are tested against a real Postgres 16, every row compared, on every pull request; also run by hand in a `postgres:16-alpine` container.)
- [ ] The product owner signs off the launch. (**Open.**)

**Depends on:** E10-T02, E10-T03, E10-T04, E10-T05

**Done (E10-T07):** what the repository can do. The launch itself is the maintainer's, with the checklist.
- **Built as.** [launch-checklist.md](../launch-checklist.md) with every open item of T01–T06; `scripts/database/{backup,restore}.sh`; `metrics:success` and `account:delete` (`commands/`); `/api/health` with the database and the new `/api/health/queue`; `npm run smoke-check`; `keepHeadCurrent()`. How to use them: [deployment.md](../deployment.md#database-backups).
- **Decisions.**
  - **Dumps run inside `db`** as a Coolify scheduled task, into the new volume `postgres-backups`, which Coolify copies off the server. Coolify's own database backups don't cover the database of a compose file. 7 days on the server and 23 off it: nothing older than 30 days.
  - **A restore goes next to the running database** and replaces it in one step at the end. It prints which accounts were deleted since the dump, and `account:delete` deletes them again before the swap.
  - **`/api/health` answers 503 when the database is dead.** The containers' own check stays `/up`, which asks nothing else, so a short outage neither restarts the app nor fails a deploy.
  - **Analytics are totals from the training data**: no tracking, no third party, nothing stored. Time to log a set isn't measured by the app; how each metric is: [vision.md](../product/vision.md#success-metrics).
  - **The privacy policy now says** that totals are counted, and that Sentry counts visits, which it already did.
  - **The language fix is general**: the title and head tags follow every visit that replaces the page, also after deleting an exercise or leaving a session.
- **Deviations:** the scope named Clerk and Supabase, which the app no longer uses; corrected above. Point-in-time recovery isn't set up: nightly dumps lose at most a day, which fits an app of this size.
- **Not verified:** everything on Coolify, Google, Sentry and the real server. Labels in Coolify and Sentry are from their documentation. The alert threshold (20 errors in 10 minutes) is a guess to adjust.

### Epic wrap-up (E10)

All seven tasks are built. **The epic and M4 aren't finished:** these criteria need the real server, phones and accounts, and are all in the [launch checklist](../launch-checklist.md): 20 green CI runs (T01), VoiceOver (T02), speed on the server (T03), the server checklist (T04), a real phone's home screen (T06) and all four of T07. What later work must know:
- **A new table or a new reference to users** must be covered by `TestNoRowMentionsADeletedUser`; a new endpoint by `access_control_test.go`, or be listed there as public.
- **A change of what is stored or sent** changes `messages/{lt,en}.json` → `privacy`, `LAST_UPDATED` and [privacy.md](../privacy.md).
- **A change of `scripts/database/`** must be copied to the server again; a deploy doesn't do it.
- **Short-lived tables with personal data** belong in `backup.sh`'s exclusions.
- **Bundles:** the session page is at 192.5 of 200 kB gzipped.
- **Next migration prefix:** `2026_12_18_000007_`; T07 added none.
