# Privacy and data retention

What the app does with personal data, for whoever changes or runs it (E10-T05). Users read the privacy policy at `/lt/privacy` and `/en/privacy`: its text is the `privacy` group of `messages/{lt,en}.json`, its page `resources/js/pages/Privacy.tsx`.

**The policy states only what the code does.** A change to one is a change to the other: update both languages, `LAST_UPDATED` in the page and this file. The text isn't legal advice; the maintainer reviews it before the launch (E10-T07).

## What is kept, and for how long

| Data | Where | Kept until | Deleted by |
|---|---|---|---|
| Name, email, photo address, Google account id, language, theme | `users` | the account is deleted | `actions.DeleteAccount` |
| When the hint to install the app was shown | `users.install_hint_shown_at` | the account is deleted | `actions.DeleteAccount` |
| Buddies and requests, declined ones too | `buddy_connections` | removed, cancelled, or either account is deleted | its actions; the account's deletion |
| Sessions, participation, sets, notes | `gym_sessions`, `session_*` | deleted in the app, or the account is deleted | its actions; the account's deletion |
| Exercises and machines someone created | `exercises`, `machines` | stay; the creator is cleared with the account | |
| Address and browser of a sign-in | `sessions` | sign-out, or 2 hours without use (`SESSION_LIFETIME`) and up to an hour more | `prune-personal-data` |
| Broadcasts that couldn't be sent (names, user ids) | `failed_jobs` | 7 days and up to an hour more | `prune-personal-data` |
| Broadcasts on their way | `jobs` | sent, normally within a second | the queue worker |
| Rate limit counters (a user id or an address in the key) | `cache` | their window ends: a minute or a day | the framework |
| Browser errors and the number of visits (app version, browser type), without personal data | Sentry, when configured | Sentry's setting | |
| The app's own scripts, styles and fonts, nothing personal | the browser's cache storage (`public/service-worker.js`) | the next version is in use | the service worker |
| Everything in the database but sign-ins, the cache and jobs | database backups | 30 days: 7 on the server, 23 more off it | `backup.sh` and Coolify ([deployment.md → Database backups](deployment.md#database-backups)) |

`prune-personal-data` (`actions.PrunePersonalData`, scheduled in `bootstrap/app.go`) runs every hour in the `queue` service.

`metrics:success` counts totals from the training data (how many people train together in a week); it stores nothing and prints nothing about a person.

## Export

Settings → **Export data** downloads `gym-tracker-export-<date>.json` (`GET /actions/account/export`, `actions.ExportAccount`): the profile, buddies' names, every session the user joined with their own sets and note per exercise, and the exercises and machines they created. Other people's sets and notes aren't in it. Of a session they left, the title and place are left out: they can't see those in the app either. Weights are strings (`"62.50"`), as in the database, and times are UTC. `formatVersion` goes up when a field changes its meaning.

## Deleting an account

Settings → **Delete account**, after typing DELETE / TRINTI (`POST /actions/account/delete`, `actions.DeleteAccount`). One transaction, 0.25 s for 721 sessions:

- **Deleted:** the profile, buddy connections and requests, participations, own sets and notes (whoever typed them), sign-ins in every browser, failed jobs about the user.
- **A session they owned** goes to the accepted participant who joined first, whatever its status, past the edit lock too, with its title and place. Without one it is deleted. If someone who had left it logged in it, it stays without an owner, title or place: nobody can open it, and that person's history doesn't change.
- **What they typed for others** stays, by "Deleted user" („Ištrintas naudotojas“). A session that had started shows a "Deleted user" for each participant who deleted their account (`gym_sessions.deleted_participant_count`, a number that says nothing about who).
- **Buddies' open pages** update by themselves. These broadcasts don't say who it was.
- Signing in with the same Google account later creates a new, empty account.

`TestNoRowMentionsADeletedUser` reads from the database's catalog which columns reference users and searches every table for the user's id, name and email. A new table with a reference to users fails it until the test covers it.

**Backups** can hold a deleted account for up to 30 days. Restoring one brings it back: `restore.sh` prints whose ids those are, and `account:delete` deletes them again before the restored database is used ([deployment.md → Restore](deployment.md#restore)).

**Someone who can't sign in** and asks for deletion: check it's them by email, find the id (`select id from users where email = …`), then `./app account:delete <id>`.

**In the first seconds.** A broadcast queued just before can still hold the user's id or name until it is sent; if sending fails, for 7 days. A request that was already running in another browser can leave an anonymous sign-in row, for up to three hours.

## To do by the maintainer

- [ ] Set `PRIVACY_CONTROLLER_NAME`, `PRIVACY_CONTACT_EMAIL` and `PRIVACY_HOSTING` ([deployment.md](deployment.md#5-coolify-resource)). They are public on the page; without them it says that no contact address has been published.
- [ ] Read the policy in both languages, with legal advice if needed.
- [ ] Confirm that backups are kept for 30 days, or change it ([deployment.md](deployment.md#database-backups)); if the policy should name the number, add it to `privacy.retentionBackups`.
- [ ] Name the backup storage's provider in `PRIVACY_HOSTING` too.
