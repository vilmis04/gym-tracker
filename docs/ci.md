# CI (GitHub Actions)

Every pull request and every push to `main` runs [`.github/workflows/ci.yml`](../.github/workflows/ci.yml); it can also be started by hand. A new push to a PR cancels that PR's previous run; runs on `main` always finish.

When CI succeeds on a push to `main`, the separate **Deploy** workflow deploys to Coolify ([deployment.md → How a deploy works](deployment.md#how-a-deploy-works)). It is not a PR check.

## Jobs

All jobs run in parallel on `ubuntu-latest`. Node jobs use the shared setup ([`.github/actions/setup`](../.github/actions/setup/action.yml): Node from `.nvmrc`, npm cache, `npm ci`).

| Check name (job) | What it runs | Fails when |
|---|---|---|
| **Lint, typecheck, format** (`checks`) | `npm run lint`, `typecheck`, `format:check`, `check:contrast`, `check:colors`, `i18n:check`, `build`, `check:bundle` (all always run, so one push shows every problem) | an ESLint warning, type error, unformatted file, token pair below WCAG AA, raw color literal in `resources/` outside `resources/css/app.css`, translation problem, or a failing Vite build |
| **Frontend unit tests** (`unit`) | `npm run test:coverage` (Vitest) | a failing unit/component test |
| **Go vet, format, tests** (`go`) | `gofmt -l`, `go vet ./...`, `go test -race ./...` against a Postgres 16 service | unformatted Go, a vet finding, a failing feature test (each test gets its own copy of the database; backup and restore run with the Postgres 16 client from the server's image) |
| **End-to-end tests** (`e2e`) | installs Chromium, builds the assets, migrates and seeds a Postgres 16 service, then `npm run e2e`: Playwright starts the server, Reverb and a queue worker and drives two members' browsers, with axe on every key page ([tests/README.md](../tests/README.md#end-to-end)). No retries | a scenario fails or the suite takes over 8 minutes. The `playwright-report` artifact (kept 7 days) then has each failed step, screenshots of every open page and the trace |
| **Docker image** (`docker`) | builds the [`Dockerfile`](../Dockerfile) with Buildx (GitHub Actions cache), generates an `APP_KEY` with the image, runs `migrate --force` and the server against a Postgres service, waits for the `HEALTHCHECK`, checks the user isn't root, `/api/health` returns the commit SHA and `/lt` renders | the image doesn't build, migrations fail, the container isn't healthy, runs as root, or a check fails |
| **CI passed** (`ci-passed`) | waits for all jobs above | any of them failed or was cancelled |

**CI passed** is the single check branch protection requires, so adding a job only means listing it in `ci-passed.needs`.

### When the end-to-end tests fail

The job's log names the failed step ("… › Rūta sees both sets on her device") with the line and the reason. For more, download **playwright-report** from the run's summary page, unzip it and open it with `npx playwright show-report <folder>`: the test has a screenshot of each member's page and a trace to step through (DOM, network and console of every page). Traces hold only the run's throwaway users.

The job runs with `APP_ENV=local`, because `/dev/sign-in` exists only there; nothing in it reaches production. Don't add retries for a flaky test: find what it doesn't wait for.

### Security audit

[`.github/workflows/security.yml`](../.github/workflows/security.yml) is a workflow of its own, not part of **CI passed**: a vulnerability published overnight shouldn't block an unrelated PR. It runs every Monday and on PRs that change `go.mod`, `go.sum`, `package.json`, `package-lock.json`, the `Dockerfile` or the workflow. It needs no secrets.

| Check name (job) | What it runs | Fails when |
|---|---|---|
| **Dependency audit** (`dependencies`) | `npm audit --audit-level=high`; `govulncheck ./...` with the latest Go patch release | a high or critical npm advisory, or a Go vulnerability the app's code reaches |
| **Image scan** (`image`) | builds the image without a cache and scans it with Trivy, run from its container image by digest | a high or critical vulnerability |

When it fails: update the package, or for an Alpine package rebuild ([deployment.md → Security updates](deployment.md#security-updates)). GitHub emails a failed scheduled run to the person who last changed the workflow's schedule. The version and digest of Trivy and the version of `govulncheck` are in the workflow and are updated by hand.

### Dependency updates

[`.github/dependabot.yml`](../.github/dependabot.yml) proposes updates every Monday: npm and Go minor and patch versions in one PR each, major versions one by one, base images and actions in one PR each. Security updates come at once when *Dependabot security updates* is on in the repository's settings.

### Bundle check

`npm run check:bundle` ([`scripts/check-bundle.mts`](../scripts/check-bundle.mts)) reads the build's manifest, prints every page's first-load JavaScript and fails when the session page's is over 200 kB gzipped. What to do then: [performance.md](performance.md#rules-that-keep-it-so).

### Translations check

`npm run i18n:check` ([`scripts/check-i18n.mts`](../scripts/check-i18n.mts)) compares every `messages/*.json` with `messages/en.json` and prints one line per problem (missing or empty key, missing plural form, invalid ICU syntax, mismatched arguments), then exits 1. In CI each line is also a `::error file=…` annotation.

## Secrets and variables

CI needs none. The deploy workflow's secrets are **environment** secrets of the `production` GitHub environment, never available to pull requests: [deployment.md → Deploy workflow](deployment.md#6-deploy-workflow-github-actions).

## Branch protection on `main` (manual, one-time)

This has to be set by a repository admin in the GitHub UI; the workflow can't configure it. It needs one CI run first, so the check name is known to GitHub.

**With a ruleset (recommended):** Settings → **Rules → Rulesets** → **New ruleset → New branch ruleset**

1. Name: `main`. Enforcement status: **Active**.
2. Target branches: **Add target → Include default branch** (or by pattern `main`).
3. Enable **Restrict deletions** and **Block force pushes**.
4. Enable **Require a pull request before merging**: Required approvals **1**; also tick **Dismiss stale pull request approvals when new commits are pushed** and **Require conversation resolution before merging**. Allowed merge methods: **Squash**.
5. Enable **Require status checks to pass**: tick **Require branches to be up to date before merging**, then **Add checks** → search `CI passed` and pick it (source: GitHub Actions).
6. **Create**.

**Or with classic branch protection:** Settings → **Branches → Add branch protection rule** → Branch name pattern `main` → **Require a pull request before merging** (Required approvals: 1, dismiss stale approvals) → **Require status checks to pass before merging** (Require branches to be up to date; search and add `CI passed`) → **Require conversation resolution before merging** → **Save changes**.

Requiring only `CI passed` covers every job. If you prefer to see each one listed, you can also require `Lint, typecheck, format`, `Frontend unit tests`, `Go vet, format, tests`, `End-to-end tests` and `Docker image`, but then every new or renamed job must be updated in the rule too.

With a single maintainer, GitHub doesn't let you approve your own PR; add the maintainer to the ruleset's **Bypass list** (or leave approvals at 0) until a second reviewer exists.

## Running the same checks locally

```bash
npm run lint && npm run typecheck && npm run format:check && npm run check:contrast && npm run check:colors && npm run i18n:check && npm run build && npm run check:bundle
```

```bash
npm test
```

```bash
gofmt -l . && go vet ./... && go test ./...
```

```bash
npm run build && npm run e2e
```

```bash
npm run docker:build
```

```bash
npm audit --audit-level=high && go run golang.org/x/vuln/cmd/govulncheck@v1.11.0 ./...
```

The Go and end-to-end tests need Postgres at `DATABASE_URL` (from `.env`); see [tests/README.md](../tests/README.md).

## Conventions for workflow changes

- GitHub's own `actions/*` are pinned to a major version tag. Any other action is pinned to a full commit SHA with the version in a comment.
- Default `permissions: contents: read`; a job that needs more asks for it on that job only.
- Job `name`s are the check names branch protection refers to; don't rename them casually.
- Non-trivial shell goes into `scripts/*.sh` (`set -euo pipefail`, shellcheck-clean) so it can be run and tested locally, like `scripts/coolify-deploy.sh` (tests in `tests/unit/scripts/`).
