# Features

One folder per feature (`buddies`, `sessions`, `exercises`, `logging`, `progress`, `settings`, `landing`).
Each feature owns:

- `components/` — UI used only by this feature
- `actions.ts` — Server Actions (mutations), validated with zod, returning `Result<T>`
- `queries.ts` — reads (called from Server Components)
- `schemas.ts` — zod schemas shared by client and server

Files are added with the feature epics. `settings/` (E04-T04) has only `components/` (the settings page's sections); its Server Action, `savePreferences`, is in `src/lib/profiles/` because the avatar menu uses it on every page. See [docs/architecture.md](../../docs/architecture.md#code-structure). `buddies/` (E05-T02): `actions.ts` (`sendBuddyRequest`, `acceptBuddyRequest`, `cancelBuddyRequest`, each `{ userId }` of the other user), `search-users.ts` (`searchUsers(client, query, { signal })`, the `search_users` RPC from the browser so a stale search can be aborted; `SEARCH_MIN_QUERY_LENGTH`), `schemas.ts`, `buddies.types.ts`, and `components/`: `AddBuddyButton` (the header's round + and the Add-buddy sheet), `UserSearch`, `UserSearchResultRow`, `useUserSearch()`, `useBuddyRequestActions()`. E05-T03 adds `declineBuddyRequest` (every buddy action now ends with `refresh()`), `queries.ts` (`getBuddiesOverview()`: incoming / outgoing requests and buddies in one read; `countIncomingBuddyRequests()` for Home), and `components/`: `BuddiesPageContent` (incoming request cards + buddy list with `useOptimistic`), `IncomingRequestCard`, `BuddyList`, `OutgoingRequestList` (in the Add-buddy sheet), `PendingBuddyRequestsLink` (Home's row), `buddy-action-results.ts` (`runBuddyAction()`, `getRequestFailureMessageKey()`). `landing/` (E04-T05): `components/` (`BenefitList`, `ContinueWithGoogle`, types in `landing.types.ts`) and `open-graph/` (`renderLandingOpenGraphImage()`, server only, and `landing-open-graph-image-route.ts`: its path and size for the page's metadata).
