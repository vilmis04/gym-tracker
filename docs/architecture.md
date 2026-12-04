# Architecture

## Tech stack

| Concern | Choice | Notes |
|---|---|---|
| Framework | **Next.js** (App Router, TypeScript, React Server Components) | Server Actions for mutations, Route Handlers only where needed |
| Auth | **Clerk** with Google OAuth | Only Google is enabled as a sign-in method |
| Database / storage | **Supabase** (Postgres, RLS, Realtime) | Clerk set up as a Supabase third-party auth provider |
| Styling | **Tailwind CSS** + CSS variables (design tokens) | See [design-system.md](design-system.md) |
| UI primitives | **shadcn/ui** (Radix based) | `Command` + `Popover` for the autocomplete combobox |
| Theming | **next-themes** | `light` / `dark` / `system` |
| i18n | **next-intl** | Locales `en`, `lt`; messages in `/messages/{locale}.json` |
| Forms / validation | **react-hook-form** + **zod** | Zod schemas shared between client and server actions |
| Charts | **Recharts** | Themed with design tokens |
| Data fetching (client) | **TanStack Query** | Only for interactive client views (session logging) |
| Testing | **Vitest** + Testing Library (unit), Vitest + signed JWTs against local Supabase (RLS), **Playwright** + `@clerk/testing` (e2e) | See [tests/README.md](../tests/README.md) |
| Lint / format | ESLint, Prettier, TypeScript strict | |
| CI | GitHub Actions | lint, typecheck, unit, e2e, DB migration check |
| Hosting (app) | **Self-hosted Coolify** (Docker, Next.js `output: 'standalone'`) | Preview deployment per PR via Coolify; TLS via Coolify's proxy |
| Hosting (DB) | **Supabase Cloud** | Staging + production projects |
| Auth provider | **Clerk Cloud** | Dev instance (local + previews) and production instance |

## System overview

```
┌────────────┐   Google OAuth   ┌────────┐
│  Browser   │ ───────────────▶ │ Clerk  │
│ (Next.js   │ ◀─── session ─── │        │
│  client)   │                  └────────┘
└─────┬──────┘                       │ session token (JWT, sub = Clerk user id)
      │ RSC / Server Actions         ▼
┌─────▼──────────────────┐   ┌──────────────────────┐
│ Next.js server         │──▶│ Supabase Cloud       │
│ (Docker on Coolify)    │   │ - RLS on every table │
│ - Proxy: next-intl +   │
│   Clerk middleware     │   │                      │
│ - Supabase client with │   │ - auth.jwt()->>'sub' │
│   Clerk token          │   │ - Realtime channels  │
└────────────────────────┘   └──────────────────────┘
        ▲
        │ Clerk webhook (user.created / user.updated / user.deleted)
        └── /api/webhooks/clerk → upserts `profiles`
```

## Authentication & authorization

1. User signs in with Google through Clerk: "Continue with Google" on the landing page `/{locale}` starts Google's OAuth flow directly (`GoogleSignInButton`, Clerk's `useSignIn().signIn.sso()`, E04-T05), or `<SignIn withSignUp />` on `/{locale}/sign-in` (where the proxy sends signed-out visitors of a protected page; it also serves the OAuth callback `/{locale}/sign-in/sso-callback`). Google is the only method enabled in the Clerk dashboard; the first sign-in creates the account.
2. Clerk middleware protects the signed-in area — every section of `app/[locale]/(app)/` (`/{locale}/dashboard`, `/sessions`, …) — and every API route except the webhooks (`/api/webhooks/*`) and the health check (`/api/health`); the landing page `/{locale}`, sign-in and the 404 page are public (`isProtectedPath()` in `src/lib/auth/auth-routes.ts`). Signed-out page requests go to `/{locale}/sign-in?redirect_url=…` and return there after sign-in; API routes answer 404. Signed-in users who open the landing page are redirected to Home (`/{locale}/dashboard`, `isLandingPath()`, E04-T05) by the proxy, from Clerk's session cookie without a database call, so the landing page itself stays prerendered (SSG) instead of reading `auth()` per request. Its HTML is served with `Cache-Control: s-maxage=31536000` (Next.js' default for prerendered pages); if a CDN or caching proxy is ever put in front of the app, it must not cache `/lt` and `/en` across visitors, or signed-in users would get the cached landing page instead of the redirect. It runs in the app's one Proxy, `src/proxy.ts` (Next.js 16 renamed `middleware.ts` to `proxy.ts`): `clerkMiddleware` around next-intl's locale routing (E03-T01, E04-T01). Without Clerk keys (CI) the proxy refuses the same requests the same way, without Clerk. `<ClerkProvider>` (`components/common/auth/auth-provider.tsx`) follows the URL's locale and the design tokens.
3. Supabase is configured with **Clerk as a third-party auth provider** (E04-T02: local `supabase/config.toml` `[auth.third_party.clerk]`, opt-in via env; staging and production in the Supabase dashboard), and the Clerk instances have the Supabase integration activated, which adds `role: authenticated` to the session token. Supabase verifies the token with the Clerk instance's public keys (JWKS); a forged, expired or other-issuer token gets 401. The Supabase clients pass the Clerk session token as `accessToken`: on the server `createServerClient()` uses `(await auth()).getToken()`; in the browser `useSupabaseBrowserClient()` passes `useAccount()?.getToken` (Clerk's `session.getToken()`) to the tab's one client. No token (signed out, Clerk loading, no Clerk keys) = the `anon` role, which no policy lets read user data (fail closed).
4. RLS policies use `uid()` (`public.uid()`, `auth.jwt()->>'sub'`, `stable`: the Clerk user id, `text`) as `(select uid())` to identify the user. Supabase's `auth.uid()` casts to uuid and must not be used.
5. A Clerk webhook (`/api/webhooks/clerk`, verified with the Svix signature; missing/invalid/stale → 401) keeps the `profiles` table in sync (name, email, avatar) on `user.created` / `user.updated` / `user.deleted` (E04-T03). Writes go through the service-role-only SQL function `sync_profile_from_clerk()`, which only applies data newer than the stored `clerk_updated_at` (Clerk retries are unordered; replays change nothing) and ignores deleted users (`deleted_users`). As a fallback for a late webhook, the `(app)` layout's `EnsureProfile` calls `getCurrentProfile()` (`src/lib/profiles/`, React `cache()` per request), which reads the row through RLS and, if it is missing, creates it from `currentUser()` through the same function. Users can update only `locale` and `theme` (column grants).
6. Preferences (E04-T04): the user's language and theme live on the device (`NEXT_LOCALE` cookie, next-themes' local storage) and in `profiles.locale` / `theme`. Switching in the avatar menu or on `/{locale}/settings` applies on the device first, then the `savePreferences` Server Action (`src/lib/profiles/save-preferences.ts`, `withAction()`, RLS as the user) saves it; `preferences_updated_at` records that the user chose (null = defaults only). After a sign-in, `EnsureProfile` hands the profile's values and the Clerk session id to `ApplySavedPreferences`, which applies them once per session on that device (same path in the saved locale, which writes the cookie; next-themes for the theme), or saves the device's choice for a profile that never had one. The proxy never reads the profile.
7. Buddy rules live in the database (E05-T01, [data-model.md → buddy_connections](data-model.md#buddy_connections)): `buddy_connections` RLS decides who sees and answers a request, and the `profiles` select policy shows a profile only to its owner, buddies and users with a pending request either way. Finding people and sending requests go through `security definer` RPCs that check the caller with `uid()` themselves: `search_users(query)` (never returns emails or the caller) and `send_buddy_request(target_user_id)` (auto-accept when the target already asked, 30-day cooldown after a decline, atomic per pair). `are_buddies(a, b)` is the check for later policies (E07 invitations). The Add-buddy sheet (E05-T02) calls `search_users` from the browser (`useSupabaseBrowserClient()`, so each keystroke's request can be aborted; Server Actions are dispatched one at a time) and sends, accepts, declines and cancels (and the Buddies page removes buddies, E05-T04) through Server Actions in `src/features/buddies/actions.ts`. The Buddies page and Home read in Server Components (E05-T03, `src/features/buddies/queries.ts`: `getBuddiesOverview()` — incoming and outgoing requests and buddies in one RLS read with both profiles embedded; `countIncomingBuddyRequests()`); every buddy action ends with `refresh()` (`next/cache`), so the page re-renders with the database's state in the action's response, and the lists apply the change optimistically meanwhile (`useOptimistic` in a transition: rolled back automatically when the action fails). Invite links (E05-T05): `/{locale}/buddies/add/{code}` is a page of the protected `buddies` section, so a signed-out visitor goes through sign-in and back (`redirect_url`: the proxy builds it from the requested URL itself, and a hand-made sign-in link pointing elsewhere is refused by Clerk's default `allowedRedirectOrigins`, the app's own origin); the page reads `getBuddyInvite(code)` (code format checked with zod first, then the `security definer` RPC `find_user_by_invite_code`, since strangers' profiles are hidden by RLS) and sends with the same `sendBuddyRequest()`; `regenerateInviteCode()` calls `regenerate_invite_code()`. The QR code is drawn in the browser from `uqr`'s module matrix as one SVG path (no image, no server round trip). Live updates (E05-T06) only need to trigger the same re-render (`router.refresh()`). Sessions are created (E07-T02) by the Server Action `createSession` through the `security invoker` RPC `create_gym_session` (session + invitations in one transaction, so a refused invitation leaves nothing behind; RLS and the E07-T01 triggers still decide). The buddy list's last shared session comes from `list_last_trained_together()` in the same `Promise.all` as the connections read. Invitations are answered and sessions left (E07-T04) by the Server Actions `acceptSessionInvitation` / `declineSessionInvitation` / `leaveSession`: one update of the user's own `session_participants` row filtered by its expected status (no row → `NOT_FOUND`), the triggers' stable keys mapped to `FORBIDDEN` / `CONFLICT`, then `refresh()`. A user who can no longer see a session (declined, left, removed) and opens its page — also the page's own refresh after Decline or Leave — is redirected to the Sessions page (`getOwnInviteStatus()`: RLS still shows them their own row); strangers get the 404. The session page (E07-T05) manages a session through the Server Actions `startSession` / `completeSession` / `reopenSession` / `cancelSession` (one `gym_sessions` status update filtered by the expected current status: someone else's change first → `NOT_FOUND`), `updateSessionDetails`, `removeSessionParticipant` (filtered by `invited | accepted`) and `inviteToSession` (the `security invoker` RPC `invite_to_gym_session`: new invitations and re-invitations in one transaction); the triggers' stable keys map to `FORBIDDEN` / `CONFLICT` / `LOCKED` (`session_locked`, a reopen after the 7-day window), and every action ends with `refresh()`, so others' changes show on the next render (live updates: E08-T07).
8. The service-role key is used **only** for Clerk → `profiles` sync (the webhook handler, and the first-request fallback's write of the verified `currentUser()` data), never to read or write data on a user's behalf.

## Code structure

```
src/
  app/
    [locale]/              lt | en; root layout (<html lang>, NextIntlClientProvider,
                           localized metadata); not-found.tsx + [...unknownPath]/
                           = localized 404
      (public)/            landing page (E04-T05, SSG; og-image.png/ = its Open Graph
                           image per locale); sign-in/[[...signIn]] (Clerk <SignIn />, E04-T01)
      (app)/               authenticated area; layout.tsx = AppShell (E02-T06),
                           each section has page / loading / error
        dashboard/         Home
        buddies/
        sessions/
          new/             New session form (E07-T02; ?buddy= pre-selects a buddy)
          [sessionId]/
        exercises/
        progress/
          exercise/[exerciseId]/
          session/[sessionId]/
        settings/
    (developer-tools)/     English-only root layout for dev/ (design previews)
                           and debug/ (error-tracking smoke test)
    root-document.tsx      <html>/<body>, font, ThemeProvider shared by both root layouts
    api/webhooks/clerk/route.ts  Clerk user.* events → profiles (Svix-verified, service role; E04-T03)
    api/health/route.ts    public liveness check (Docker HEALTHCHECK, Coolify)
  components/
    ui/                    shadcn primitives (themed)
    common/                app-level shared components (auth/: AuthProvider = ClerkProvider,
                           useAccount(), useSupabaseBrowserClient(), EnsureProfile,
                           GoogleSignInButton (E04-T05); preferences/:
                           saving language/theme to profiles, "Saved" toast, ApplySavedPreferences;
                           app-shell/, page/, language/, theme/)
  features/
    buddies/  sessions/  home/  exercises/  logging/  progress/
      components/  actions.ts  queries.ts  schemas.ts
    buddies/               E05-T02–T05: actions.ts (send / accept / decline / cancel a request, remove a buddy, regenerate the invite code), queries.ts (Buddies page, Home count, invite page), search-users.ts, invite-link.ts
                           (search_users from the browser), schemas.ts, components/ (Add-buddy sheet)
    home/                  E07-T07: Home's new-user steps (onboarding-steps.ts, components/);
                           Home's other sections come from sessions/ and buddies/
    settings/components/   settings page sections (E04-T04)
    landing/               landing page (E04-T05): components/ (benefits, Continue with
                           Google), open-graph/ (the Open Graph image)
  lib/
    auth/   (protected routes, Clerk env check, Clerk localization + appearance; E04-T01)
    seo/    (getSiteUrl() from NEXT_PUBLIC_SITE_URL, readTokenColors() for server-drawn images; E04-T05)
    supabase/ (server.ts, client.ts, admin.ts — service role, webhook/admin jobs only)
    profiles/ (getCurrentProfile(), Clerk → profiles sync, webhook payload schemas; E04-T03;
               savePreferences() Server Action, E04-T04)
    i18n/   (locales, next-intl routing + request config + navigation, messages, time zone, format/ presets)
    tags/   (auto-tag rules)
    utils/
  proxy.ts                 Clerk (route protection, signed-in landing → Home) around
                           next-intl locale routing
  global.d.ts              next-intl AppConfig: typed locales, message keys and named formats
  types/database.ts        generated by `supabase gen types`
messages/en.json, lt.json  UI text per namespace (next-intl, E03); `npm run i18n:check` keeps them in sync
supabase/migrations/       SQL migrations (source of truth for schema)
supabase/seed.sql          tags, common machines, sample exercises
```

Each feature folder owns its server actions (mutations), queries (reads) and zod schemas.

## Conventions

- **Mutations** go through Server Actions wrapped in `withAction()` (`src/lib/actions/with-action.ts`), which validates the input with zod and returns a typed `Result<T>` (`src/lib/result.ts`): `{ ok: true, data }` or `{ ok: false, error: ErrorCode, fields? }`. Error codes (`src/lib/errors.ts`: `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `VALIDATION`, `CONFLICT`, `LOCKED`, `UNKNOWN`) map to translated `errors.*` messages. Expected failures (`AppError`, known Postgres codes) are returned, not reported; anything else becomes `UNKNOWN` and is reported to error tracking.
- **Edit lock** (E07-T06, D7): whether a session can still change is the database's answer, `is_session_editable(gym_sessions)` (not cancelled; completed less than 7 days ago), used by the triggers and E08's write policies and read by the app as a computed field (`getSession().isEditable`) — the app never repeats the 7 days. Locked writes raise `session_locked`, which Server Actions return as `LOCKED` ("This session is locked for editing.", `errors.locked`); the UI hides edit controls for `!isEditable`.
- **Reads** happen in Server Components where possible; client components use TanStack Query only for live views. After a mutation the Server Action calls `refresh()` (`next/cache`) so the page re-renders with fresh data; optimistic UI uses `useOptimistic` inside the action's transition (E05-T03).
- **Long lists** page with a keyset cursor, never an offset (E07-T03, the Sessions page's History): order by a total key (e.g. time then id), pass the last row's key back as the cursor (the database's timestamp text as is: a JS `Date` drops microseconds), read one row more than a page to know whether another follows; the server renders the first page and a Server Action (`withAction()`) loads the next ones as the list scrolls (`IntersectionObserver` on a **Show more** button that also works by tap and keyboard).
- **Database schema** changes only via `supabase/migrations`; types regenerated in the same PR.
- **No hard-coded UI strings.** All text goes through `next-intl`; CI fails on missing keys.
- **No hard-coded colors.** Use design tokens only.
- **Dates** stored as `timestamptz` (UTC), displayed in the user's locale/timezone. Format weights, dates, relative times and durations only with `useFormat()` (client) / `getFormat()` (server) from `src/lib/i18n/format/` (E03-T03), and counts with the ICU plurals in `messages/*.json` (`counts.*`), never by hand. The browser writes its time zone to the `TIME_ZONE` cookie; pages stay statically rendered in `Europe/Vilnius` and client components switch to the browser's zone after hydration, while dynamic (signed-in) pages read the cookie (`getFormat()`, `getRequestTimeZone()`), so server and client agree.
- **Accessibility**: WCAG 2.1 AA; every interactive element is keyboard reachable and labeled.

## Realtime

The session logging screen subscribes to Supabase Realtime (Postgres changes on `session_sets`, `session_exercises`, `session_exercise_notes`, filtered by `session_id`) so participants logging on different phones see each other's entries. RLS applies to realtime too.

**Sessions (E07-T01).** `gym_sessions` and `session_participants` are in the `supabase_realtime` publication too (default replica identity: users never delete their rows, and status changes are updates whose new row carries the filter columns). Nothing listens yet: E07-T05 shows changes after a refresh (the session page reads `getSession()` per request), E08-T07 adds live updates; RLS decides who receives what (members and invitees; a participant who declined, left or was removed only their own row).

**Buddy notifications (E05-T06).** `BuddyNotifications` (`src/features/buddies/components/`), mounted once in the `(app)` layout, listens to the signed-in user's `buddy_connections` rows: one channel with two Postgres-changes listeners, `requester_id=eq.<user>` and `addressee_id=eq.<user>` (a filter takes one column; RLS applies on top). Pages stay server-rendered: every change, the tab coming back (`focus` / `visibilitychange`, e.g. a phone waking up) and a re-join after a lost connection call `router.refresh()`, throttled to one per second with a trailing run (`createThrottle()`, `src/lib/utils/`), which updates the request cards, buddy list, Home's pending row and the invite page; `useBuddyConnectionsVersion()` lets client state that isn't server-rendered (the open Add-buddy search) reload too. A new request to the user and an accepted request of theirs also show a toast (`getBuddyNotification()`: payloads are zod-parsed; the user's own actions, declines and deletions show none), once per event (key: row id + status + when it got that status). Rules learnt against the local stack, covered by `tests/db/buddies/buddy-realtime.test.ts`:

- **Join with the user's token.** `subscribeToBuddyConnections()` awaits `realtime.setAuth()` before `channel.subscribe()`: a channel that joins before the Clerk token is set listens as `anon` and receives nothing (or `Error 401` payloads). Afterwards supabase-js asks the `accessToken` callback (Clerk's `getToken()`) on every heartbeat (25 s), so the short-lived Clerk token is renewed on the open socket; the tab coming back also calls `setAuth()` at once.
- **Deletions need `replica identity full`.** Realtime matches filters on the old row for deletions; with the default identity it only has the primary key, so filtered listeners would never hear of a cancelled request or a removed buddy (and unfiltered ones hear everyone's). With `full` (migration `20261203130000`) a deletion reaches its two users only, still with just the `id` (RLS).
- **No replay.** Changes made while the socket was down (sleep, offline) are not delivered later; the refresh on return and on re-join covers them, without toasts.
- **A topic per subscription.** `client.channel(topic)` returns an existing channel with that topic, e.g. one still being removed after a React remount, so every subscription gets its own topic.

## Environments

| Env | App | DB | Clerk |
|---|---|---|---|
| Local | `next dev` | Supabase CLI (Docker) | Clerk dev instance |
| Preview | Coolify preview deployment per PR (`pr-{n}.<staging-domain>`) | Supabase staging project | Clerk dev instance |
| Production | Coolify production app (custom domain) | Supabase production project | Clerk production instance |

Secrets: set per environment in Coolify (runtime and build-time variables; build-time values passed as BuildKit secrets) and in GitHub Actions environments `staging` / `production` (migration and deploy credentials only: Supabase access token, project ref, DB password; Coolify URL, API token, app UUID). App variables: `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `CLERK_WEBHOOK_SIGNING_SECRET`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (server only). Documented in `.env.example`.

## Deployment (self-hosted Coolify)

- The app is built from a multi-stage `Dockerfile` using Next.js `output: 'standalone'` (Node 22 Alpine pinned by digest, `sharp` for image optimization, runs as non-root user `nextjs`, listens on port 3000). The commit SHA is passed as the `APP_VERSION` build argument and reported by `GET /api/health` (public, no DB), which the image's `HEALTHCHECK` and Coolify probe. See README → Docker.
- `NEXT_PUBLIC_*` variables are inlined at build time, so they're set as **build variables** in Coolify for each environment; server secrets are **runtime variables**. Coolify's *Docker BuildKit secrets* mode passes build variables as secrets (so `SENTRY_AUTH_TOKEN` never lands in the image); the Dockerfile accepts both secrets and build args. Variable table per environment: [deployment.md → Variables](deployment.md#6-variables).
- Coolify is connected to the GitHub repo through its GitHub App. Automatic deploys on push are **off** for production: after CI passes on `main`, `.github/workflows/deploy.yml` applies Supabase migrations to staging, then production (`supabase db push`), then pins the Coolify app to that commit and triggers the deploy through the Coolify API, and waits until `/api/health` reports the commit. A failed migration stops the deploy. Runbook (setup, rollback, manual migrations, secret rotation): [deployment.md](deployment.md).
- Migrations are forward-only and must be backward-compatible with the running version (expand/contract), because rollbacks only change the container and old/new containers overlap during a rolling update.
- Pull requests into `main` get Coolify **preview deployments** (`pr-{n}.<staging-domain>`), wired to the Supabase staging project and the Clerk dev instance, deleted when the PR closes. Stacked PRs (base ≠ `main`) get no preview.
- Coolify's proxy (Traefik) handles HTTPS certificates (Let's Encrypt) and routing.
- The server should be in the same region as the Supabase project (e.g. EU Central) to keep database latency low.
- The Next.js cache lives in the container filesystem; it's fine with one instance. Running more than one instance later needs a shared cache handler.
- Clerk webhooks need a public URL: production → production domain; the Clerk dev instance → the staging/preview URL.

## Non-functional requirements

| Area | Target |
|---|---|
| Performance | LCP < 2.5 s on mid-range phone (4G); set logging round-trip < 300 ms p95 |
| Availability | App runs on a single self-hosted Coolify server; the app container is stateless, so recovery = redeploy the last good image. Supabase and Clerk rely on their cloud SLAs. Health check at `/api/health` |
| Security | RLS on 100% of tables; RLS tests in CI; no service key in client bundle |
| Privacy | Users see only their own data, buddies' public profile, and shared session data. Account deletion removes personal data (GDPR) |
| Accessibility | WCAG 2.1 AA, contrast checked in both themes |
| Browser support | Last 2 versions of Chrome, Safari (iOS), Firefox, Edge |
| Observability | Error tracking with Sentry (`@sentry/nextjs`; browser, Node and edge; release = commit SHA, same as `/api/health`; source maps uploaded at build time; PII scrubbed in `beforeSend`; see README → Error tracking), privacy-friendly analytics (e.g. Plausible or Umami, can also run on Coolify), uptime monitoring of `/api/health`, container logs in Coolify |
