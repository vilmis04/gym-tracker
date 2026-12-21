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
- [x] Creating a session adds the owner as an accepted participant automatically. — `TestCreatingASessionAddsTheOwnerAsAnAcceptedParticipant` (`tests/feature/sessions_test.go`): `CreateSession` → owner row `owner` / `accepted`, `invited_by` null, `responded_at` set, `is_session_member` true; a raw `insert into gym_sessions` gets the owner row too (trigger `gym_sessions_add_owner`).
- [x] Inviting a user who is not the owner's buddy fails (RLS test). — `TestOnlyBuddiesCanBeInvited`: a non-buddy (and the owner themselves) → `ErrInviteeNotBuddy`, no row; a buddy → `invited` row with `invited_by`; inviting again changes nothing. `TestOnlyTheOwnerInvites`: a stranger → `ErrSessionNotFound`, a member → `ErrNotSessionOwner`, a completed session → `ErrSessionClosed`.
- [x] A non-member cannot see the session or its participant list. — `TestANonMemberCannotSeeASessionOrItsParticipants`: `FindSession` → `ErrSessionNotFound` for a stranger, an unknown id and after declining; an invitee sees the session and all participants but `is_session_member` is false. Also after leaving (`TestLeavingASession`) and removal (`TestOnlyTheOwnerRemovesAParticipant`).
- [x] Invalid transitions (e.g. `completed → planned`, `cancelled → active`) are rejected with a clear error. — `TestInvalidStatusTransitionsAreRejected`: `completed → planned | cancelled`, `cancelled → active | planned`, `planned → completed` → `ErrInvalidSessionTransition` ("invalid session status transition: completed → planned"), status unchanged; a raw `update` fails with SQLSTATE `GS001` and the same message. `TestASessionCanOnlyBeReopenedInsideTheEditWindow`: completed 8 days ago → `ErrSessionLocked` (`GS002`), 6 days ago → reopened. `TestStartingASessionRightAwaySetsStartedAt`: creating as `completed` → `ErrInvalidSessionTransition`.
- [x] Only the invitee can accept/decline their invitation; only the owner can remove a participant. — `TestOnlyTheInviteeAnswersTheirInvitation` (answers only ever touch the caller's own row: the owner → `ErrInvitationNotFound`, a stranger → `ErrSessionNotFound`; accept / decline; no second answer; a raw `declined → accepted` update → `GS003`; re-invite after decline), `TestOnlyTheOwnerRemovesAParticipant` (member → `ErrNotSessionOwner`, owner removing self → `ErrOwnerCannotLeave`, removed user can't see it, owner row can't be set `removed` even by raw SQL → `GS003`), `TestLeavingASession`, `TestOnlyTheOwnerCancelsASession`.
- [x] `started_at` and `completed_at` are filled in when status changes. — `TestStatusChangesSetStartedAndCompletedAt` (a participant starts and completes: `started_at`, then `completed_at`; reopening keeps `started_at` and clears `completed_at`), `TestStartingASessionRightAwaySetsStartedAt`, `TestOnlyTheOwnerCancelsASession` (cancelling an active session keeps `started_at`).

**Note from E05-T04 (buddy removal):** removing a buddy deletes their `buddy_connections` row (`removeBuddy()`, either side). Session membership must not depend on that row once someone is invited or has joined: check `are_buddies` only in the participant INSERT (invite) policy, never in the SELECT / UPDATE policies of sessions, participants or logged data, and don't reference `buddy_connections` with a foreign key or trigger. Add an RLS test: A and B share a completed session, A removes B, both still see the session and its sets unchanged (E05-T04's deferred criterion "After removal, past shared sessions and their data stay unchanged for both users").

**Depends on:** E05-T01

**Done (E07-T01):**
- **Built as** Laravel Go (the epic predates the port, PR #45): Postgres constraints and triggers keep what must hold whoever writes; who may do what is enforced in Go actions (`actions/sessions.go`) instead of Supabase RLS, and the feature tests in `tests/feature/sessions_test.go` stand in for the RLS tests. `uid()` is the signed-in user's `bigint` id.
- **Migration** `2026_12_18_000000_create_gym_sessions_tables` (tables guarded with `schema.HasTable`, index `if not exists`, functions and triggers `create or replace`; re-running it on a migrated database changes nothing): `gym_sessions` and `session_participants` as in [data-model.md](../data-model.md#gym_sessions) with `invite_status` incl. `left` / `removed` (Q4); checks that timestamps match the status, `responded_at` is null exactly while invited, the owner's row is accepted, one owner per session. Triggers: owner added as `owner` / `accepted` after insert; status transitions (`GS001`), reopen only inside the edit window (`GS002`), `started_at` / `completed_at` set by the database; invitation transitions and an immutable owner row (`GS003`). SQL helpers `is_session_member(target_session_id, target_user_id)`, `is_within_session_edit_window(completed_at)`, `utc_now()`.
- **Model** `models/gym_session.go`: `GymSession` (`IsOwnedBy`), `SessionStatus`, `ParticipantRole`, `InviteStatus`. Participant rows have a composite key, so they're read and written with SQL in the actions (no model).
- **Actions** `actions/sessions.go`: `CreateSession`, `UpdateSessionDetails`, `ChangeSessionStatus`, `FindSession` (→ `SessionDetails` with `Participants`), `InviteToSession`, `AcceptSessionInvitation`, `DeclineSessionInvitation`, `LeaveSession`, `RemoveSessionParticipant`; errors `ErrSessionNotFound`, `ErrNotSessionOwner`, `ErrNotSessionMember`, `ErrInvalidSessionTransition` (wrapped with "from → to"), `ErrSessionLocked`, `ErrSessionClosed`, `ErrInviteeNotBuddy`, `ErrInvitationNotFound`, `ErrOwnerCannotLeave`, `ErrParticipantNotFound`. Every write locks the session row first, then the participant row, so concurrent changes of one session run one after another. `canonicalDescription` became `canonicalOptionalText` (shared by the catalog and sessions).
- **Decisions / deviations.**
  - "RLS" = the actions' checks. Seeing a session (and its whole participant list) needs an `invited` or `accepted` row, else `ErrSessionNotFound` (nobody learns that the session exists); changing its status needs `accepted`; editing details, inviting and removing need the owner. "Extend `profiles` SELECT policy to co-participants" = `FindSession` returns each participant's name and photo (never the email); there is no profiles table after the port. `security definer` has no meaning without RLS, so `is_session_member` is plain `stable`.
  - **Cancel is owner-only**, although the scope says "status change by any member": E07-T05 and data-model.md give cancelling to the owner; starting, completing and reopening are for any member.
  - Asking for the status a session already has succeeds without a change (two participants pressing **Start** together). Invites only while `planned` / `active` (`ErrSessionClosed`); accepting a cancelled or completed session's invitation is refused too, declining always works. Details can't be edited once cancelled. Removing an invitee withdraws the invitation. An invite to someone who declined, left or was removed invites them again (`invited_by` updated); to someone already invited or in, it changes nothing.
  - `are_buddies` is `pairQuery(...)` with `status = accepted` in `InviteToSession` and nowhere else; nothing references `buddy_connections`.
  - The database sets `started_at` / `completed_at` with its own clock (`utc_now()`), so `client.Travel` doesn't move them; tests backdate `completed_at` with SQL. Reopening clears `completed_at` (the edit window restarts at the next completion) and keeps `started_at`; cancelling keeps `started_at`.
  - Timestamps are UTC `timestamp` like the other tables, not `timestamptz`. `title` stays `null` when not given (the UI renders the localized default, so it follows the reader's language); blank title / location are stored as `null`. `owner_id` cascades on user deletion like `buddy_connections` (E10-T05 decides account deletion). No HTTP endpoints, routes or messages: the scope has no UI, and the endpoints come with the tasks that call them (as in E06-T01).
- **E05-T04's deferred criterion:** `TestRemovingABuddyKeepsSharedSessions` — A and B share a completed session, A removes B: both still see it, completed, with the same participants, and both are still members. Logged sets don't exist yet; E08-T01 extends this test to sets.

**Already in place (E07-T01) for later tasks:**
- **Endpoints (all):** map the errors in `support/respond`: `ErrSessionNotFound`, `ErrInvitationNotFound`, `ErrParticipantNotFound` → `NOT_FOUND`; `ErrNotSessionOwner`, `ErrNotSessionMember`, `ErrInviteeNotBuddy` → `FORBIDDEN`; `ErrInvalidSessionTransition`, `ErrSessionClosed`, `ErrOwnerCannotLeave` → `CONFLICT`; `ErrSessionLocked` → `LOCKED` (T06 adds the code and its message). Ids: `uuid.Parse` the session id (a malformed one is `NOT_FOUND`), participants are `BuddyUser` ids (decimal strings).
- **T02 (create):** `actions.CreateSession(ctx, ownerID, SessionFields{Title, Location, ScheduledAt}, models.SessionActive | models.SessionPlanned)` then `InviteToSession` per chosen buddy (wrap both in one `db.Transaction` so a failed invite doesn't leave a half-made session). Validate title / location length and "Plan for later" in the future in the handler (the database only checks trimmed, non-blank text). Leave `Title` nil for the generated default, or store the localized default if T02 prefers. "Last trained together": latest `started_at` of a `completed` session where both users have `invite_status = 'accepted'` (one grouped query over `session_participants`). Active-session warning: any `gym_sessions.status = 'active'` with an accepted row for the user.
- **T03 (list):** the user's sessions are `session_participants` rows with `invite_status = 'accepted'` (Upcoming / History) or `'invited'` (Invitations, count); index `(user_id, invite_status)`. Join `gym_sessions` for status / time.
- **T04 (respond):** `AcceptSessionInvitation`, `DeclineSessionInvitation`, `LeaveSession` (owner → `ErrOwnerCannotLeave`); `FindSession` gives invitees the read-only preview (participants with `inviteStatus`, owner first).
- **T05 (detail):** `FindSession`, `UpdateSessionDetails`, `InviteToSession`, `RemoveSessionParticipant`, `ChangeSessionStatus` (start / complete / reopen by any member, cancel by the owner). Hide removed / left / declined rows from non-owners if wanted (all rows are returned).
- **T06 (edit lock):** build `is_session_editable(session uuid)` on `is_within_session_edit_window(completed_at)` (status not `cancelled`; if `completed`, inside the window); reopen already checks the same function and fails with `GS002` → `ErrSessionLocked`. Mocked time = backdating `completed_at` with SQL (see `TestASessionCanOnlyBeReopenedInsideTheEditWindow`); the database clock doesn't travel.
- **T07 (home):** same queries as T03 (active session: `status = 'active'` with an accepted row; next planned: earliest `scheduled_at` of `planned`; pending count: `invited` rows).
- **E08-T01:** member checks with `is_session_member(session_id, user_id)` in SQL or `ChangeSessionStatus`-style locking in Go; never check buddies. Extend `TestRemovingABuddyKeepsSharedSessions` with sets. `session_exercises.session_id` → `gym_sessions` `on delete cascade` (sessions aren't deleted by any action today).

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
- [x] A solo session can be started with one tap after opening the form (all defaults). — `new-session-form.test.tsx` "starts a solo session now with one tap and opens it" (only **Pradėti dabar** pressed: `{status: active, scheduledAt: null, title: null, location: null, buddyIds: []}`); `TestStartingASoloSessionNeedsNothingButTheStatus`: `{"status":"active"}` alone → an active session now, started, no title or location, the owner its only participant.
- [x] Invited buddies see the invitation in their Invitations tab. — `TestStartingASessionInvitesTheChosenBuddies`: the chosen buddies get an `invited` row (`invited_by` = owner, duplicates once) and can open the session (`FindSession`, the session page). The Invitations tab itself is E07-T03, which lists exactly these `invited` rows (see the hand-off below).
- [x] Only buddies appear in the invite picker. — `TestTheFormOffersOnlyBuddies`: the page's `buddies` prop holds accepted buddies only (no sent or received requests); `?buddy=` pre-selects only one of them (another user, the user themselves, garbage → none). The endpoint refuses anyone else all or nothing (`TestOnlyBuddiesCanBeInvitedFromTheForm`: a stranger or oneself → `FORBIDDEN`, no session left behind); `new-session-form.test.tsx` renders exactly the buddies given.
- [x] **Plan for later** with a past time shows a validation error; **Start now** always works. — `new-session-form.test.tsx`: with the time still "now" **Plan for later** opens the picker (focused) and sends nothing; a past time shows "Choose a time in the future to plan for later." on the field (`aria-invalid`) and sends nothing; a future time sends `planned` with its ISO time; **Start now** after picking a time still starts now. Server: `TestPlanningForLaterNeedsATimeInTheFuture` (planned without a time, with a past or malformed one → `VALIDATION`, nothing created; active with a past time works; a future time with milliseconds is planned at that moment).
- [x] After saving, the user lands on the session page. — `new-session-form.test.tsx`: success → `router.visit("/lt/sessions/{id}")`; `TestTheSessionPageShowsTheSessionToItsMembersAndInvitees`: the page (`Session`) for the owner and an invitee, 404 for anyone else, an unknown or malformed id. Browser check: Start now from a buddy row and Plan for later both land there.
- [x] The default title is in the active language and matches the weekday. — `new-session-form.test.tsx` (the Title placeholder "Tuesday session" / "Antradienio treniruotė", then "Thursday session" / "Ketvirtadienio treniruotė" for a picked Thursday), `session-overview.test.tsx` (the session page's heading in both languages), `session-title.test.ts` (the weekday in the display time zone), `TestTheSessionPageShowsTheSessionToItsMembersAndInvitees` (the server page title: 22:30 UTC on a Tuesday is "Trečiadienio treniruotė" / "Wednesday session" in Vilnius).

**Note from E05-T04 ("Start session with…" seam):** the buddy list's rows aren't links yet, because this form doesn't exist. Here: put the form at `/{locale}/sessions/new` and read `?buddy={userId}` (validate with zod; ignore it unless that user is one of the signed-in user's buddies) to pre-select that chip; then wrap each `BuddyList` row's avatar and text (`src/features/buddies/components/buddy-list.tsx`) in a `Link` to `/sessions/new?buddy={buddy.user.id}` with the mock-up's muted chevron, keeping the ⋯ button outside the link (no nested interactive elements). Also fill `Buddy.lastTrainedTogetherAt` (always `null` now) in `getBuddiesOverview()` (`src/features/buddies/queries.ts`) with the start of the latest completed session both users were accepted participants in (one query or RPC for all buddies, not one per row); `sortBuddies()` and the "Last trained together {relative}" line already use it. Then tick E05-T04's deferred criteria.

**Depends on:** E07-T01, E02-T04

**Done (E07-T02):**
- **Built as** Laravel Go + Inertia (the scope predates the port): the form is the Inertia page `SessionNew` at `/{locale}/sessions/new` (`handlers/sessions.New`), saving is `POST /actions/sessions` (`sessions.Store`, `support/result`), and the minimal session page is `Session` at `/{locale}/sessions/{id}` (`sessions.Show`, `FindSession`; E07-T05 builds the real one).
- **Actions** (`actions/session_form.go`): `StartSession(ctx, ownerID, SessionFields, status, inviteeIDs []int64)` = `CreateSession` + `InviteToSession` per distinct invitee in one `db.Transaction` (a non-buddy → `ErrInviteeNotBuddy`, nothing left); `FindActiveSession(ctx, userID) (*ActiveSession, error)` (latest started `active` session with an accepted row); `ListRecentLocations(ctx, userID, limit)` (distinct locations of the user's accepted, non-cancelled sessions, most recently used first; `RecentLocationsLimit` = 5); `ListBuddies(ctx, userID)` (accepted buddies as the Buddies page lists them); `lastTrainedTogether` (one grouped query: per other user, `max(started_at)` of `completed` sessions where both rows are `accepted`), used by `LoadBuddiesOverview` and `ListBuddies` to fill `Buddy.lastTrainedTogetherAt`.
- **Endpoint** `POST /actions/sessions` `{status: planned|active, scheduledAt?: RFC 3339 | null (now), title?, location?, buddyIds?: ["42", …]}` → `{id}`. Title and location at most 80 characters after trimming (blank → null); at most 100 invitees; `planned` needs `scheduledAt` after the server's now; `active` always works. Errors: `VALIDATION` (422), `FORBIDDEN` (a non-buddy, also oneself), `UNAUTHORIZED`. `support/respond` maps every session error as T01's hand-off says.
- **Form** (`resources/js/features/sessions/`): `NewSessionForm` with `WhenField`, `BuddyPicker`, `SessionDetailsFields`, `ActiveSessionWarning`; `createSession()` (zod `sessionFormSchema`), `getSessionPath()` / `getNewSessionPath(locale, buddyId?)`, `useSessionTitles()` (`getTitle(session)`, `getDefaultTitle(date)`), `getWeekday(date, timeZone)`, datetime-local helpers. New format preset `weekdayTime` and hook `useDisplayTimeZone()` (`useFormat()` uses it). Messages: `sessions.*` (titles `defaultTitleMonday…Sunday`, `status*`, `inviteStatus*`, `organizer`, `participants`, …) and the new `newSession.*` namespace (the app's message type takes flat namespaces only, so no nested keys). See [design-system.md → New session](../design-system.md#new-session-and-session-page-e07-t02).
- **Entry points:** Sessions page header's round + (`NewSessionButton`), Home's primary **Start session**, and buddy rows (E05-T04's seam: link with chevron, ⋯ outside, `?buddy=`; E05-T04's criterion ticked).
- **Decisions / deviations.**
  - The generated title isn't stored: a session without a title stays `null` and every reader sees "{weekday} session" in their own language and time zone (`sessions.defaultTitle{Weekday}`; the server's page title picks the same key with the `TIME_ZONE` cookie). So an invited buddy reading in English sees "Tuesday session" for a session the owner created in Lithuanian.
  - **Start now** ignores the picked time: it starts an active session now (`scheduledAt` = server time). The picked time is only for **Plan for later**. The endpoint itself accepts an `active` session with any time ("always works").
  - `?buddy=` is checked on the server against the user's buddies (exact id match), not with zod in the browser: the page gets `preselectedBuddyId` (or `null`) as a prop, so there is nothing untrusted left to parse client-side.
  - The active-session warning is a box at the top of the form with **Continue** (no dialog), so starting another session stays one tap.
  - Recent location suggestions are pill buttons under the field (no `<datalist>`: inconsistent on iOS and unstyled).
  - The scope's "a search field appears when there are more than ~8 buddies": more than 8.
  - A failed invite (someone stopped being a buddy meanwhile) fails the whole save (`FORBIDDEN`), the form reloads the buddies and drops the gone ones, so the user saves again knowingly.
  - The design's × close is the app's back arrow; buttons are at the end of the form rather than pinned (above the bottom navigation).
  - `LoadBuddiesOverview` now runs two queries (connections, then last trained together) one after the other; both are small indexed reads, so running them in goroutines (`db.Concurrent`) isn't worth the extra code.
- **No migration.** Indexes from T01 cover the new queries (`session_participants (user_id, invite_status)`).

**Already in place (E07-T02) for later tasks:**
- **T03 (list):** the round + is `NewSessionButton` in the Sessions page header (`pages/Sessions.tsx`); keep it. Use `useSessionTitles().getTitle(session)` for row titles, `getSessionPath(locale, id)` for links, `sessions.status*` messages for labels. Invited rows created by `StartSession` are what the Invitations tab lists.
- **T04 / T05 (session page):** `/{locale}/sessions/{id}` exists (`handlers/sessions.Show` → page `Session` with props `session` (`actions.SessionDetails`) and `isOwner`; `SessionOverview` shows status, time, location, participants with `sessions.inviteStatus*` / `organizer`). Expand it rather than adding a route; owner-only controls can use `isOwner`. The server page title is `sessionTitle()` in `handlers/sessions`.
- **T05 / T06:** session errors are mapped in `support/respond` (NOT_FOUND / FORBIDDEN / CONFLICT); add `LOCKED` for `ErrSessionLocked` there.
- **T07 (home):** Home has a primary **Start session** link to `getNewSessionPath(locale)` above the placeholder (`pages/Home.tsx`); T07 shows it only without an active session and replaces the placeholder. `actions.FindActiveSession(ctx, userID)` returns the active session (id, title, scheduledAt) for the Continue card.
- Next free migration timestamp: still `2026_12_18_000001` (T02 added none).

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
- [x] An active session always appears first in Upcoming with a working **Continue** button. — `TestUpcomingPinsTheActiveSessionThenPlannedOnesSoonestFirst` (active first, then planned soonest first incl. an overdue one; completed, cancelled, only-invited and others' sessions left out; two active sessions both pinned, latest started first); `sessions-tabs.test.tsx` "pins the active session with Continue, then planned ones" (both languages: the first row is the active session, linking to `/{locale}/sessions/{id}`, labelled **Continue** / **Tęsti**). Browser check: **Continue** opens the session page.
- [x] Each tab has a translated empty state with a relevant action. — `sessions-tabs.test.tsx` "shows the empty … tab" ×6: Upcoming → **New session** (`/sessions/new`), Invitations → **Find buddies** (`/buddies`), History → **Start session** (`/sessions/new`), in EN and LT.
- [x] History loads more items on scroll without duplicates. — `TestHistoryPagesNewestFirstWithoutDuplicates`: 46 completed / cancelled sessions (two at the same start) page by keyset cursor (`?cursor=`) 20 at a time; finishing a session between pages doesn't repeat a row; the pages together equal the database's order; the next page is a partial reload of `history` only; an edited cursor starts over. `sessions-tabs.test.tsx`: **Load more** while a next page exists. Browser check: scrolling loaded all 29 rows, 29 unique.
- [x] The count in the Invitations tab label matches the list and the count on Home. — The label counts the list it shows (`sessions-tabs.test.tsx`: "Invitations · 1" for one row, no count for none). `TestTheInvitationsTabListsPendingInvitationsAndCountsThem`: `CountPendingSessionInvitations` (what Home shows, E07-T07) equals the listed rows (planned / active invitations only, not declined, accepted, cancelled or completed ones), also after accepting one. Both read `pendingInvitationSQL`.

**Depends on:** E07-T01

**Done (E07-T03):**
- **Built as** Laravel Go + Inertia: `GET /{locale}/sessions` is now `handlers/sessions.Index` (was the `sections.Sessions` placeholder) rendering page `Sessions` with props `tab` (`upcoming` | `invitations` | `history`, from `?tab=`, anything else → `upcoming`), `upcoming`, `invitations` (lazy lists) and `history` (`inertia.Scroll`, a `CursorPaginator`).
- **Actions** (`actions/session_lists.go`): `ListUpcomingSessions(ctx, userID)`, `ListSessionInvitations(ctx, userID)`, `CountPendingSessionInvitations(ctx, userID)`, `ListSessionHistory(ctx, userID, page)` (`SessionHistoryPageSize` = 20) → `SessionListItem{id, title, status, scheduledAt, startedAt, completedAt, companionNames, invitedCount, invitedBy}`. One query per list: companions (other accepted participants, owner first) and the count of others still invited are per-row subqueries.
- **UI** (`resources/js/features/sessions/components/`): `SessionsTabs`, `SessionList` (Upcoming / Invitations), `SessionHistoryList` (`<InfiniteScroll>` as in the exercise library), `SessionRow`, `useSessionRowText()`; `getSessionsPath(locale, tab)`; format presets `time`, `shortWeekday`, `dayOfMonth`; messages `sessions.tab*`, `*Empty`, `*ListLabel`, `today`, `solo`, `withCompanions`, `moreCompanions`, `invitedCount`, `invitedYou`, `continue`, `respond`, `findBuddies`, `history*` (`sessions.emptyState` removed). Tests can spy on `router.replace` (`stubInertiaPage`). See [design-system.md → Sessions page](../design-system.md#sessions-page-e07-t03).
- **Decisions / deviations.**
  - **Accept / Decline are left to E07-T04**: an invitation row is one link (the mock-up's **Respond** label) to the session page, where T04 shows the invitee's preview with the banner. Buttons beside a row link need a different row layout (no buttons inside a link), which belongs with the answer logic, toasts and reloads of T04.
  - History lists **cancelled sessions in the same list**, muted with "Cancelled", ordered with the others by `coalesce(started_at, scheduled_at)` (a cancelled planned session sits at the time it was planned for). Only sessions the user is an accepted participant of: one they left or were removed from isn't theirs any more (as `FindSession`).
  - **Keyset pagination** instead of E06-T07's offsets: the cursor holds the last row's time and id, so a session completed while scrolling can't push a row onto the next page twice. `pagination.NewCursor` with a hand-made cursor, because the order is an expression over a join (`CursorPaginate` orders by plain columns).
  - Pending invitations = `invited` rows of `planned` / `active` sessions (the ones `AcceptSessionInvitation` still takes); the tab label counts the list it shows, so they can't disagree.
  - All three lists come with the page (History's first page only), so switching tabs needs no request: `router.replace` rewrites `?tab=` and the `tab` prop in place (no history entry per tab). Back from a session reopens the tab.
  - Rows: History's muted line is "time · who trained" until E08 / E09 add exercises and the PR label; "solo" when nobody else joined. The day column is 56 px (the mock-up's 48 px doesn't fit "ŠIANDIEN") and shows no month, as on the mock-up (the long date is the row's accessible name and tooltip). Lithuanian has no case-free "with {names}", so it reads "kartu: Jonas ir Ona".
  - Upcoming and Invitations aren't paginated (a user's planned sessions and open invitations are few); add a limit if that changes.
- **No migration.**

**Already in place (E07-T03) for later tasks:**
- **T04 (respond, done):** add Accept / Decline to the Invitations tab in `SessionList` (`tab === "invitations"`; `SessionRow` is one link, so put the buttons beside it as the buddy list puts ⋯ beside its link) and reload `only: ["upcoming", "invitations"]` after answering (the tab label's count follows the list). `SessionListItem.invitedBy` is the owner (`BuddyUser`) for the banner text. Accepted sessions move to Upcoming by themselves (`TestTheInvitationsTabListsPendingInvitationsAndCountsThem`).
- **T05 (detail):** rows link to `getSessionPath(locale, id)`; after completing or cancelling, the session moves to History on the next visit.
- **T07 (home):** `actions.CountPendingSessionInvitations(ctx, userID)` is the count for Home's row (the same SQL as the tab), `ListUpcomingSessions` gives the active session(s) first and the next planned one (or use `FindActiveSession`); link the row to `getSessionsPath(locale, "invitations")`.
- **E08 / E09:** `SessionListItem` / `useSessionRowText()` get exercise counts (History's line) and the PR count (History's trailing label).
- Next free migration timestamp: still `2026_12_18_000001`.

### E07-T04 · Respond to invitations — `S`
**Why:** Invited buddies decide whether to join; once they join they can log in the session.

**Scope**
- Accept / Decline on the Invitations tab and on the session page (an invited user sees a read-only preview with a banner: "Jonas invited you. Join?").
- **Leave session** for accepted participants (not the owner), with confirmation.
- The owner sees each participant's status (invited / accepted / declined / left).

**Out of scope:** Notifications outside the app.

**Acceptance criteria**
- [x] After accepting, the session appears in the user's Upcoming tab and they can log sets in it. — `TestAcceptingAnInvitationAddsTheSessionToUpcoming` (`tests/feature/session_invitations_test.go`): `POST /actions/sessions/{id}/accept` → the session is in `upcoming`, gone from `invitations`, `is_session_member` true (what E08's set logging checks), the page's `inviteStatus` is `accepted` and the owner sees "accepted"; answering again, the owner, a stranger or an unknown session → `NOT_FOUND`, signed out → 401. `TestAnInvitationToAClosedSessionCanOnlyBeDeclined`: a cancelled session → `CONFLICT`, not a member. UI: `sessions-tabs.test.tsx` (Accept / Decline beside each invitation link in EN / LT; the row and its count leave at once, focus on the tab panel, toast, reload of `upcoming` + `invitations`; rollback with a toast on `CONFLICT` / `NOT_FOUND` / `UNKNOWN`), `session-page.test.tsx` (the invitee's banner "Jonas invited you. Join?" in EN / LT, Accept → toast + reload). Logging itself is E08 (see the hand-off). Browser check: accepting "Monday session" on the tab put it in Upcoming.
- [x] After declining, the invitation disappears for the invitee and the owner sees "Declined". — `TestDecliningAnInvitationHidesItAndTellsTheOwner`: after `…/decline` the invitee has no invitation and the session page is 404 (`FindSession`: only `invited` / `accepted` rows see a session); the owner's page lists the row as `declined`, while another participant sees only the owner and herself. `session-page.test.tsx`: Decline → toast + the Invitations tab (`replace`); the owner's participant list shows "Declined" / "Left" / "Joined". Browser check: declining on the session page landed on `?tab=invitations`, the session page then answered 404.
- [x] A participant who leaves can no longer see the session; their already logged sets stay in their own history. — `TestLeavingASessionTakesItAwayFromTheParticipant`: `…/leave` → the page is 404, not in Upcoming, `is_session_member` false, the owner sees `left`; an invitee leaving → `FORBIDDEN` (they decline), leaving twice → `NOT_FOUND`. `session-page.test.tsx`: ⋯ → **Leave session** → `alertdialog` → **Leave** → toast and the Sessions page (`replace`); Cancel returns focus to ⋯; a failure says why and stays. Sets don't exist yet: leaving only changes the participant row (no delete), so E08's sets stay; E08-T01 extends the test (hand-off below).
- [x] The owner cannot leave their own session (can cancel it instead). — `TestTheOwnerCannotLeaveTheirSession`: the owner's `…/leave` → `CONFLICT`, still a member, then cancelling works; `session-page.test.tsx`: the owner gets no ⋯ / Leave (E07-T05 puts **Cancel session** in that menu).

**Depends on:** E07-T01

**Done (E07-T04):**
- **Endpoints** (`handlers/sessions/participation.go`, `support/result`): `POST /actions/sessions/{session}/accept`, `/decline`, `/leave` (`{session}` a UUID) → `{ok: true}`. Errors: `NOT_FOUND` (no open invitation / not in the session / can't see it), `CONFLICT` (accepting a cancelled or completed session; the owner leaving), `FORBIDDEN` (an invitee leaving), `UNAUTHORIZED`. They call T01's `AcceptSessionInvitation`, `DeclineSessionInvitation`, `LeaveSession`.
- **Session page** (`handlers/sessions.Show`): new prop `inviteStatus` (the reader's own, `invited` | `accepted`; `SessionDetails.InviteStatusOf(userID)`), and `session` is `SessionDetails.VisibleTo(userID)`: the owner gets every row, everyone else only `invited` / `accepted` rows.
- **UI** (`resources/js/features/sessions/`): `answerSessionInvitation({sessionId, answer})`, `leaveSession({sessionId})` (`session-actions.ts`, `sessionIdSchema`); components `InvitationAnswerButtons`, `InvitationBanner`, `SessionActionsMenu` (the header ⋯), `LeaveSessionDialog`, hook `useSessionParticipation`, helpers `runInvitationAnswer` / `getInvitationFailureMessageKey` (`session-action-results.ts`). `SessionRow` takes `children` (buttons below its link), `SessionList` an `onAnswer`, `SessionsTabs` answers optimistically. Messages `sessions.accept`, `decline`, `acceptInvitationTo`, `declineInvitationTo`, `invitationBanner`, `invitationAccepted`, `invitationDeclined`, `invitationOutdated`, `invitationClosed`, `sessionActions`, `leaveSession`, `leaveSessionTitle`, `leaveSessionDescription`, `cancel`, `leave`, `leftSession`; `sessions.respond` removed. See [design-system.md → Invitations and leaving a session](../design-system.md#invitations-and-leaving-a-session-e07-t04).
- **Decisions / deviations.**
  - **Respond label → buttons:** invitation rows lose the mock-up's **Respond** label; **Decline** / **Accept** sit below the row link, aligned with the title (two buttons beside the link don't fit 360 px next to the day column and title). The link still opens the preview.
  - **Optimistic on the tab, not on the page:** the tab hides the row and lowers the count at once (E05-T03's pattern; the accepted session isn't inserted into Upcoming optimistically, the reload of `upcoming` + `invitations` brings it). On the session page the pressed button shows a spinner: Accept reloads the page as the member's view, Decline navigates to the Invitations tab (the page is gone for the user), both with a toast.
  - **Leave lives in the header ⋯** ("Session actions", as on the Session artboard): `SessionActionsMenu` renders no button without actions (today only Leave, for accepted non-owners). E07-T05 adds its items there.
  - **Who sees which participants:** only the owner sees declined / left / removed rows (the scope's "the owner sees each participant's status"); others see who is in or invited, so a decline stays between the invitee and the owner. Done on the server (`VisibleTo`), not by hiding in the browser.
  - **Closed sessions:** an invitee of a cancelled or completed session sees the preview without the banner (accepting would fail; such invitations aren't in the Invitations tab either, `pendingInvitationSQL`).
  - **Inviter = owner:** the banner names the session's owner (only the owner invites, T01), not `invited_by`.
  - A leave that answers `NOT_FOUND` (already out, e.g. removed meanwhile) is treated like a successful leave: the user goes to the Sessions page.
  - `LeaveSessionDialog` copies `RemoveBuddyDialog`'s close-then-act pattern; a shared confirmation dialog in `components/ui` would remove the duplication (also with `DeleteExerciseDialog`, `RegenerateInviteDialog`) — debt, not done here.
- **No migration.**

**Already in place (E07-T04) for later tasks:**
- **T05 (detail):** put the owner's and everyone's actions in `SessionActionsMenu` (header ⋯, `pages/Session.tsx`): extend its props beyond `canLeave` and render the button when any item exists. Gate member controls on `inviteStatus === "accepted"` (an invitee's page is a read-only preview under `InvitationBanner`). `session.participants` is already filtered for non-owners; a removed participant gets 404 like one who left. **Cancel session** for the owner belongs in the same menu (the owner has no Leave).
- **T06 (lock):** the endpoints here don't touch sets; `ErrSessionLocked` is still unmapped.
- **T07 (home):** answering on the tab keeps `CountPendingSessionInvitations` in step (same SQL); Home can link to `getSessionsPath(locale, "invitations")`.
- **E08:** check membership with `is_session_member(session_id, user_id)` for every set write: after accepting it is true, after leaving or removal false (`TestAcceptingAnInvitationAddsTheSessionToUpcoming`, `TestLeavingASessionTakesItAwayFromTheParticipant`). Sets a user logged must stay theirs after leaving (no delete on leave; history queries for a user's own sets must not require an `accepted` row) — extend `TestLeavingASessionTakesItAwayFromTheParticipant` with sets, as `TestRemovingABuddyKeepsSharedSessions`.
- Next free migration timestamp: still `2026_12_18_000001`.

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
- [x] Only the owner sees edit, invite, remove and cancel actions. — `session-page.test.tsx`: the owner's ⋯ lists Start / Participants and details / Edit details / Invite buddies / Cancel session (EN and LT), no Leave; a participant's only Start / Participants and details / Leave session; only the owner's details sheet has remove buttons (and only for people in or invited). The server refuses them anyway: `TestOnlyTheOwnerEditsInvitesRemovesAndCancels` (`tests/feature/session_management_test.go`): a participant's `PATCH /actions/sessions/{id}`, `POST …/participants`, `DELETE …/participants/{user}`, `POST …/status {cancelled}` → `FORBIDDEN`, and the page gives them no `buddies` / `recentLocations` props.
- [x] Removing a participant revokes their access; their already logged sets are kept and still count in their own history (see [open-questions.md](../open-questions.md) Q4). — `TestRemovingAParticipantRevokesTheirAccess`: after `DELETE …/participants/{user}` the page is 404 for her, the session is gone from her Upcoming, `is_session_member` is false (E08 refuses her sets), a status change → `NOT_FOUND`; the owner sees `removed`; removing an invitee withdraws the invitation; the owner can invite her back. Removal only changes her participant row (`setInviteStatus`, nothing deleted), so sets she logged stay hers: sets don't exist yet, E08-T01 extends the test (hand-off below). UI: `session-page.test.tsx` "removes a participant after confirming" (alertdialog "Remove participant?" with "Sets they’ve already logged stay in their history.", toast, reload). Browser check: removing Ona from the active session showed her as Removed.
- [x] Completing shows a confirmation and then the session summary. — `session-page.test.tsx`: ⋯ → **Complete session** (and the desktop header button) → `alertdialog` "Complete this session?" / "Baigti šią treniruotę?" with the summary "42 min · with Jonas" / "42 min. · kartu: Jonas"; nothing is sent until **Complete**; then `status: completed`, toast "Session completed.", the page reloads as completed; **Keep training** returns focus to the button. The session summary (E09-T02) doesn't exist yet: the completed session page stands in (hand-off). Server: `TestAnyParticipantStartsCompletesAndReopens`. Browser check: completing from the desktop button showed "Completed · 43 min".
- [x] Cancelled sessions show a banner and no edit controls. — `session-page.test.tsx` "keeps a cancelled session read-only under a banner" (EN and LT): the banner, no Start, the owner's ⋯ only has **Participants and details**, whose sheet has no remove or invite buttons; an invitee of a cancelled session sees the banner without Accept / Decline. Server: `TestACancelledSessionTakesNoMoreChanges` (edit, invite, start → `CONFLICT`). Browser check: cancelling "Leg day" showed the banner.
- [x] Participants see status changes from others after a refresh (live updates come in E08-T07). — `TestAnyParticipantStartsCompletesAndReopens`: Rūta (a participant) starts and completes, the owner's next page load shows `active` then `completed` (and `canReopen`); the owner reopens, Rūta's page shows `active`. The page's state is the server's on every visit; every change reloads it, and a change that finds the session changed meanwhile says "This session changed meanwhile. The page is up to date now." and reloads (`session-page.test.tsx`).

**Depends on:** E07-T01

**Done (E07-T05):**
- **Endpoints** (`handlers/sessions/management.go`, `support/result`), `{session}` a UUID: `PATCH /actions/sessions/{session}` `{title, location, scheduledAt?}` (owner; blank → none; `scheduledAt` only for a planned session and in the future, else left out) → `UpdateSessionDetails`; `POST …/status` `{status: active|completed|cancelled}` → `ChangeSessionStatus` (any member starts / completes / reopens, the owner cancels; the same status succeeds); `POST …/participants` `{buddyIds: ["42", …]}` (1–100) → new `actions.InviteBuddiesToSession` (all or nothing); `DELETE …/participants/{user}` → `RemoveSessionParticipant`. All answer `{ok: true, data: null}`; errors `VALIDATION`, `FORBIDDEN` (not the owner / only invited / not a buddy), `NOT_FOUND` (not in the session, unknown user), `CONFLICT` (lifecycle, cancelled, a new time for a started session, removing the owner, reopening after the window), `UNAUTHORIZED`.
- **Actions:** `InviteBuddiesToSession(ctx, ownerID, sessionID, inviteeIDs)` and `IsSessionReopenable(ctx, session)` (`actions/session_management.go`; the latter asks the database's `is_within_session_edit_window`, the reopen trigger's own rule and clock); `UpdateSessionDetails` keeps the time when `SessionFields.ScheduledAt` is zero and refuses a new time unless planned (`ErrSessionClosed`); `StartSession` and the invite share `inviteEach` (distinct ids, sorted, so concurrent invites lock in one order).
- **Session page** (`handlers/sessions.Show`): new prop `canReopen` (completed and inside the 7-day window); for the owner the optional props (`inertia.Optional`, only on a partial reload) `buddies` (`ListBuddies`) and `recentLocations`, which **Invite buddies** / **Edit details** ask for when they open.
- **UI** (`resources/js/features/sessions/`): `changeSessionStatus`, `updateSessionDetails`, `inviteBuddiesToSession`, `removeSessionParticipant` (`session-actions.ts`; zod `sessionDetailsSchema`, `sessionStatusChangeSchema`, `sessionInviteSchema`); components `SessionControls` (desktop **Complete session** + ⋯ + the sheets and confirmations), `SessionActionsMenu` (now data-driven: `items`, `triggerRef`), `SessionDetailsSheet`, `EditSessionSheet`, `InviteBuddiesSheet`, `SessionOverview` (details + participants, `onRemove`); hooks `useSessionTime` (status line, companions, summary; ticks every 30 s), `useSessionManagement` (status changes and removal with toasts and reloads), `useCompanionsText` (shared with `useSessionRowText`); `session-messages.ts` (status message keys). `PageHeader` takes a `subtitle`; `WhenField` a `canUseNow`. Shared `ConfirmDialog` in `components/ui` (title, description, optional content, `ui.cancel` or a `cancelLabel`, destructive or primary confirm, acts after closing, focus back to `returnFocusRef` or the opener): `RemoveBuddyDialog`, `DeleteExerciseDialog` and the session confirmations use it; `LeaveSessionDialog` is gone (E07-T04's debt). Messages: `ui.cancel`, `sessions.*` (`completeSession`, `reopenSession`, `sessionDetails`, `editDetails`, `inviteBuddies`, `cancelSession`, the dialogs' titles / descriptions / buttons, toasts, `sessionChanged`, `cancelledBanner`, `startHint`, `when`, `location`, …); `sessions.cancel` removed. See [design-system.md → Session page](../design-system.md#session-page-e07-t05).
- **Decisions / deviations.**
  - **Where things live:** the scope puts participants and location in "the menu/details view on mobile"; here **Participants and details** is a sheet from ⋯ on every width (the desktop header adds "with Jonas and Ona" under the title, as the mock-up, and the outlined **Complete session**). On phones **Complete** is in ⋯ (as on the mock-up); a planned session's **Start session** is the body's primary button (and in ⋯). Remove is in the details sheet, Invite there and in ⋯.
  - **Complete summary:** "42 min · with Jonas and Ona" (or "· solo") instead of "5 exercises · 42 sets" (no exercises before E08). **After Complete** the page reloads as the completed session (status "Completed · 43 min") with a toast; E09-T02 replaces that with its summary.
  - **Reopen** is offered only when `canReopen` (server-side, the database's window rule); Start and Reopen need no confirmation, Complete and Cancel do. **`ErrSessionLocked` → `CONFLICT`** for now (a reopen racing the 7-day boundary would otherwise be a 500); E07-T06 gives it `LOCKED`. The UI says "This session changed meanwhile…" and reloads.
  - **Cancelled = read-only:** no Start / Edit / Invite / Remove / Leave, only the details; the server already refuses edits, invites and status changes (`CONFLICT`). Completed sessions keep **Edit details** and removal (until T06 locks them).
  - **Edit details** moves only a planned session (the server refuses a new time otherwise) and sends the time only when changed, so a planned time that has passed doesn't block a title change; no **Use now** (that's **Start session**).
  - **Invite buddies** lists only the owner's buddies not already in or invited; people who declined, left or were removed can be invited again (T01's rule). The buddies and recent locations load on demand (optional props) so the page doesn't query them on every visit.
  - **Failures:** `CONFLICT` / `NOT_FOUND` / `FORBIDDEN` on a status change or removal mean the page is out of date: toast "This session changed meanwhile. The page is up to date now." and reload (a removed reader then gets the 404 page).
  - The ticking time needs no hydration care: pages render only in the browser (no SSR); `useNow({updateInterval: 30 s})` starts from the browser's clock.
- **No migration.**

**Already in place (E07-T05) for later tasks:**
- **T06 (lock):** add `result.Locked` / `LOCKED` and map `ErrSessionLocked` to it in `support/respond` (today `CONFLICT`, see the comment there; `TestReopeningIsOfferedOnlyInsideTheEditWindow` asserts 409 and needs updating). `IsSessionReopenable` and `canReopen` already hide Reopen after 7 days; for "Locked · completed {date}" extend `useSessionTime` (status line) and hide **Edit details** / remove buttons in `SessionControls` / `SessionDetailsSheet` when locked (a prop like `isLocked` from `is_session_editable`); `UpdateSessionDetails` and `RemoveSessionParticipant` don't check the lock yet. `useSessionManagement` treats `CONFLICT` as "changed meanwhile"; add `LOCKED` with its own message.
- **T07 (home):** an active session's page is `getSessionPath(locale, id)`; `useSessionTime(session)` gives "Active · 42 min" if Home's card wants it (it takes `SessionDetails`; Home's `ActiveSession` lacks `startedAt`).
- **E08 (logging):** replace the placeholder `EmptyState`s in `pages/Session.tsx` (`sessions.comingSoon`, `startHint`) with the logging area; gate writes on `inviteStatus === "accepted"` and status `active` (and T06's lock). Extend `TestRemovingAParticipantRevokesTheirAccess` with sets (Q4: they stay in the removed user's own history and are hidden from the session's views for the others). E08-T07 (live updates) can reload the `session` prop (`router.reload({only: ["session", "canReopen"]})`) on a status broadcast.
- **E09-T02 (summary):** after **Complete**, `useSessionManagement.runStatusAction("complete")` reloads the page; change it to visit the summary. The confirmation's summary (`useSessionTime().summary`) should become "5 exercises · 42 sets".
- Next free migration timestamp: still `2026_12_18_000001`.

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
