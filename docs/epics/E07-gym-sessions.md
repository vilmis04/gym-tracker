# E07 · Gym Sessions

**Goal:** Users create gym sessions, invite gym buddies, and move sessions through planned → active → completed.
**Milestone:** M2 · Train together
**Depends on:** E05

---

### E07-T01 · Session schema, RLS & lifecycle — `M`
**Why:** Sessions define who can see and log which data, so the rules for membership, invites and status must be enforced in the database.

**Scope**
- Migrations for `gym_sessions` and `session_participants` (see [data-model.md](../data-model.md#gym_sessions)); `invite_status` adds `removed` and `left` (Q4).
- Trigger: on session insert, add the owner as participant with role `owner`, `invite_status = accepted`.
- `is_session_member(session, user)` — accepted participant (`security definer`, `stable`).
- Status transitions enforced by a trigger: `planned → active | cancelled`, `active → completed | cancelled`, `completed → active` (reopen, only within the edit window). `started_at`/`completed_at` set automatically.
- RLS:
  - Sessions: SELECT for members and invited users; INSERT with `owner_id = uid()`; UPDATE of details by owner; status change by any member.
  - Participants: SELECT for members/invitees of that session; INSERT (invite) only by owner, only for buddies (`are_buddies`); invitee updates own `invite_status` (`invited → accepted | declined`, `accepted → left`); owner can set `removed`.
- Extend `profiles` SELECT policy to co-participants.

**Out of scope:** UI; edit lock (E07-T06).

**Acceptance criteria**
- [x] Creating a session adds the owner as an accepted participant automatically. — `tests/db/rls/gym-sessions.test.ts`: a user's insert (through RLS) returns the planned session, and its participant list is exactly the owner with `role = owner`, `invite_status = accepted`, `invited_by = null`, `responded_at` set (after-insert trigger `gym_sessions_add_owner_participant`).
- [x] Inviting a user who is not the owner's buddy fails (RLS test). — `tests/db/rls/session-participants.test.ts`: a stranger, a pending request and a declined request → `42501`, nothing inserted; a buddy is invited (`invited`, `invited_by` = owner); a member inviting their own buddy, invites to completed / cancelled sessions and inserts with `invite_status` / `role` → `42501`. Checked to fail with `are_buddies` taken out of the policy.
- [x] A non-member cannot see the session or its participant list. — `gym-sessions.test.ts` / `session-participants.test.ts`: owner, accepted member and invitee see the session and the whole list; declined, left and removed users and strangers see no session (a former participant sees only their own participant row); anon `42501`.
- [x] Invalid transitions (e.g. `completed → planned`, `cancelled → active`) are rejected with a clear error. — `gym-sessions.test.ts`: `completed → planned | cancelled`, `cancelled → active | planned`, `planned → completed`, `active → planned` → `23514 session_status_transition_invalid`, `details` "A session can't go from completed to planned.", `hint` listing the allowed moves; status unchanged. Reopen 8 days after completion → `P0001 session_locked` (`details` = when the window closed), 6 days → reopened. A new session must be planned or active (`23514 session_initial_status_invalid`). Invitations: `declined | left | removed → accepted`, `accepted → declined | invited` → `23514 session_invite_status_transition_invalid`.
- [x] Only the invitee can accept/decline their invitation; only the owner can remove a participant. — `session-participants.test.ts`: the invitee accepts / declines (`responded_at` set) and an accepted participant leaves (then sees no session); the owner answering for them → `42501 session_invitation_response_invitee_only`, another participant matches no row; the owner removes invited and accepted participants (they lose access); a member matches no row, the participant removing themselves → `42501 session_participant_removal_owner_only`; the owner's own row can't leave or be removed (`23514 session_owner_cannot_leave`); only `invite_status` is writable, no deletes.
- [x] `started_at` and `completed_at` are filled in when status changes. — `gym-sessions.test.ts`: insert as `active` sets `started_at`; `planned → active` sets `started_at`, `active → completed` sets `completed_at` (keeps `started_at`), reopen clears `completed_at`, cancelling keeps `started_at` (null when cancelled while planned); users can't write either column (`42501`).

**Note from E05-T04 (buddy removal):** removing a buddy deletes their `buddy_connections` row (`removeBuddy()`, either side). Session membership must not depend on that row once someone is invited or has joined: check `are_buddies` only in the participant INSERT (invite) policy, never in the SELECT / UPDATE policies of sessions, participants or logged data, and don't reference `buddy_connections` with a foreign key or trigger. Add an RLS test: A and B share a completed session, A removes B, both still see the session and its sets unchanged (E05-T04's deferred criterion "After removal, past shared sessions and their data stay unchanged for both users").

**Done (E07-T01):**
- **Migration** `20261204090000_add_gym_sessions.sql` (idempotent; re-applied on a migrated database without errors): enums `gym_session_status` (`planned | active | completed | cancelled`), `session_participant_role` (`owner | participant`), `session_invite_status` (`invited | accepted | declined | left | removed`); tables `public.gym_sessions` and `public.session_participants` as in [data-model.md](../data-model.md#gym_sessions) (FKs to `profiles` with `on delete cascade`, `invited_by` `on delete set null`, participants cascade with their session; no FK or trigger on `buddy_connections`). Checks: title / location trimmed, 1–100 characters, or null; `started_at` null while planned and set once active / completed; `completed_at` set exactly when completed; the owner row is always accepted (one per session, partial unique index); `responded_at` null exactly while invited.
- **Triggers:** `gym_sessions_prepare_insert` (new sessions are `planned` or `active` only, `started_at` = now() when active, timestamps from users ignored), `gym_sessions_add_owner_participant` (after insert, `security definer`: owner row `owner` / `accepted`), `gym_sessions_enforce_update` (only the owner edits title / time / location or cancels; transitions planned → active | cancelled, active → completed | cancelled, completed → active within 7 days of `completed_at`; sets `started_at` / `completed_at`, reopen clears `completed_at`), `gym_sessions_set_updated_at` (`set_updated_at()`), `session_participants_enforce_invite_status` (invited → accepted | declined | removed, accepted → left | removed; the invitee answers / leaves, the owner removes, the owner row never changes; sets `responded_at`). The service role (no `uid()`) skips the "who" checks, never the transitions.
- **Functions:** `is_session_member(target_session_id uuid, target_user_id text)` (`security definer`, `stable`: accepted participant, owner included; a signed-in caller gets `false` for sessions they can't see), `can_view_session(target_session_id uuid)` (`security definer`, `stable`: the caller is accepted or invited), `is_within_session_edit_window(session_completed_at timestamptz)` (`stable`: `> now() - 7 days`, D7, the one place the window is defined). Execute revoked from `public` / `anon`, granted to `authenticated`.
- **RLS** (`authenticated` only): sessions — select by the owner or `can_view_session(id)`; insert with `owner_id = uid()`; update by members (`is_session_member`), the trigger narrowing details and cancel to the owner; no delete. Participants — select own rows or `can_view_session(session_id)`; insert by the session's owner only, as `participant` / `invited` / `invited_by = uid()`, only to planned / active sessions, only when `are_buddies(uid(), user_id)`; update own row (invitee) or any row of an owned session to `removed` (owner); no delete. Grants: sessions `insert (owner_id, title, scheduled_at, status, location)`, `update (title, scheduled_at, status, location)`; participants `insert (session_id, user_id)`, `update (invite_status)`; nothing for `anon`. Profiles: the select policy is now "profiles: self, buddies, requests and co-participants can read" (adds everyone on the participant list of a session the caller is accepted in or invited to). Both tables are in the `supabase_realtime` publication (default replica identity). Types regenerated.
- **Tests.** `tests/db/rls/gym-sessions.test.ts` (19: owner auto-participant, start now, insert rules, visibility by status, valid and invalid transitions, edit window 6 vs 8 days, member vs owner rights, invitees / strangers, column grants, title / location checks, anon, the window function), `tests/db/rls/session-participants.test.ts` (21: invite a buddy, non-buddies, who / where can invite, insert grants, list visibility, accept / decline, answering for someone else, leave, remove (invited / accepted), invalid invitation transitions, owner can't leave, column grants, **buddy removal**: A invites B, B accepts, B completes, A removes B as a buddy → both still see the session, the unchanged participant list and each other's profile; `is_session_member`; anon), `tests/db/rls/profiles.test.ts` (+1: co-participants and invitees see each other's profiles, a leaver and a stranger don't). Factories: `createGymSession({ owner, status, completedAt, overrides })`, `addSessionParticipant({ session, user, inviteStatus })`.
- **Decisions and deviations:** cancelling is owner-only (data-model's RLS summary, E07-T05's owner actions; the scope's "status change by any member" covers start / complete / reopen). Reopening clears `completed_at` and completing again sets a new one, so the 7-day window restarts from the last completion (E07-T06 may tighten this). Invites only to planned / active sessions; re-inviting someone who declined, left or was removed isn't possible yet (primary key; needs an owner `→ invited` transition or RPC, E07-T05). Extra column `session_participants.created_at` (when invited, for the Invitations list order). `invited_by` is null on the owner's row. Users can't delete sessions or participant rows. The buddy-removal test covers the session and participants; sets are covered in E08 (`session_sets` RLS tests must repeat it). `is_session_member` parameters are `target_session_id` / `target_user_id` (data-model had `session`, `user`; `user` is reserved and the naming rules want full names).

**Already in place (E07-T01) for later tasks:** **T02** — create with `from("gym_sessions").insert({ title, scheduled_at, location, status: "planned" | "active" }).select().single()` (owner defaults to `uid()`; the owner row is added by the database), then invite with `from("session_participants").insert(buddyIds.map((user_id) => ({ session_id, user_id })))` (non-buddies → `42501`; trim title / location, ≤ 100 characters, empty → null). "Plan for later" with a past time is app validation; the database accepts any `scheduled_at`. `lastTrainedTogetherAt`: latest `started_at` (or `scheduled_at`) of `completed` sessions where both users are `accepted` participants. **T03** — query from `session_participants` with `user_id = me` (indexed) joined to `gym_sessions`: Upcoming = `invite_status = accepted` and status `active` / `planned`; Invitations = `invite_status = invited` (order by `created_at`); History = `completed` / `cancelled`. **T04** — accept / decline / leave: `.update({ invite_status }).eq("session_id", id).eq("user_id", me)`; errors `session_invitation_response_invitee_only`, `session_invite_status_transition_invalid`, `session_owner_cannot_leave` (owner can't leave). **T05** — status: `.update({ status })` (any member; cancel owner-only `session_cancel_owner_only`); details owner-only (`session_details_owner_only`); remove: `.update({ invite_status: "removed" })` (`session_participant_removal_owner_only`); invite more: same insert as T02; reopen errors `session_locked` (`details` = ISO time the window closed). **T06** — define `is_session_editable(session)` as `status <> 'cancelled' and (status <> 'completed' or is_within_session_edit_window(completed_at))`, reuse `is_within_session_edit_window()` (don't repeat `interval '7 days'`), map `session_locked` to `LOCKED`; the reopen check in `enforce_gym_session_update()` already uses it; mock time in DB tests by backdating `completed_at` (`createGymSession({ status: "completed", completedAt })`). **E08** — logging policies: `is_session_member(session_id, (select uid()))`; repeat the buddy-removal check for `session_sets`; live updates can subscribe to `gym_sessions` / `session_participants` (already in the publication; RLS applies). Error `message`s are stable keys; `details` is English for logs.

**Depends on:** E05-T01

### E07-T02 · Create session — `M`
**Why:** Starting a workout should take seconds, whether planning ahead or starting right now with friends.

**Scope**
- "New session" from Home and Sessions page (and "Start session with…" on a buddy).
- Form: **When** (date/time, default now), **Who's coming** (buddies as toggle chips; a search field appears when there are more than ~8 buddies), and a collapsed **Add title or location** row revealing **Title** (optional; placeholder shows the generated default) and **Location** (optional, free text with last used locations as suggestions).
- Two submit buttons at the bottom: **Start now** (primary, status `active`) and **Plan for later** (text button, status `planned`; if the time is still "now" it opens the time picker first).
- Default title by locale and weekday: "Antradienio treniruotė" / "Tuesday session".
- Warn (not block) if the user already has an active session: "You have an active session. Continue it instead?"

**Out of scope:** Recurring sessions, templates.

**Acceptance criteria**
- [x] A solo session can be started with one tap after opening the form (all defaults). — `new-session-form.test.tsx`: opening the form and tapping **Start now** calls `createSession({ status: "active", inviteeIds: [], title: "", location: "" })` and opens `/sessions/{id}`; `tests/db/sessions/create-session.test.ts`: that input creates one active session (started now, title / location null) whose only participant is the owner (`owner` / `accepted`). e2e `sessions.spec.ts` (gated): Sessions → + → **Start now** lands on "{Weekday} session", "Active · …".
- [x] Invited buddies see the invitation in their Invitations tab. — At the data level (the Invitations tab is E07-T03): `create-session.test.ts`: after Alice plans a session inviting Bob and Carol, Bob reads his `invited` row joined to the session through RLS (the T03 Invitations query); e2e: B opens the planned session's page. UI half (E07-T03): `session-lists.spec.ts` — B's Home shows "1 session invitation", which opens the Invitations tab with A's invitation (**Respond** opens it); `session-lists.test.ts` (DB) lists it with the inviter's name.
- [x] Only buddies appear in the invite picker. — The picker's chips are `getBuddiesOverview().buddies` (accepted connections only, E05-T03 tests); `?buddy=` is honoured only for one of them (the page looks the id up in that list). The database refuses anyone else: `create-session.test.ts`: a pending-request user or the caller themselves → `FORBIDDEN` and nothing created (the RPC is one transaction).
- [x] **Plan for later** with a past time shows a validation error; **Start now** always works. — `new-session-form.test.tsx`: **Plan for later** first opens the picker (next full hour, focused), a time yesterday shows "Pick a time in the future." on the field (`aria-invalid`, described by the error) without calling the action, **Start now** then succeeds; the server's `VALIDATION` with `fields.scheduledAt` shows the same error. `schemas.test.ts` / `create-session.test.ts`: `createSession()` rejects a planned time more than a minute in the past (`VALIDATION`, `fields.scheduledAt`), Start now has no time at all.
- [x] After saving, the user lands on the session page. — `new-session-form.test.tsx`: success → `router.push("/sessions/{id}")`; the minimal page `/{locale}/sessions/[sessionId]` (title, status and time, location, who's coming) reads it with `getSession()` (`create-session.test.ts`: invited and accepted participants, owner first; `null` → 404 for strangers, decliners, unknown and malformed ids). e2e: both flows land there.
- [x] The default title is in the active language and matches the weekday. — `session-title.test.ts`: `getSessionTitle()` gives "Wednesday session" / "Trečiadienio treniruotė" for 00:30 Wednesday in Vilnius (still Tuesday in UTC → "Antradienio treniruotė" in UTC), seven different titles per language; `new-session-form.test.tsx`: the LT title placeholder ends in "…io treniruotė". The default isn't stored (title `null`), so every viewer sees it in their own language.

**Note from E05-T04 ("Start session with…" seam):** the buddy list's rows aren't links yet, because this form doesn't exist. Here: put the form at `/{locale}/sessions/new` and read `?buddy={userId}` (validate with zod; ignore it unless that user is one of the signed-in user's buddies) to pre-select that chip; then wrap each `BuddyList` row's avatar and text (`src/features/buddies/components/buddy-list.tsx`) in a `Link` to `/sessions/new?buddy={buddy.user.id}` with the mock-up's muted chevron, keeping the ⋯ button outside the link (no nested interactive elements). Also fill `Buddy.lastTrainedTogetherAt` (always `null` now) in `getBuddiesOverview()` (`src/features/buddies/queries.ts`) with the start of the latest completed session both users were accepted participants in (one query or RPC for all buddies, not one per row); `sortBuddies()` and the "Last trained together {relative}" line already use it. Then tick E05-T04's deferred criteria.

**Done (E07-T02):**
- **Route** `/{locale}/sessions/new` (`NewSessionPage`): `PageHeader` "New session" with the back link to Sessions; reads buddies (`getBuddiesOverview()`), recent locations and the active session in parallel; `?buddy={userId}` (zod, `newSessionSearchParamsSchema`; a repeated or malformed value is ignored) pre-selects that chip only if the id is one of the user's buddies. **Entry points:** the Sessions page header's round **+** ("New session", `NewSessionButton`; the tabs stay E07-T03's), Home's full-width primary **Start session** at the top (`NewSessionButton variant="labelled"`; E07-T07 swaps in the Continue card while a session is active), and every buddy row ("Start session with {name}", E05-T04's seam).
- **Form** (`NewSessionForm`, `src/features/sessions/components/`): **When** (`WhenField`: "Now · Tuesday 18:05", ticking each minute; tapping it or **Plan for later** while it is "now" shows a native `datetime-local` picker at the next full hour, focused and opened where `showPicker()` is allowed, with **Back to now**), **Who's coming** (`BuddyPicker`: `ToggleChip`s in the buddy list's order, a filter over 8 buddies that never hides chosen ones, a line with a Buddies link when there are none), the collapsed **Add title or location** (`SessionDetailsFields`: Title with the default title as placeholder, Location with up to 5 recent locations as one-tap buttons), then **Start now** (primary `lg`) and **Plan for later** (ghost). The active-session warning sits on top with **Continue** (its page). Saving shows the clicked button's spinner until the session page has opened.
- **Data:** migration `20261204100000_add_create_gym_session_functions.sql` (idempotent): `create_gym_session(session_status, invitee_ids, session_title, session_scheduled_at, session_location)` (`security invoker`, one transaction: the session, then the invitations, duplicates ignored; returns the id) and `list_last_trained_together()` (`security invoker`, `stable`: per co-participant, the latest `started_at` of a completed session both were accepted in). Server Action `createSession()` (`withAction`, `createSessionInputSchema`); queries `getActiveSession()`, `listRecentLocations()`, `getSession()`; `getBuddiesOverview()` fills `lastTrainedTogetherAt` with the RPC, read in parallel with the connections (one query for all buddies).
- **Shared code:** `ToggleChip` (`src/components/ui/`), the `weekdayTime` format preset ("Tuesday 07:30" / "07:30, antradienis"), `useDisplayTimeZone()` (now behind `useFormat()`), `runAction()` (`src/lib/actions/run-action.ts`, was the buddies' `runBuddyAction()`), `userIdSchema` (`features/buddies/schemas.ts`).
- **Tests:** unit `new-session-form.test.tsx` (12), `schemas.test.ts`, `session-title.test.ts`, `date-time-local.test.ts`, `toggle-chip.test.tsx`, `buddy-list.test.tsx` (+2), `create-format-presets.test.ts` (+`weekdayTime`); DB `tests/db/sessions/create-session.test.ts` (12: Start now defaults, planned + invitations + the invitee's read, non-buddy → nothing created, past time, signed out / anon RPC, active session, recent locations, session page read and its visibility, `lastTrainedTogetherAt` incl. left / invited / planned not counting); e2e `tests/e2e/sessions.spec.ts` (gated on Clerk keys + service role, desktop Chromium).
- **Decisions and deviations:**
  - **Atomic create via RPC** instead of two inserts: a refused invitation (someone stopped being a buddy) leaves no session behind; `security invoker`, so E07-T01's policies, triggers and column grants apply unchanged. On `FORBIDDEN` the action calls `refresh()` (the form then has the current buddies; chosen ids that are no longer buddies are dropped) and the toast says "Someone you chose can't be invited anymore…".
  - **Default title not stored** (`title` null, as data-model.md says): `getSessionTitle()` / `useSessionTitle()` generate it from `scheduled_at`'s weekday in the viewer's time zone and language, so a Lithuanian and an English participant each see their own. E07-T03 / T05 / T07 must use them, not show `title` directly.
  - **Start now ignores the picked time** (`scheduled_at` = now, set by the database); **Plan for later** needs a time no more than 1 minute in the past (picker minutes, clock skew; `isPlannedTimeValid()`, checked in the browser and again in the action). The picker suggests the next full hour.
  - **When** uses the browser's native `datetime-local` picker (formatted in the device's language, not the app's), not a custom one: one control that works with touch, keyboard and screen readers.
  - **Recent locations** are suggestion buttons under the field (not a `<datalist>`, whose popup ignores the theme): the user's last 5 different locations (case-insensitive), from sessions they were accepted in.
  - **Chips** are toggle buttons with a check when on (the state isn't color alone) and a `border-input` outline when off (3:1, the mock-up's `--border` is too faint for a control boundary).
  - **Header**: the shared `PageHeader` with a back chevron to Sessions (the mock-up has a × to Home); the actions sit below the fields, not pinned to the screen bottom (the shell's bottom navigation is there).
  - **Session page** `/{locale}/sessions/[sessionId]` is minimal (`SessionPage`): title, "Active · {date time}" / "Planned · …", location, who's coming ("Organizer" / "Going" / "Invited"), and a placeholder for the exercises; E07-T05 builds the real header and actions.
  - A second active session is allowed (warned, not blocked); `getActiveSession()` returns the latest started.

**Already in place (E07-T02) for later tasks:** **T03** — `NewSessionButton` is already the header's +; read lists from `session_participants` as in `getActiveSession()` / `listRecentLocations()` (`select("session:gym_sessions!inner(…)")` with `.eq("session.status", …)`), parse with zod like `activeSessionRowSchema`, title with `useSessionTitle()` / `getSessionTitle()`; the session page path is `getSessionPath(locale, id)` (`session-paths.ts`). The DB test already reads the Invitations query as the invitee. **T04** — the session page lists invited / accepted participants (`getSession()` filters `invite_status`; owners see others' statuses in T04: widen the filter for the owner). **T05** — replace the minimal `SessionPage` header (`PageHeader` + facts list) with the real one; `getSession()` returns `ownerId`, `status`, `startedAt`; invite more with the same `session_participants` insert or `create_gym_session`'s second statement. **T07** — `getActiveSession()` (latest started active session, accepted participants) for the Continue card; Home's `NewSessionButton variant="labelled"` is the "Start session" button to show when there is none. **Errors:** `createSession()` maps RLS `42501` → `FORBIDDEN`, zod / past time → `VALIDATION` (`fields.scheduledAt`), signed out → `UNAUTHORIZED`; `withAction` handles the rest. **Messages:** `sessions.*` (form, statuses `statusPlanned…`, `participant*`, `defaultTitle` select by weekday), `buddies.startSessionWith`. Next migration timestamp: after `20261204100000`.

**Depends on:** E07-T01, E02-T04

### E07-T03 · Sessions list — `S`
**Why:** Users need a quick overview of the current session, what's coming and what they've done.

**Scope**
- Sessions page with tabs:
  - **Upcoming:** active session pinned on top with **Continue**, then planned sessions ascending by time.
  - **Invitations:** pending invites with **Accept** / **Decline** (E07-T04).
  - **History:** completed sessions, newest first, paginated (20 per page); cancelled sessions shown muted with a "Cancelled" label.
- Session row (plain list, not cards): day/date, title, one muted line (time · who's coming, or exercises for history), and one trailing label when relevant (**Continue**, **Respond**, PR count, "Cancelled").
- Pending invitation count in the tab label ("Invitations · 2"); no badge on the nav item.
- **New session** is a round + button in the page header.

**Out of scope:** Calendar view (part of E09-T05).

**Acceptance criteria**
- [x] An active session always appears first in Upcoming with a working **Continue** button. — `tests/db/sessions/session-lists.test.ts`: `listUpcomingSessions()` returns active sessions first (the latest started on top, own or joined), then planned ones soonest first; `session-lists.test.tsx`: the first row is the active session with "Continue" and links to `/en/sessions/{id}` (the whole row is the link, as on the mock-up); e2e `session-lists.spec.ts` (gated): A's first Upcoming row says Continue and opens "E2E now".
- [x] Each tab has a translated empty state with a relevant action. — `session-lists.test.tsx`: Upcoming "No upcoming sessions. Start one now or plan one for later." + **Start session** (`/en/sessions/new`), Invitations "No invitations right now. Sessions your gym buddies invite you to will appear here." + **See your buddies** (`/en/buddies`), History "Sessions you complete will appear here." + **Start session**; LT texts in `messages/lt.json` (`i18n:check`), checked in the browser in both languages and themes at 360 / 390 px.
- [x] History loads more items on scroll without duplicates. — `list_session_history` orders by (start or planned time, id) and pages with a keyset cursor; `session-lists.test.ts` (DB): 45 sessions, five with the same start time across the first page break, come as 20 / 20 / 5 through `loadSessionHistoryPage()` with every session exactly once, newest first, and a session finishing between two pages doesn't repeat one; `session-history-list.test.tsx`: **Show more** coming into view (IntersectionObserver) loads the next page from the last cursor, one request at a time, overlapping pages show each session once, a refreshed first page keeps the loaded ones, a failure shows the error and keeps **Show more**; e2e: 25 history rows after scrolling, all different. Browser check: 25 rows after scrolling at 360 / 390 px.
- [x] The count in the Invitations tab label matches the list and the count on Home. — The label is the list's length ("Invitations · 2", `session-lists.test.tsx`); Home's row uses `countPendingSessionInvitations()`, which shares the list's filter (`selectPendingInvitations()`: invited, session planned or active); `session-lists.test.ts` (DB): count = list length with accepted, declined and finished-session invitations around, 0 for others and signed out; `pending-session-invitations-link.test.tsx`: "1 session invitation" / "3 kvietimai į treniruotes" → `/{locale}/sessions?tab=invitations`; e2e: B's Home "1 session invitation" → **Invitations · 1** with one row.

**Done (E07-T03):**
- **Route** `/{locale}/sessions` (`SessionsPage`): the header's + and `SessionLists` (Upcoming / Invitations · n / History, `?tab=` parsed with `sessionsSearchParamsSchema`, unknown → Upcoming, switching uses `history.replaceState`). The page reads the three lists in parallel; each list reads who else is on its sessions in one more query (never one per row).
- **Data:** migration `20261204110000_add_list_session_history_function.sql` (idempotent): `list_session_history(before_happened_at, before_session_id, page_size)` (`security invoker`, `stable`; the caller's accepted completed / cancelled sessions by `coalesce(started_at, scheduled_at)` desc, id desc, after the cursor, ≤ 100 rows). Queries (`src/features/sessions/queries.ts`): `listUpcomingSessions()`, `listSessionInvitations()`, `countPendingSessionInvitations()`, `listSessionHistory(cursor?)`; Server Action `loadSessionHistoryPage({ cursor })`. Rows parsed with zod (`upcomingSessionRowSchema`, `sessionInvitationRowSchema`, `sessionHistoryRowSchema`, `sessionCompanionRowSchema`).
- **UI:** `SessionRow`, `UpcomingSessionList`, `SessionInvitationList`, `SessionHistoryList`, `useSessionRowDetails()`, `PendingSessionInvitationsLink` on Home (above the buddy-requests row; both now `PendingCountLink` in `src/components/common/page/`), `NewSessionButton variant="compact"` (empty states). Format presets `time`, `weekdayShort`, `dayOfMonth`, `monthYear`. Design notes: [design-system.md → Sessions page](../design-system.md#sessions-page-e07-t03).
- **Tests:** unit `session-lists.test.tsx` (10), `session-history-list.test.tsx` (5), `pending-session-invitations-link.test.tsx`, `session-paths.test.ts`, `schemas.test.ts` (+3), `create-format-presets.test.ts` (+1); DB `tests/db/sessions/session-lists.test.ts` (12); e2e `tests/e2e/session-lists.spec.ts` (2, gated on Clerk keys + service role, desktop Chromium). Helper `createSessionsFor()` in `tests/e2e/helpers/sessions.ts`.
- **Decisions and deviations:**
  - **Accept / Decline stay in E07-T04.** Invitations show **Respond**, which opens the session page; the scope's buttons need the invitee's update, its errors and optimistic removal, which is T04's whole task.
  - **Invitations** list only invitations to planned or active sessions (an invitation to a session finished or cancelled before the invitee answered isn't something to respond to), newest invitation first; the count uses the same filter. Who invited: `invited_by`'s first name ("Jonas invited you"; "You're invited" if that account is gone).
  - **History** is the user's accepted sessions that are `completed` or `cancelled`, ordered by when they started, or their planned time if cancelled before starting (a cancelled future plan therefore sits at the top with its planned date); left / removed / declined sessions aren't listed (RLS hides them anyway). **No PR count and no "5 exercises"** (E08 / E09 data): the muted line is time · who came. Rows open the session page (the summary is E09-T02). Month headings added, as "Sat 14" alone is ambiguous across months.
  - **Upcoming** is the user's accepted active and planned sessions, including planned ones whose time has passed without being started (they are still to do or to cancel). No limit (a handful in practice).
  - **Who's coming** shows first names ("with Jonas and Ona", "with Jonas, Ona and 2 others", "· 2 invited", "Solo"); LT avoids the instrumental case with "Kartu: Jonas ir Ona".
  - **No live updates** on this page: it is rendered per request and the `(app)` layout's `BuddyNotifications` refreshes it when the tab comes back; E08-T07 adds Realtime. History's loaded pages survive such a refresh (merged, no duplicates).
  - **Home's invitations row** is added now (the design system's "Home pending row"; T07 finishes Home), above the buddy-requests row, linking to `?tab=invitations`.
  - Date column: the weekday and day for every row (the mock-up's "Today / 18:05" on the active row doesn't fit "ŠIANDIEN" in 48 px); LT writes the day as "04".

**Already in place (E07-T03) for later tasks:** **T04** — plug Accept / Decline into `SessionInvitationList` (`src/features/sessions/components/session-invitation-list.tsx`): today each invitation is a `SessionRow` with `label="respond"` linking to the session page; put the two buttons next to (not inside) the row's link, remove the row optimistically and call `refresh()` in the action so the tab label count, Home's `PendingSessionInvitationsLink` (`countPendingSessionInvitations()`) and Upcoming (accepted → it appears there) update together. `SessionInvitation` carries `inviterName` and `invitedAt` for the session page's banner ("Jonas invited you. Join?"). **T05** — `SessionRow` / `getSessionStart()` / `useSessionRowDetails()` for any session row; `listSessionHistory()` already includes cancelled sessions (muted, "Cancelled"). **T06** — History rows could show "Locked" later; nothing assumes editability. **T07** — Home: `countPendingSessionInvitations()` + `PendingSessionInvitationsLink` are already on Home; "Up next" = the first `planned` item of `listUpcomingSessions()` (it has `companions` for "with Rūta"; or add a `limit` variant), the Continue card = `getActiveSession()`. Messages: `sessions.tab*`, `sessions.*Empty`, `sessions.companions*`, `sessions.invitedBy*`, `sessions.respond`, `sessions.showMoreSessions`, `home.sessionInvitations`. Paths: `getSessionsPath(locale, "invitations")`. Next migration timestamp: after `20261204110000`.

**Depends on:** E07-T01

### E07-T04 · Respond to invitations — `S`
**Why:** Invited buddies decide whether to join; once they join they can log in the session.

**Scope**
- Accept / Decline on the Invitations tab and on the session page (an invited user sees a read-only preview with a banner: "Jonas invited you. Join?").
- **Leave session** for accepted participants (not the owner), with confirmation.
- The owner sees each participant's status (invited / accepted / declined / left).

**Out of scope:** Notifications outside the app.

**Acceptance criteria**
- [ ] After accepting, the session appears in the user's Upcoming tab and they can log sets in it.
- [ ] After declining, the invitation disappears for the invitee and the owner sees "Declined".
- [ ] A participant who leaves can no longer see the session; their already logged sets stay in their own history.
- [ ] The owner cannot leave their own session (can cancel it instead).

**Depends on:** E07-T01

### E07-T05 · Session detail & management — `M`
**Why:** The session page is the hub of a workout: who's there, its state, and the actions to start, finish or change it.

**Scope**
- Session page header: title, status with elapsed time ("Active · 42 min"), and a "⋯" menu with the actions (participants and location live in the menu/details view on mobile; desktop shows "with Jonas and Ona" under the title and a **Complete session** button).
- Owner actions: edit details, invite more buddies, remove a participant, cancel session.
- Any participant: **Start** (planned → active), **Complete** (active → completed, with confirmation and short summary "5 exercises · 42 sets"), **Reopen** (within edit window).
- Below the header: the exercise list / logging area (E08).
- After **Complete**, navigate to the session summary (E09-T02).
- Cancelled sessions are read-only with a banner.

**Out of scope:** Logging UI (E08).

**Acceptance criteria**
- [ ] Only the owner sees edit, invite, remove and cancel actions.
- [ ] Removing a participant revokes their access; their already logged sets are kept and still count in their own history (see [open-questions.md](../open-questions.md) Q4).
- [ ] Completing shows a confirmation and then the session summary.
- [ ] Cancelled sessions show a banner and no edit controls.
- [ ] Participants see status changes from others after a refresh (live updates come in E08-T07).

**Depends on:** E07-T01

### E07-T06 · Edit lock after completion — `S`
**Why:** Training history should be trustworthy; users can fix typos for a while, but old sessions shouldn't change (decision D7).

**Scope**
- SQL function `is_session_editable(session)`: status not `cancelled`, and if `completed`, `completed_at > now() - interval '7 days'`.
- Used in RLS write policies for `session_exercises`, `session_sets`, `session_exercise_notes` and for session reopen.
- Server Actions return `LOCKED` error code → translated "This session is locked for editing".
- UI hides edit controls and shows "Locked · completed {date}" on locked sessions.

**Out of scope:** Admin override.

**Acceptance criteria**
- [ ] Sets can be added/edited 6 days after completion and are rejected 8 days after (DB test with mocked time).
- [ ] A locked session shows no edit controls in the UI.
- [ ] Trying to write through the API returns the `LOCKED` error and the translated message.
- [ ] Reopen is not offered for locked sessions.

**Depends on:** E07-T01

### E07-T07 · Home screen — `S`
**Why:** Home should get users into their workout in one tap and show what needs attention.

**Scope**
- Home sections (only shown if relevant), kept short on purpose:
  1. **Active session** card with **Continue**; when there is none, a primary **Start session** button takes its place.
  2. **Up next**: the next planned session with time and who's coming.
  3. One row with the pending count ("2 session invitations", including buddy requests) linking to the right place.
- Recent sessions are not on mobile Home; they are in Sessions › History. Desktop Home adds month stats, the activity heatmap and the week agenda (E09-T05).
- New-user empty state: 3 steps — "Add a gym buddy", "Start your first session", "Log your first set".

**Out of scope:** Progress tiles (E09-T05).

**Acceptance criteria**
- [ ] With an active session, Continue is the most visible element and opens the session page.
- [ ] A brand-new user sees the onboarding steps, and each opens the right screen.
- [ ] Home loads in under 1 second on 4G (server-rendered, one query per section or fewer).
- [ ] All counts match the corresponding pages.

**Depends on:** E07-T03
