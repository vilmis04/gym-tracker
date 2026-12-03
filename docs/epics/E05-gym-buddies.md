# E05 · Gym Buddies

**Goal:** Users build a friend list ("gym buddies") through requests that the other person accepts.
**Milestone:** M2 · Train together
**Depends on:** E04

---

### E05-T01 · Buddy schema, RLS & helpers — `M`
**Why:** Buddy connections decide who can see whose profile and who can be invited to sessions, so the rules must live in the database.

**Scope**
- Migration for `buddy_connections` (see [data-model.md](../data-model.md#buddy_connections)) with status enum `pending | accepted | declined`.
- Constraints: no self-requests; one row per pair regardless of direction (unique index on `least/greatest`).
- RLS:
  - SELECT: requester or addressee.
  - INSERT: only as `requester_id = uid()` with status `pending`.
  - UPDATE: only the addressee, only `pending → accepted | declined`, sets `responded_at`.
  - DELETE: either side (cancel request or remove buddy).
- `are_buddies(a, b)` SQL function (`security definer`, `stable`).
- `search_users(query)` RPC: exact email match or display-name prefix (≥ 3 chars), excludes self, max 20 results, returns `id, display_name, avatar_url, relation` (`none | pending_out | pending_in | buddy`). Does not return emails.
- Extend `profiles` SELECT policy: visible to buddies and to users with a pending request either way.
- A declined request can be sent again after 30 days (prevents spam).

**Out of scope:** UI.

**Acceptance criteria**
- [x] RLS tests: user C cannot see or change a connection between A and B. — `tests/db/rls/buddy-connections.test.ts`: C's select returns nothing; C's update and delete match no row (row unchanged); C inserting a connection for A/B → `42501`.
- [x] Only the addressee can accept or decline; the requester trying to accept gets an error. — Same file: the addressee accepts / declines (`responded_at` set by the trigger); the requester accepting or declining → `42501` (update policy `with check`), row unchanged; answered rows can't be changed again.
- [x] Sending a request to yourself, or a second request for the same pair, is rejected. — Insert: self `23514`, same pair in either direction `23505` (`buddy_connections.test.ts`); RPC: `buddy_request_to_self`, `buddy_request_already_sent`, `buddy_request_already_buddies` (`tests/db/buddies/send-buddy-request.test.ts`).
- [x] `search_users` never returns an email field, and never returns the caller. — `tests/db/buddies/search-users.test.ts`: result keys are exactly `avatar_url, display_name, id, relation` and contain no `@`; searching your own email or a name prefix matching you returns others only.
- [x] `are_buddies(A, B)` is true only for `accepted` connections, in both directions. — `send-buddy-request.test.ts` (`are_buddies` block): accepted → true both ways; pending, declined, none → false; a third user asking about A/B gets false, the service role true, anon `42501`.
- [x] After a decline, a new request from the same requester is rejected for 30 days. — `send-buddy-request.test.ts`: declined 29 days ago → `buddy_request_cooldown` (details = when it's allowed again) and a plain insert → `23505`; 31 days ago → sent again (same row, `pending`, new `created_at`); the requester can't delete the declined row to skip it (`buddy-connections.test.ts`); the user who declined may send their own request at once.

**Done (E05-T01):**
- **Migration** `20261203101500_add_buddy_connections.sql` (idempotent; re-applied on a migrated database without errors): enums `buddy_connection_status` (`pending | accepted | declined`) and `buddy_relation` (`none | pending_out | pending_in | buddy`); `public.buddy_connections` as in [data-model.md](../data-model.md#buddy_connections) (FKs to `profiles` with `on delete cascade`, `requester_id` default `uid()`), checks `requester_id <> addressee_id` and `(status = 'pending') = (responded_at is null)`, unique pair index on `least/greatest`, indexes on both user columns; trigger `buddy_connections_set_responded_at` (`now()` on accept / decline, `null` when a row goes back to pending). RLS: select by either party; insert as `requester_id = uid()` with `pending`; update only `pending` → `accepted | declined` by the addressee (the requester passes `using` so they get `42501` from `with check` instead of a silent no-op); delete by either party, a `declined` row by the addressee only. Grants: `revoke all`, then `select, delete`, `insert (requester_id, addressee_id, status)`, `update (status)` to `authenticated`; nothing for `anon`. Table added to the `supabase_realtime` publication (guarded) for E05-T06.
- **Profiles:** the select policy is now "profiles: users can read own, buddy and requester profiles": own row, plus the other user of every `pending` / `accepted` connection of the caller (a subquery on `buddy_connections` under the caller's RLS; no `security definer` needed). GIN trigram index on `lower(f_unaccent(display_name))` for the name search.
- **Functions** (`security definer`, empty `search_path`, execute revoked from `public` / `anon`, granted to `authenticated`): `are_buddies(first_user_id, second_user_id)` (`stable`; a signed-in caller only gets answers about pairs they belong to; the service role any pair), `search_users(query)` (exact email, trimmed and case-insensitive, or a display-name prefix of ≥ 3 characters of the name or of any word in it, case- and accent-insensitive, LIKE wildcards escaped; excludes the caller; max 20, email match first then by name; returns `id, display_name, avatar_url, relation`), and `send_buddy_request(target_user_id)` for E05-T02 / E05-T05: one transaction with a per-pair advisory lock; new request → `pending_out`; the target already asked → accepted → `buddy`; after a decline the requester waits 30 days (`P0001 buddy_request_cooldown`, `details` = ISO time it opens), the user who declined can ask at once (the row flips direction); other errors `not_signed_in`, `buddy_request_to_self`, `buddy_request_target_not_found`, `buddy_request_already_sent`, `buddy_request_already_buddies` (stable `message` keys). Types regenerated (`src/types/database.ts`, `npm run db:types`).
- **Tests.** DB: `tests/db/rls/buddy-connections.test.ts` (16 tests: visibility, user C, insert rules, self / duplicate pair, answer by the addressee only, no re-answer, column grants, deletes incl. the declined-row rule, cascade on profile deletion, anon), `tests/db/rls/profiles.test.ts` (+3: buddies and pending requests see each other both ways, a third user doesn't; hidden after decline / removal), `tests/db/buddies/send-buddy-request.test.ts` (send, self / unknown, duplicate / already buddies, auto-accept, concurrent sends from both sides → one accepted row, cooldown and its end, decliner sends back, anon; `are_buddies`), `tests/db/buddies/search-users.test.ts` (email, partial email, name prefix / word / accents / < 3 characters, wildcards, never self or email, relations, limit + order, empty query, anon). Factories: `createBuddyConnection({ requester, addressee, status, respondedAt })`, `createUserWithProfile(overrides)`.
- **Deviations:** `are_buddies` parameters are named `first_user_id` / `second_user_id` (data-model.md had `a`, `b`; the naming rules forbid single letters) and it refuses to answer signed-in users about pairs they aren't part of (avoids leaking the friend graph through the RPC). A declined request stays as a row (it carries the cooldown), and is re-used by `send_buddy_request()` rather than a second row (one row per pair). Besides the plain insert the scope asks for, requests have the `send_buddy_request()` RPC (auto-accept, cooldown, race-free), which the app should use; a plain insert can never replace an existing pair row, so it is stricter, not looser. `search_users` also matches the start of any word of the name (e.g. the last name) and ignores accents; `declined` reads as `none` in `relation` for both sides. Profile deletion cascades to the user's connections (E10-T05 decides the rest of GDPR deletion). No UI, no translations.

**Already in place (E05-T01) for later tasks:** **T02** — search with `supabase.rpc("search_users", { query })` (`relation` is typed as the `buddy_relation` enum; `avatar_url` is typed `string` by the generator but is `null` without a photo — parse rows with zod) and send with `supabase.rpc("send_buddy_request", { target_user_id })` → `"pending_out" | "buddy"`; map `error.message` keys to translations (`buddy_request_cooldown`'s `error.details` is the ISO date it opens). **T03** — incoming: `from("buddy_connections").select(...).eq("addressee_id", me).eq("status", "pending")`, outgoing the same with `requester_id`; names and photos through a join on `profiles` (visible for pending rows); accept / decline with `.update({ status: "accepted" | "declined" }).eq("id", id)` (RLS: addressee only), cancel / refuse with `.delete().eq("id", id)`. Declining is final for 30 days for the requester; the requester's outgoing list should filter `status = 'pending'`, so a decline simply disappears. **T04** — accepted rows from either side; "Buddies since" = `responded_at`; remove with `.delete()`. **T05** — `profiles.invite_code` already exists (E04-T03; 16 base64url characters, unique, not writable by users); a lookup by code needs a new `security definer` RPC (strangers' profiles are hidden by RLS), then `send_buddy_request()` handles send / auto-accept. **T06** — `buddy_connections` is already in the `supabase_realtime` publication; subscriptions get rows the user may select (DELETE events carry only the primary key). DB tests: `createUserWithProfile()`, `createBuddyConnection()` from `tests/factories`.

**Depends on:** E04-T03

### E05-T02 · Find users & send request — `M`
**Why:** Users need to find their friends in the app and connect with them quickly.

**Scope**
- "Add buddy" button on the Buddies page opens a sheet with a search field (uses `search_users`).
- Result rows: avatar, name, and an action depending on relation: **Send request**, **Requested** (disabled, with cancel), **Accept** (if they already requested you), **Buddies** (disabled).
- If you send a request to someone who already requested you, both become buddies automatically.
- Hint text: "Search by full email or name".
- Toast confirmations and translated errors.

**Out of scope:** Invite link (E05-T05).

**Acceptance criteria**
- [x] Searching a full email finds that user; a partial email finds nothing; a name prefix of ≥ 3 letters finds matching users. — `tests/db/buddies/buddy-request-actions.test.ts` (`searchUsers`: full email → the user, email minus one character → nothing, "tom" and the last-name prefix "zuk" → Tomas Žukauskas); `tests/e2e/buddies.spec.ts` (partial email → "No one found", full uppercase email → B); fewer than 3 characters aren't sent (`add-buddy-button.test.tsx`).
- [x] Each result shows the correct action for the current relation, and it updates right after the action without reload. — `add-buddy-button.test.tsx`: Send request / Accept / Requested + cancel / Buddies per relation; send → Requested + cancel, accept → Buddies, cancel → Send request, all without searching again; a stale relation (`NOT_FOUND`) reloads the results. e2e: A sees Requested, B sees Buddies after accepting.
- [x] Sending to someone who already requested you makes you buddies immediately. — `send_buddy_request` auto-accepts (E05-T01 tests); `sendBuddyRequest()` returns `became_buddies` and the row stored as `accepted` (`buddy-request-actions.test.ts`); the row shows **Buddies** with "You and {name} are now gym buddies" (`add-buddy-button.test.tsx`).
- [x] Empty, loading and no-result states are translated and look calm in both themes. — `buddies.*` messages in lt / en (`npm run i18n:check`); idle `EmptyState`, skeleton rows, no-result and error empty states with a polite status; screenshots at 390 / 360 px in light and dark (see design-system.md → Buddies / Add-buddy sheet).
- [x] e2e test: A sends, B sees request. — `tests/e2e/buddies.spec.ts`: A finds B by email and sends; B finds A and sees "Wants to be your gym buddy" / **Accept**, accepts, both see Buddies. Gated on Clerk keys, a second Clerk test user and the service-role key (not run in this sandbox or CI yet; see Done note).

**Done (E05-T02):**
- **UI.** The Buddies page header has the mock-up's round **+** (`PageHeader` got an optional `action`), which opens the Add-buddy sheet (`AddBuddyButton`, `src/features/buddies/components/`): full-height on phones, right panel on desktop; field "Email or name" with the hint "Search by full email or name"; idle / loading / no-result / error states; rows with avatar, name and the relation's action (see [design-system.md → Buddies / Add-buddy sheet](../design-system.md#buddies--add-buddy-sheet-e05-t02)). Toasts for every outcome; failures show the translated `errors.*` text.
- **Data.** Search from the browser: `searchUsers(client, query, { signal })` (`search-users.ts`) calls `search_users` with the user's Clerk token (`useSupabaseBrowserClient()`), parses rows with zod (`avatar_url` may be `null`), 200 ms debounce, stale requests aborted, nothing sent under 3 characters or before Clerk has loaded the user (`useUserSearch()`). Mutations are Server Actions in `actions.ts` (`withAction()`, user from Clerk's `auth()`, RLS as the user): `sendBuddyRequest({ userId })` → `SendBuddyRequestOutcome` (`requested`, `became_buddies`, `already_requested`, `already_buddies`, `cooldown` + `allowedAt`; self → `VALIDATION`, unknown → `NOT_FOUND`), `acceptBuddyRequest({ userId })` (addressee's update of the pending row, `NOT_FOUND` if gone) and `cancelBuddyRequest({ userId })` (requester's delete of the pending row). The row shows the action's relation at once; the next search answer replaces it with the database's.
- **Tests.** Unit: `actions.test.ts` (auth, validation, every `send_buddy_request` error key, cooldown date, unknown errors reported), `search-users.test.ts`, `add-buddy-button.test.tsx` (17: states, debounce/trim, each relation's action, send / auto-accept / cooldown / accept / cancel, stale reload, failures, focus), `page-header.test.tsx` (+1). DB: `tests/db/buddies/buddy-request-actions.test.ts` (10). e2e: `tests/e2e/buddies.spec.ts` + `tests/e2e/helpers/buddies.ts`.
- **Decisions / deviations.** "Requested" and "Buddies" are status text (muted, with an icon) rather than disabled buttons; cancel is a 44 px × button next to "Requested". The relation updates when the action answers (button spinner meanwhile), not before it: no rollback needed, and a stale relation just reloads the list. "B sees request" is B's search result for A showing **Accept** — the incoming cards are E05-T03. Accepting is its own action (update of the pending row) rather than a second `send_buddy_request`, so a request cancelled meanwhile is reported instead of silently turning into a new request. The Add-buddy sheet isn't on the design canvas; it follows the Combobox phone sheet and the Buddies rows. The unused `logExampleSet` example action (`src/lib/actions/example-action.ts`, "replace with real actions (E05) and delete") was removed. No migration.

**Already in place (E05-T02) for later tasks:** **T03** — `acceptBuddyRequest({ userId: requesterId })` and `cancelBuddyRequest({ userId: addresseeId })` are ready for the request cards and the outgoing list (add a `declineBuddyRequest` the same way: `.update({ status: "declined" })`, addressee only); put the outgoing list in the sheet below `<UserSearch />` in `add-buddy-button.tsx` (e.g. while the search is idle). Server Actions don't refresh the page: call `refresh()` from `next/cache` (or update client state) where the page's own lists must change. **T04** — the + button already sits in the header; the page body (`src/app/[locale]/(app)/buddies/page.tsx`) still shows the placeholder empty state. **T05** — "Share my invite" goes in the same sheet; after resolving the code, `sendBuddyRequest()` handles send / auto-accept / cooldown. **T06** — `useUserSearch().refresh()` reloads the open search silently if a realtime event should update it. Messages: `buddies.*`.

**Depends on:** E05-T01, E02-T04

### E05-T03 · Incoming / outgoing requests — `S`
**Why:** Users need to act on requests they received and keep track of the ones they sent.

**Scope**
- **Incoming:** shown as cards at the top of the Buddies page ("Tomas wants to be your gym buddy") with **Accept** / **Decline** (no separate Requests tab — see [mock-ups](../ui-mockups.md)).
- **Outgoing:** avatar, name, sent date, **Cancel**, listed in the Add-buddy sheet (Q14).
- No count badge on the nav item; Home shows pending buddy requests together with session invitations.
- Optimistic updates with rollback on error.

**Out of scope:** Push/email notifications.

**Acceptance criteria**
- [x] Accepting moves the person to the buddy list immediately and the request card disappears (also from Home). — `buddies-page-content.test.tsx`: while `acceptBuddyRequest` is still running the card is gone and the person is first in "Your buddies", then the toast; the server's lists take over after `refresh()`. `buddies-overview.test.ts`: after accepting both users have each other as buddies and the Home count drops. e2e (`buddies.spec.ts`, gated): B accepts the card, it disappears, A is in B's list, Home has no row any more; A sees B too.
- [x] Declining removes the request from the incoming list; the requester sees it removed from their outgoing list (the reason isn't shown). — `buddies-page-content.test.tsx` (card gone at once, "Request from {name} declined"); `buddy-request-actions.test.ts` (`declineBuddyRequest`: row `declined`, only a pending request to you); `buddies-overview.test.ts` (neither user's lists show it afterwards: declined rows are never read); e2e: B declines, A's "Sent requests" is empty.
- [x] Cancelling an outgoing request removes it for both users. — `add-buddy-button.test.tsx` (sent-request row gone at once, toast; rolled back on failure); `buddies-overview.test.ts` (gone from both users' lists); e2e: B cancels from the sheet, A's card and Home row are gone.
- [x] The pending count on Home is correct and the row is hidden at 0. — `buddies-overview.test.ts` (`countIncomingBuddyRequests`: only pending requests to the user; 0 when signed out); `pending-buddy-requests-link.test.tsx` (EN / LT plurals, link to `/{locale}/buddies`, nothing at 0); e2e: "1 buddy request" opens the Buddies page, gone after accepting.
- [x] Empty states for both lists. — `buddies-page-content.test.tsx` (no requests and no buddies → "Your gym buddies and buddy requests will appear here."; buddies only → no card area); `add-buddy-button.test.tsx` ("Requests you send will appear here." in EN / LT); screenshots at 390 / 360 px, light and dark.

**Done (E05-T03):**
- **UI.** Buddies page: incoming request cards on top (mock-up: avatar, "**Tomas** wants to be your gym buddy", **Decline** / **Accept**), then a minimal buddy list (avatar, name, "Buddies since {date}", most recently accepted first), or one empty state. Add-buddy sheet: "Sent requests" below the idle search (avatar, name, "Sent {date}", **Cancel**; empty line). Home: the pending row "{count} buddy requests" (mock-up style: bordered 52 px link, `destructive` dot, chevron) to the Buddies page, hidden at 0. See [design-system.md → Buddies page requests, buddy list and Home's pending row](../design-system.md#buddies-page-requests-buddy-list-and-homes-pending-row-e05-t03).
- **Data.** Reads in Server Components (`src/features/buddies/queries.ts`, RLS as the user): `getBuddiesOverview()` reads the user's `pending` and `accepted` connections in one query with both profiles embedded (zod-parsed; an accepted row must have `responded_at`) and splits them into incoming / outgoing (newest first) and buddies; `countIncomingBuddyRequests()` counts in the database (`head: true`). New Server Action `declineBuddyRequest({ userId: requesterId })` (addressee's update of the pending row to `declined`, `NOT_FOUND` otherwise). All four buddy actions now call `refresh()` (`next/cache`) after the database call, also when it failed, so the page re-renders with the database's state in the action's response. `getSignedInUserId()` (`src/lib/auth/`) is shared by the actions and queries.
- **Optimistic updates.** `BuddiesPageContent` and `OutgoingRequestList` apply the change with `useOptimistic` inside the action's transition (card / row gone at once, an accepted person added to the list); the transition ends with the refreshed props, or, on failure, with the old ones (rollback) plus a translated toast. Focus moves to the content / the "Sent requests" heading instead of being lost with the removed button. Checked in a real browser too: with the action failing, the card disappears and comes back with the toast.
- **Tests.** Unit: `buddies-page-content.test.tsx` (10), `pending-buddy-requests-link.test.tsx` (5), `add-buddy-button.test.tsx` (+5, sent requests), `actions.test.ts` (refresh after the action, not before validation / sign-in). DB: `tests/db/buddies/buddies-overview.test.ts` (8), `buddy-request-actions.test.ts` (+2, decline). e2e: two tests in `tests/e2e/buddies.spec.ts` (gated as before; not run here). `createBuddyConnection()` takes `createdAt`.
- **Decisions / deviations.** One read for the whole Buddies page and re-render after every action (`refresh()` + `useOptimistic`, the Next.js "interactive apps" pattern) instead of a client store: the lists are in the first HTML, and the same re-render serves T04 and T06. The incoming list's empty state is the page's empty state (no "no requests" line above a buddy list: it would be permanent noise); the outgoing list has its own line. The buddy list is minimal (no row action, ⋯ menu, "Last trained together", filter; ordered by acceptance), so accepting can show the person "in the buddy list" now; E05-T04 completes it. Home's pending row covers buddy requests only (no sessions yet) and sits below the placeholder; the mock-up's row is for session invitations, E07 adds its own row. Toasts confirm accept / decline / cancel (not in the scope, consistent with T02). The LT card text is gender-neutral ("kviečia tapti treniruočių draugais"). No migration.

**Already in place (E05-T03) for later tasks:** **T04** — `getBuddiesOverview().buddies` (`Buddy`: `connectionId`, `user`, `buddiesSince` = `responded_at`) and `BuddyList` (`src/features/buddies/components/buddy-list.tsx`) are the place to build the full list: replace `compareNewestBuddyFirst` in `queries.ts` with the last-shared-session order, add the row action, ⋯ menu (a `removeBuddy` action: `.delete()` of the accepted row, then `refresh()`; optimistic removal like `OutgoingRequestList`) and the filter; the empty state lives in `BuddiesPageContent` (add the "Add buddy" action there). **T05** — "Share my invite" goes into `AddBuddyButton`'s `idleContent` next to `OutgoingRequestList` (or below the search); `sendBuddyRequest()` already calls `refresh()`. **T06** — everything on the Buddies page and Home comes from the server render, so a realtime event (or window focus) only needs `router.refresh()` (`next/navigation`) — e.g. one client listener in the `(app)` layout subscribed to `buddy_connections` changes for the user, which refreshes and shows the toasts (dedupe by row id + status). `useUserSearch().refresh()` reloads an open search. Messages: `buddies.*`, Home row `home.buddyRequests`.

**Depends on:** E05-T01

### E05-T04 · Buddy list — `S`
**Why:** The buddy list is the people you can train with; it should be easy to scan and manage.

**Scope**
- Buddies page tab **Buddies**: avatar, name, "Buddies since {date}", "Last trained together {relative date}" or "Not trained together yet".
- Sorted by last shared session (most recent first), then name.
- Tapping a row: **Start session with…** (opens E07-T02 with the buddy pre-selected). Row "⋯" menu (long-press on mobile): **Remove buddy** (confirmation dialog). No "View progress together" (D10).
- "Add buddy" is a round + button in the page header.
- Local filter field when the list has more than 10 buddies.

**Out of scope:** Buddy profile page.

**Acceptance criteria**
- [x] List shows only accepted buddies in the described order. — `buddies-overview.test.ts`: only `accepted` rows of the user land in `buddies` (pending ones are requests, declined and other people's rows never read); `sort-buddies.test.ts` + `buddy-list.test.tsx`: most recent shared session first, never-trained buddies after them, ties by name in the user's language (LT: C < Č < D, Z < Ž), then by connection. Until E07 nobody has trained together, so the list is in name order (see Done note).
- [x] Removing a buddy requires confirmation and removes them from both users' lists. — `buddies-page-content.test.tsx`: ⋯ → **Remove buddy** opens "Remove buddy?" and nothing is removed until **Remove**; then the row is gone at once, toast "{name} removed from your buddies"; Cancel keeps the buddy (focus back on ⋯); failure rolls back with a toast. `buddies-overview.test.ts`: after `removeBuddy()` from either side neither user has the other in their list; only an accepted connection of your own is touched; removing twice succeeds; a removed buddy can be asked again at once. e2e (`buddies.spec.ts`, gated): A cancels once, then removes B; both see the empty state.
- [ ] After removal, past shared sessions and their data stay unchanged for both users. — **Deferred to E07** (no sessions exist yet). What is in place: removing deletes only the `buddy_connections` row, which nothing references, and no trigger or cascade runs on it (`buddies-overview.test.ts`: other rows untouched). E07-T01 must keep session membership independent of the buddy connection (`are_buddies` only checked when inviting); noted under E07-T01 / E07-T02, with an RLS test to add there.
- [ ] "Start session with…" opens the create form with that buddy already invited. — **Deferred to E07-T02** (the create form and its route don't exist; a link now would be a 404). Rows are not links yet and have no chevron; E07-T02 makes them a link to `/{locale}/sessions/new?buddy={userId}` (see the note under E07-T02).
- [x] Empty state with an "Add buddy" button. — `buddies-page-content.test.tsx`: no requests and no buddies → `EmptyState` with "+ Add buddy", which opens the Add-buddy sheet (search + sent requests); e2e: after removing the only buddy, the empty state's button opens the sheet. Screenshots in both themes.

**Done (E05-T04):**
- **UI.** `BuddyList` (`src/features/buddies/components/buddy-list.tsx`): the mock-up's rows (min 68 px, 40 px avatar, name 16 px medium) with two muted 14 px lines, "Last trained together {relative}" / "Not trained together yet" and "Buddies since {date}" (next-intl `relative()` / `date()` presets); a 44 px ghost ⋯ button "More actions for {name}" with a `DropdownMenu` holding **Remove buddy** (destructive, `Trash2`); a long press on the row (500 ms, cancelled by moving > 10 px, i.e. scrolling) and `contextmenu` (Android long press, right click) open the same menu (`useLongPress()`, `src/components/ui/use-long-press.ts`; the row disables text selection and the iOS callout). **Remove buddy** opens `RemoveBuddyDialog` (`role="alertdialog"`, "Remove buddy?", "You and {name} will no longer be gym buddies. Your past sessions together and their data stay as they are for both of you.", **Cancel** / **Remove** destructive; stacked with Remove on top on phones, Cancel focused first). With more than 10 buddies a filter field ("Filter buddies", placeholder "Filter by name") sits above the list: name contains the text, case- and accent-insensitive (`normalizeSearchText`), with a polite "No buddies match “…”." line; it disappears (and stops filtering) when the list shrinks to 10. The empty state got "+ Add buddy" (`AddBuddyButton variant="labelled"`, secondary, the same sheet as the header's +). See [design-system.md → Buddy list](../design-system.md#buddy-list-e05-t04).
- **Order.** `sortBuddies(buddies, collator)` (`src/features/buddies/sort-buddies.ts`) in `BuddyList`, with an `Intl.Collator` of the active locale: last shared session first (never trained last), then name, then connection id. Sorting in the client uses the user's language for names and also places optimistic entries (a just-accepted buddy) correctly; `getBuddiesOverview()` no longer orders buddies (`compareNewestBuddyFirst` removed).
- **Data.** `Buddy.lastTrainedTogetherAt: string | null`, always `null` from `getBuddiesOverview()` until E07 fills it (seam; see E07-T02 note). New Server Action `removeBuddy({ connectionId })`: deletes the row by id with `status = 'accepted'` under RLS (either side; another user's or a pending row matches nothing), then `refresh()`. It is idempotent: a connection already gone (the other user removed you first) is a success, since the user's goal is reached. Input is the connection id (`z.uuid()`), not the user id, so the delete needs no `or()` filter built from input.
- **Optimistic removal.** `BuddiesPageContent`'s `useOptimistic` reducer now takes `{ type: "answer" | "remove" }` changes; the row disappears at once, focus moves to the page content, a toast confirms; a failure rolls back with the translated error toast. The removal starts when the dialog has finished closing (`onCloseAutoFocus`, ≈150 ms), because the dialog's focus trap would otherwise pull focus back from the page. Checked in a real browser (Chromium, touch emulation): long press opens the menu without selecting text; Cancel returns focus to ⋯; with the Server Action held the row is gone, and it comes back with the toast when the action fails (signed out).
- **Tests.** Unit: `buddy-list.test.tsx` (10: lines in EN / LT, order, no filter at 10, filter at 11 ignoring case and accents, no-match line, filter gone at 10, long press, scroll cancels it, `contextmenu`), `sort-buddies.test.ts` (3), `buddies-page-content.test.tsx` (+4: confirm + optimistic removal + focus + toast, cancel, rollback, LT; empty state's Add buddy opens the sheet), `actions.test.ts` (+3: `removeBuddy` validation, delete filters, refresh). DB: `buddies-overview.test.ts` (+4: removal from either side for both users, idempotent, only own accepted rows, ask again after removal; buddies compared unordered). e2e: one more test in `buddies.spec.ts` (gated as before; not run here); `openAddBuddySheet()` clicks the header's + (`.first()`), since the empty state has a second "Add buddy".
- **Decisions / deviations.** No Tabs: the mock-up and E05-T03 put the incoming request cards above the list on one page, so the scope's "tab **Buddies**" is the list section itself. "Start session with…" is not shown yet (rows aren't links, no chevron) rather than linking to a 404 or showing a disabled item; E07-T02 adds it. The mock-up's single meta line becomes two lines (trained together, buddies since), since the scope asks for both. The empty state's button is secondary so the header's + stays the one primary action. Removal confirmation is a centered `Dialog` (the design system's confirmation pattern), not a sheet. No migration.

**Already in place (E05-T04) for later tasks:** **T05** — the empty state's "+ Add buddy" opens the same sheet (`AddBuddyButton variant="labelled"`), so "Share my invite" added to the sheet shows up there too; `openAddBuddySheet()` in the e2e helpers clicks the header's + (`.first()`). **T06** — removing a buddy is a `DELETE` on `buddy_connections`: realtime DELETE events carry only the primary key (`id`), so a listener can't tell who removed whom or the status; just `router.refresh()` (no toast for removals, or match the id against the rendered list). `removeBuddy()` is idempotent, so a refresh racing a removal is harmless. **E07** — fill `Buddy.lastTrainedTogetherAt` in `getBuddiesOverview()` (e.g. one RPC returning the latest completed shared session per buddy) and make the rows links to the create form (notes under E07-T01 / E07-T02).

**Depends on:** E05-T01

### E05-T05 · Invite link — `S`
**Why:** In the gym it's faster to show a QR code than to type an email.

**Scope**
- Column `profiles.invite_code` (random, URL-safe, unique).
- "Share my invite" in the Add-buddy sheet: shows link `/{locale}/buddies/add/{code}`, a QR code, a copy button and native share (Web Share API).
- Opening the link: if signed out, go through sign-in and come back; then show the inviter's avatar/name and a **Send request** button (or auto-accept if they already requested).
- **Regenerate link** invalidates the old code.

**Out of scope:** Links that expire automatically.

**Acceptance criteria**
- [ ] Scanning the QR with a phone opens the link and, after sign-in, shows the inviter with a working "Send request" button.
- [ ] An invalid or regenerated code shows a friendly "Link no longer valid" page.
- [ ] Opening your own link shows "This is your link".
- [ ] Share uses the native share sheet on mobile and copy-to-clipboard on desktop.

**Depends on:** E05-T02

### E05-T06 · In-app notifications for buddy events — `S`
**Why:** Users should notice new requests and accepted requests without checking the Buddies page.

**Scope**
- Subscribe to `buddy_connections` changes for the current user (Supabase Realtime), plus refetch on window focus.
- Toast when a new request arrives ("Jonas wants to be your gym buddy" with **View**) or when someone accepts yours.
- Updates the pending count on Home and the request cards live.

**Out of scope:** Email and push notifications; a notifications inbox.

**Acceptance criteria**
- [ ] When A sends a request, B (with the app open) sees a toast and the request card within 3 seconds, without reloading.
- [ ] When B accepts, A sees a toast and B appears in A's list.
- [ ] No duplicate toasts for the same event.
- [ ] Works after the phone wakes from sleep (refetch on focus).

**Depends on:** E05-T03
