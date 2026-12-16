# Agent notes

Gym Tracker is a [Laravel for Go](https://laravel.com/go) app (`go.laravel.com`, module `app`) with an Inertia React frontend built by Vite. Read [docs/architecture.md](docs/architecture.md) first.

- **Laravel Go is new and not in most training data.** Before writing Go code, read the matching skill in `.agents/skills/` (writing apps, database and models, auth, validation, Inertia frontend, queues, testing) and the framework docs in the module cache (`go env GOMODCACHE`/`go.laravel.com@<version>/docs`). Don't guess APIs from Laravel PHP.
- Backend rules go in `actions/`, HTTP in `handlers/`, routes in `routes/`; JSON endpoints answer through `support/result`. Schema changes are new migrations in `database/migrations` (they run on deploy; keep them backwards compatible).
- Every UI string is a key in `messages/{lt,en}.json`; colors are design tokens only.
- Before you finish: `npm run lint`, `npm run typecheck`, `npm run format:check`, `npm test`, `npm run i18n:check`, `gofmt -l .`, `go vet ./...`, `go test ./...` (needs Postgres at `DATABASE_URL`).
