# Security review

The review before the public launch (E10-T04, December 2026): what protects people's data, the test that proves it, what was fixed, and what is left. It is an internal review, not a penetration test.

- [Who may do what](#who-may-do-what)
- [Sign-in and sessions](#sign-in-and-sessions)
- [Rate limits](#rate-limits)
- [Security headers](#security-headers)
- [Private data in logs and error tracking](#private-data-in-logs-and-error-tracking)
- [Vulnerability scans](#vulnerability-scans)
- [Server hardening checklist](#server-hardening-checklist)
- [Fixed in this review](#fixed-in-this-review)
- [Open and accepted](#open-and-accepted)

To report a problem, use GitHub's private vulnerability reporting (repository → *Security → Report a vulnerability*, once turned on: last item of the [checklist](#server-hardening-checklist)), not a public issue.

## Who may do what

There is no row-level security: browsers never reach the database. Every request goes through an action (`actions/`) that is given the signed-in user, and the triggers of the session tables check the same rules again for any writer, with the acting user (`app.acting_user_id`). Two tests go through the route list, so a new endpoint can't be forgotten (`tests/feature/access_control_test.go`):

- `TestEveryEndpointThatIsNotPublicNeedsASignedInUser`: a guest gets 401 from every route that isn't on the short public list.
- `TestNobodyReachesOtherPeoplesRecordsByTheirIDs`: an outsider, someone who left the session and an invitee try every endpoint that takes an id with other people's real ids. Each answers 403 or 404 and no row of any table changes. An endpoint with an id that isn't tried there fails the test.

Both are called **the two route tests** below. "—" means that no endpoint or action does it.

| Table | Operation | Who | Enforced in | Tests, besides the two route tests |
|---|---|---|---|---|
| `users` | read | oneself; name and photo of others in search, invite links, requests, buddies and shared sessions; never an email | `SearchUsers`, `FindInvite`, `ListBuddies…`, `FindSession` | `TestSearchFindsPeopleByNameOrExactEmailWithTheirRelation`, `TestAnInviteLinkShowsTheInviter`, `TestTheSessionPageShowsTheSessionToItsMembersAndInvitees` |
| | insert | a verified Google account | `handlers/sociallogin` | `TestANewUserSignsUpInTheLanguageTheyChose`, `TestAnUnverifiedEmailCannotSignIn` |
| | update | oneself: language, theme, invite code, that the install hint was shown; name, email and photo from Google at sign-in | `handlers/preferences`, `RegenerateInviteCode`, `ClaimInstallHint`, `handlers/sociallogin` | `TestUsersSaveTheirPreferences`, `TestARegeneratedInviteCodeRetiresTheOldLink`, `TestAnEmailNeverOpensAnotherGoogleAccountsUser` |
| | delete | oneself, after typing a word | `DeleteAccount` | `TestDeletingAnAccountNeedsTheTypedWord`, `TestNoRowMentionsADeletedUser` |
| `buddy_connections` | read | its two users | `ListBuddies…`, `routes/channels.go` | `TestTheBuddiesPageListsRequestsAndBuddies`, `TestUsersHearOnlyTheirOwnChannel` |
| | insert | anyone, to anyone else, as the requester | `SendBuddyRequest` | `TestSendingABuddyRequest`, `TestNobodyCanRequestThemselves` |
| | update | the addressee answers; the requester asks again after the cooldown | `AnswerBuddyRequest`, `SendBuddyRequest` | `TestOnlyTheAddresseeAnswersARequest`, `TestADeclinedRequesterWaitsBeforeAskingAgain` |
| | delete | the requester cancels; either buddy removes | `CancelBuddyRequest`, `RemoveBuddy` | `TestCancellingARequest`, `TestRemovingABuddy` |
| `exercises`, `exercise_tags` | read | anyone signed in | `SearchExercises`, `ViewExercise` | `TestEveryoneReadsTheWholeCatalog`, `TestEveryoneReadsAnExerciseButOnlyTheCreatorOwnsIt` |
| | insert | anyone signed in, as the creator | `CreateExercise` | `TestCreatingAnExerciseFromTheFormAnswersItAsThePickerShowsIt` |
| | update, delete | the creator; seeded ones nobody | `UpdateExercise`, `DeleteExercise` | `TestOnlyTheCreatorEditsAnExercise`, `TestOnlyTheCreatorDeletesAnUnusedExercise`, `TestNobodyChangesSeededEntries` |
| `machines` | read | anyone signed in | `SearchMachines` | `TestEveryoneReadsTheWholeCatalog` |
| | insert | anyone signed in, as the creator | `CreateMachine` | `TestCreatingAMachineStoresItTrimmed` |
| | update, delete | the creator; seeded ones nobody (no delete endpoint) | `RenameMachine`, `DeleteMachine` | `TestOnlyTheCreatorRenamesAMachine`, `TestOnlyTheCreatorChangesAMachine`, `TestNobodyChangesSeededEntries` |
| `tags`, `exercise_translations`, `machine_translations` | read | anyone signed in | the searches | `TestTheFormListsEveryTagInTheReadersLanguage` |
| | insert, update, delete | — (the `catalog` seed only) | | the first route test's list has no such endpoint |
| `gym_sessions` | read | accepted participants and invitees | `FindSession`, the lists | `TestANonMemberCannotSeeASessionOrItsParticipants`, `TestOnlyParticipantsReadASessionSummary` |
| | insert | anyone signed in, as the owner | `CreateSession`; trigger `check_new_gym_session` | `TestCreatingASessionAddsTheOwnerAsAnAcceptedParticipant` |
| | update | the owner: details, cancelling; any member: start, complete, reopen | `UpdateSessionDetails`, `ChangeSessionStatus`; trigger `check_gym_session_change` | `TestOnlyTheOwnerEditsInvitesRemovesAndCancels`, `TestAnyParticipantStartsCompletesAndReopens` |
| | delete, change of owner | — (cancelling keeps the row), but when the owner deletes their account | `DeleteAccount`; trigger `check_gym_session_change` | `TestACancelledSessionTakesNoMoreChanges`, `TestTheOwnerOnlyChangesWhenTheirAccountIsDeleted`, `TestASessionNobodyElseJoinedIsDeleted` |
| `session_participants` | read | accepted participants and invitees; only the owner sees who declined, left or was removed | `FindSession` | `TestTheSessionPageShowsTheSessionToItsMembersAndInvitees` |
| | insert | the owner, buddies only | `InviteToSession`; trigger `check_new_session_participant` | `TestOnlyBuddiesCanBeInvited`, `TestOnlyTheOwnerInvites` |
| | update | the invitee answers; a participant leaves; the owner removes | trigger `check_session_participant_change` and the actions | `TestOnlyTheInviteeAnswersTheirInvitation`, `TestLeavingASession`, `TestRemovingAParticipantRevokesTheirAccess` |
| | delete | — (a status, so what they logged stays), but with the account | `DeleteAccount` | `TestLeavingASession`, `TestOthersKeepTheirHistoryAndSeeADeletedUser` |
| `session_exercises`, `session_sets`, `session_exercise_notes` | read | accepted participants; a last attempt, a previous best and progress in other sessions follow D6 and D8 | `ListSessionLog`, `ViewSessionLastAttempts`, `ViewExerciseProgress` | `TestOnlyMembersReadAndWriteLoggedData`, `TestLastAttemptsAreOnlyOfTheSessionsParticipants`, `TestAFormerParticipantsPreviousBestIsNotShown`, `TestSomeoneElsesProgressIsOnlyOfSharedSessions` |
| | insert, update, delete | accepted participants, for any of them (D2), while the session is open | the logging actions; triggers `check_session_exercise_write`, `check_session_set_write`, `check_session_exercise_note_write` | `TestSetsAndNotesAreLoggedOnlyForAcceptedParticipants`, `TestWhoRecordedADataRowIsAlwaysTheActingUser`, `TestOnlyMembersLogSetsAndOnlyForMembers`, `TestNotesAreSavedOnlyByMembersForMembers`, `TestWritesToACancelledOrLockedSessionFail` |
| `sessions`, `cache`, `jobs` and the framework's others | all | — (the server itself) | | |

**Live updates.** A user hears only `users.{id}` of their own and `sessions.{id}` they are an accepted participant of (`TestUsersHearOnlyTheirOwnChannel`, `TestOnlyAcceptedMembersSubscribeToASessionsChanges`). A session's events carry ids only. Browsers can't publish, and in production only pages of `APP_URL`'s host may connect (`TestReverbServesOnlyTheAppsOwnPagesInProduction`).

**No service-role key and no webhooks.** The task was written for Clerk and Supabase. This app has neither: there is no key that skips the rules (the app has one database user), and nothing outside calls in, so there are no signatures or replays to check. The only privileged credential is `DATABASE_URL`, known to the containers alone.

## Sign-in and sessions

- Google only: OAuth with `state` and PKCE, verified emails only. An email links a user who has no Google account yet and never moves a user from one Google account to another, because an address can pass to another person.
- The session cookie is `HttpOnly`, `SameSite=Lax`, `Secure` over HTTPS and encrypted; signing in starts a new session, signing out ends it and rotates the remember token. Inertia's page history is encrypted and cleared.
- Requests that change something need the CSRF token or a same-origin `Sec-Fetch-Site`.
- `/dev/sign-in` exists only with `APP_ENV=local`; the image sets `production`. The other developer pages are off unless turned on (`TestDeveloperPagesAreHiddenInProduction`).

## Rate limits

Defined in [`routes/throttles.go`](../routes/throttles.go), counted in the database's cache table, so all app processes share them. Over a limit an endpoint answers 429 with `TOO_MANY_REQUESTS` and `Retry-After`, and the UI says "Too many requests. Wait a moment and try again." / „Per daug užklausų. Šiek tiek palaukite ir bandykite dar kartą.“ (`tests/feature/rate_limits_test.go`).

| What | Limit | Counted per |
|---|---|---|
| Searching people | 60 a minute, 1000 a day | user |
| Sending buddy requests | 10 a minute, 50 a day | user |
| Adding and editing exercises and machines, together | 20 a minute, 200 a day | user |
| Creating sessions and inviting, together | 30 a minute, 200 a day | user |
| Exporting the data | 5 a minute, 20 a day | user |
| Deleting the account (a wrong word counts too) | 5 a minute, 20 a day | user |
| Google sign-in (redirect and callback, together) | 60 a minute | address |

The address is the one Coolify's proxy saw, which a client can't choose: earlier `X-Forwarded-For` entries are ignored. This holds while the app's port isn't published and nothing sits in front of the proxy. **With a CDN in front**, everyone would share the CDN's addresses: configure Traefik to trust the CDN's forwarded addresses first.

## Security headers

Set by [`support/security`](../support/security/security.go) on every response, files and error pages included, and checked in `tests/feature/security_headers_test.go`.

| Header | Value |
|---|---|
| `Content-Security-Policy` | `default-src 'self'`; scripts: own files and those with the response's nonce; styles: own and inline; images: own, `data:` and Google's profile photos; connections: own, Reverb and Sentry from the configuration; no plugins, no `<base>`, forms only to the app, `frame-ancestors 'none'` |
| `Strict-Transport-Security` | `max-age=31536000`, over HTTPS only |
| `X-Frame-Options` | `DENY` |
| `X-Content-Type-Options` | `nosniff` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `Permissions-Policy` | camera, microphone, location, payment, USB and others off |
| `Cross-Origin-Opener-Policy` | `same-origin` |

securityheaders.com can't reach a server that isn't public yet. The feature test is the equivalent check: the site grades the first six headers of the table, and all six are present. It caps the grade at A for a policy with `'unsafe-inline'`, which ours has for styles. Run the site against production once (checklist below).

When adding something to a page:

- An inline script needs `nonce="{{cspNonce}}"`.
- A new outside host goes into `contentSecurityPolicy()`, from the configuration where it can change.
- The end-to-end tests fail on console errors, and a blocked resource is one.
- `npm run dev` works: while Vite's server runs, its address is allowed too.

## Private data in logs and error tracking

- **Server logs** hold the method, path and status of failed requests, never the query, body or form values. Database errors are logged with placeholders, not values. Requests that succeed are logged at debug level, which production doesn't write.
- **Sentry** (browser only) is set to collect no cookies, bodies, query strings, IP addresses or user details, and `lib/sentry/scrub.ts` removes what could still slip in: emails, tokens, every query value, invite codes, notes, names, photos and the labels of clicked elements (`scrub.test.ts`).
- **The database** holds more: the sign-in sessions (address, browser) and failed queue jobs, which can contain names. An hourly task deletes them after 2 hours without use and after 7 days ([privacy.md](privacy.md#what-is-kept-and-for-how-long)).

## Vulnerability scans

| What | Tool | Result on 22 December 2026 |
|---|---|---|
| npm packages | `npm audit` | 0 vulnerabilities |
| npm and Go modules | Trivy 0.77.0 | 1 high and 1 medium in `golang.org/x/net` 0.62.0; none after the update to 0.64.0 |
| Go code and standard library | `govulncheck` | no vulnerabilities, in the [Security audit](ci.md#security-audit) workflow |
| Docker image | Trivy 0.77.0 | `alpine:3.24` has 13 high findings in BusyBox and OpenSSL, all with fixed packages; the `Dockerfile` now installs them (`apk upgrade`). The workflow scanned the image built so: 0 high or critical |
| `postgres:16-alpine` | Trivy 0.77.0 | see [Open and accepted](#open-and-accepted) |

The workflow repeats these every Monday, and Dependabot proposes updates weekly ([ci.md](ci.md#dependency-updates)). A deploy from Coolify's build cache can keep old Alpine packages: when the image scan fails or a base image is updated, deploy with *Force rebuild without cache*.

## Server hardening checklist

**To do by the maintainer**: the server can't be reached from the development environment. Setup: [deployment.md → Server](deployment.md#1-server). Run on the server unless noted, and tick with a date.

- [ ] **OS up to date.** Expect no pending security updates, `active`, and no reboot waiting:

  ```bash
  apt-get update -qq && apt list --upgradable 2>/dev/null | grep -i security
  systemctl is-active unattended-upgrades
  test -f /var/run/reboot-required && cat /var/run/reboot-required
  ```

- [ ] **SSH with keys only.** Expect `passwordauthentication no`, `kbdinteractiveauthentication no`, `permitrootlogin without-password` (or `no`), and only known keys:

  ```bash
  sshd -T | grep -E '^(passwordauthentication|kbdinteractiveauthentication|permitrootlogin|pubkeyauthentication)'
  cut -d' ' -f3 ~/.ssh/authorized_keys
  ```

  From another machine, `ssh -o PubkeyAuthentication=no root@<server-ip>` must answer `Permission denied (publickey)`.
- [ ] **Firewall.** Expect deny incoming, allow 22, 80 and 443. The cloud provider's firewall has the same rules, because Docker's published ports bypass ufw:

  ```bash
  ufw status verbose
  ```

- [ ] **Open ports, from outside.** Expect exactly 22, 80 and 443 open:

  ```bash
  nmap -Pn -p- --open <server-ip>
  nmap -6 -Pn -p- --open <server-ipv6>
  ```

- [ ] **Published container ports.** Expect only Coolify's proxy on 80 and 443 (Coolify's own 8000, 6001 and 6002 may be listed, but must be closed in the scan above):

  ```bash
  docker ps --format '{{.Names}}\t{{.Ports}}' | grep -E '0\.0\.0\.0|\[::\]'
  ```

- [ ] **Coolify up to date**, with automatic updates on (*Settings*), HTTPS on its own domain, registration off, a strong unique password and **2FA** for every account; unused API tokens revoked, the deploy token limited as in [deployment.md](deployment.md#6-deploy-workflow-github-actions).
- [ ] **Database not public**: the `db` service has no domain and no *Make it publicly available*.
- [ ] **Backups** run, are copied off the server, and one was restored ([deployment.md](deployment.md#database-backups)).
- [ ] **HTTPS and headers.** Expect a redirect to `https://`, all the headers above, and grade A on securityheaders.com:

  ```bash
  curl -sI http://<prod-domain> | head -3
  curl -sI https://<prod-domain>/lt | grep -iE 'content-security|strict-transport|x-frame|x-content|referrer|permissions'
  npm run smoke-check -- https://<prod-domain>   # both of these and more
  ```

- [ ] **GitHub**: *Settings → Advanced Security*: Dependabot alerts, Dependabot security updates, secret scanning with push protection and private vulnerability reporting on; 2FA on every account that can merge.

## Fixed in this review

| Severity | Area | Change |
|---|---|---|
| High | Sign-in | An email no longer links to a user who already has another Google account. |
| High | Dependencies, image | `golang.org/x/net` updated; the image installs Alpine's security fixes; base images pinned by digest. |
| Medium | Abuse | Rate limits, which didn't exist. |
| Medium | Browser | Content-Security-Policy, HSTS, Referrer-Policy, Permissions-Policy and COOP, which didn't exist; framing refused entirely. |
| Medium | Privacy | Error reports drop query values, notes, names, invite codes and element labels. |
| Low | Privacy | Someone's previous bests are no longer sent to a session they left. |
| Low | Live updates | Browsers can't publish events, and other sites' pages can't connect in production. |

## Open and accepted

| Severity | What | Why, and who follows up |
|---|---|---|
| Unknown until done | The server checklist above | Maintainer, before the launch (E10-T07). |
| Low | `postgres:16-alpine` (the image of 16 December 2026) reports 1 critical and 29 high in the Go runtime of `gosu`, and 3 high in BusyBox | `gosu` only changes the user when the container starts and reads nothing from the network; the database has no public port. The fixes come with newer upstream images: pull `postgres:16-alpine` again from time to time and restart `db`. Maintainer. |
| Low | `style-src 'unsafe-inline'` | Radix, Recharts and the toasts write style attributes. Scripts stay strict. Accepted. |
| Low | Searching an exact email shows whether that person uses the app | How buddies find each other (E05-T02); limited per user. Accepted. |
| Low | A session's members see each other's last attempt at its exercises, with its note, from other sessions | Decided in D6 and E08-T03; the privacy policy says so (E10-T05). Accepted. |
| Low | Other signed-in endpoints have no limit of their own | They touch only the user's own sessions; container limits hold the load ([performance.md](performance.md#load)). Accepted. |
| Info | No external penetration test | Out of scope of the task. |
