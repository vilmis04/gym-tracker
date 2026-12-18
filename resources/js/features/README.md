# Features

One folder per feature (`buddies`, `sessions`, `exercises`, `logging`, `progress`, `settings`, `landing`, `developer-tools`), each with `components/` for UI used only by that feature and its client logic next to them.

- `buddies/` — `actions.ts` (send, accept, decline, cancel, remove, regenerate the invite code: `requestJson()` calls to `/actions/buddies/…`), `search-users.ts`, `schemas.ts` (zod for the server's answers), `buddy-notifications.ts` (which broadcast shows which toast), `invite-link.ts`, `sort-buddies.ts`, and `components/` (Buddies page, Add-buddy sheet with search and invite QR code, invite page card, `BuddyNotifications` for live updates over Echo).
- `exercises/` — `search-exercises.ts` (`searchExercises()` and `fetchRecentExercises()`: `requestJson()` calls to `/actions/exercises/search` and `/recent`), `schemas.ts` (zod for the server's exercise rows), `exercises.types.ts`.
- `landing/` — landing page sections and the Open Graph card rendered by `/dev/og-image/{locale}` (`npm run og:images`).
- `settings/` — the settings page's sections.
- `developer-tools/` — the `/dev/tokens`, `/dev/ui` and `/dev/format` previews.

Server-side rules for these features are in the Go `actions/` package; see [docs/architecture.md](../../../docs/architecture.md).
