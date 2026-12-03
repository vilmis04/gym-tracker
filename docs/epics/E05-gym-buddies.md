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
- [ ] Searching a full email finds that user; a partial email finds nothing; a name prefix of ≥ 3 letters finds matching users.
- [ ] Each result shows the correct action for the current relation, and it updates right after the action without reload.
- [ ] Sending to someone who already requested you makes you buddies immediately.
- [ ] Empty, loading and no-result states are translated and look calm in both themes.
- [ ] e2e test: A sends, B sees request.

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
- [ ] Accepting moves the person to the buddy list immediately and the request card disappears (also from Home).
- [ ] Declining removes the request from the incoming list; the requester sees it removed from their outgoing list (the reason isn't shown).
- [ ] Cancelling an outgoing request removes it for both users.
- [ ] The pending count on Home is correct and the row is hidden at 0.
- [ ] Empty states for both lists.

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
- [ ] List shows only accepted buddies in the described order.
- [ ] Removing a buddy requires confirmation and removes them from both users' lists.
- [ ] After removal, past shared sessions and their data stay unchanged for both users.
- [ ] "Start session with…" opens the create form with that buddy already invited.
- [ ] Empty state with an "Add buddy" button.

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
