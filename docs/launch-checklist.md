# Launch checklist

What must be done, and seen to work, before the public opens the app (E10-T07). It can only be done with access to the server, Google, Sentry, GitHub and real phones, so **nothing here is ticked yet**. Go from top to bottom. The steps are in the linked sections; put a link, a screenshot's place or a dated number under **Evidence**. This repository is public: no real domains, addresses or secrets here.

**B** = blocks the launch. **L** = can follow later. Owner: M = maintainer, P = product owner, D = designer.

## 1. Accounts, domain and server

| ✓ | | What | How | It works when | Owner | Evidence |
|---|---|---|---|---|---|---|
| ☐ | B | Server, DNS for the app and live updates, HTTPS | [Server](deployment.md#1-server), [Coolify](deployment.md#2-coolify) | both domains open over `https://` without a warning | M | |
| ☐ | B | Server is hardened, only 22, 80 and 443 are open | [every line of the list](security-review.md#server-hardening-checklist) | each line gives what it says; securityheaders.com gives A | M | |
| ☐ | B | GitHub security settings, 2FA for all who can merge | the same list's last line | all are on under *Settings → Advanced Security* | M | |
| ☐ | B | `main` requires **CI passed** | [ci.md](ci.md#branch-protection-on-main-manual-one-time) | a pull request with a failing check can't be merged | M | |
| ☐ | B | Google's consent screen: app name, logo, privacy policy address; published and verified | [Google OAuth client](deployment.md#3-google-oauth-client). *Audience → Publish app*. The logo needs Google's review, which can take days: start early | *In production* and *Verified*; an account that isn't a test user sees the app's name and logo | M | |
| ☐ | B | Google client with the production redirect address only | the same section | signing in returns to the app; `localhost` belongs to another client | M | |

## 2. Deploy and settings

| ✓ | | What | How | It works when | Owner | Evidence |
|---|---|---|---|---|---|---|
| ☐ | B | Coolify resource with every variable | [Coolify resource](deployment.md#5-coolify-resource) | the first deploy is healthy | M | |
| ☐ | B | Gzip on; the containers' limits are applied | the same section | the smoke check passes; `docker stats` shows a limit per container | M | |
| ☐ | B | `PRIVACY_CONTROLLER_NAME`, `PRIVACY_CONTACT_EMAIL`, `PRIVACY_HOSTING` (the backup storage's provider too) | the same section | the privacy page names them; a mail to the address arrives | M | |
| ☐ | B | Privacy policy read in both languages; backups kept for 30 days confirmed | [the list](privacy.md#to-do-by-the-maintainer) | approved | P | |
| ☐ | B | Seeded catalog | every deploy runs it | a new user finds "Lat pulldown" in the exercise picker, and „Viršutinė trauka“ in Lithuanian | M | |
| ☐ | B | Automatic deploys: environment `production`, then `DEPLOY_ENABLED` | [Deploy workflow](deployment.md#6-deploy-workflow-github-actions) | a merge to `main` ends with the *Deploy production* job green | M | |
| ☐ | B | Developer pages off: no `ENABLE_DEV_PAGES`, no `ENABLE_TEST_ERROR_PAGE` | the resource's variables | the smoke check passes | M | |
| ☐ | L | Reminder before the deploy token expires | the workflow section, step 1 | it is in a calendar | M | |

## 3. Backups

| ✓ | | What | How | It works when | Owner | Evidence |
|---|---|---|---|---|---|---|
| ☐ | B | Nightly dump and its copy off the server | [Set up](deployment.md#set-up) | the task's output says `Dumped`, and the bucket has the archive, from two nights in a row | M | |
| ☐ | B | **A restore, once on staging**, from the off-server copy | [Restore](deployment.md#restore), "for real" on a staging stack | the row counts match, the app opens with the data and a user can sign in | M | |
| ☐ | B | Coolify's own backup, and its `APP_KEY` kept elsewhere | [Monitoring](deployment.md#monitoring) | the backup is in the bucket, the key in the password manager | M | |
| ☐ | L | Database connections | the same section | well under 100 while the load test runs | M | |

## 4. Monitoring

| ✓ | | What | How | It works when | Owner | Evidence |
|---|---|---|---|---|---|---|
| ☐ | B | Uptime checks on the three addresses | [Monitoring](deployment.md#monitoring) | stop the `queue` service, press *Send request* on a session or buddy page, wait 3 minutes: an alert arrives, and another when it is started again | M | |
| ☐ | B | Sentry with both alerts | the same section; then [the test error](deployment.md#smoke-test-after-a-deploy), step 3 | both test errors are in Sentry with the release, and an alert reached the channel; the test page is off again | M | |
| ☐ | B | Coolify's notifications, disk warning and Docker cleanup | the same section | a test message arrives; a cleanup run is listed | M | |

## 5. Try it on production

| ✓ | | What | How | It works when | Owner | Evidence |
|---|---|---|---|---|---|---|
| ☐ | B | Smoke check | `npm run smoke-check -- https://<prod-domain> --version <sha> --live-updates https://<ws-domain>` | every line says `ok` | M | |
| ☐ | B | **The happy path with two real Google accounts**, on two phones | sign in; become buddies; create a session and invite; add an exercise and create one; log for each other; complete; a second session shows the last attempt; open Progress | nothing fails, and each phone shows the other's sets within 2 s | M | |
| ☐ | B | Export, then delete one of these accounts | Settings | the file downloads; the other account shows "Deleted user" | M | |
| ☐ | B | Installed app on an iPhone and an Android phone | [the five items of E10-T06](epics/E10-quality-launch.md#e10-t06--installable-pwa-shell--s) | all five | M | |
| ☐ | B | VoiceOver on an iPhone | [the script](accessibility.md#voiceover-on-iphone-to-do) | every step reads as written; tick finding 10 and E10-T02 | M | |
| ☐ | B | Speed on the real server, under load | [the three steps](performance.md#on-the-server-to-do) | logging a set p95 < 300 ms; the medians are in performance.md | M | |
| ☐ | B | Largest paint under 2.5 s, or a decision | locally Home, a session and Progress take 3.1–3.4 s and the landing page 2.52 s with applied throttling. If the server is no faster: Brotli at the proxy, server-side rendering, or accept it | the decision is in performance.md | P | |
| ☐ | B | 20 CI runs in a row without a retry | GitHub → *Actions → CI* | tick it in E10-T01 | M | |

## 6. Can follow the launch

| ✓ | | What | How | Owner | Evidence |
|---|---|---|---|---|---|
| ☐ | L | Design review of the progress overview, tag filter and session summary | [Q12, Q13](open-questions.md) | D | |
| ☐ | L | Accessibility findings 11 (text at 200% on a phone) and 12 (training calendar) | [accessibility.md](accessibility.md#findings) | M | |
| ☐ | L | Pull `postgres:16-alpine` again every month | [Security updates](deployment.md#security-updates) | M | |
| ☐ | L | Note the success metrics monthly; time logging a set with real users | [Success metrics](deployment.md#success-metrics), [vision](product/vision.md#success-metrics) | P | |
| ☐ | L | Drop the index `session_sets_user_id_created_at_index` if production doesn't use it | [performance.md](performance.md#database) | M | |
| ☐ | L | Rehearse a restore every six months | [Restore](deployment.md#restore) | M | |

## Sign-off

Every **B** line is ticked with evidence, or the exception is written here:

| | Name or initials | Date | Exceptions accepted |
|---|---|---|---|
| Maintainer | | | |
| Product owner | | | |
