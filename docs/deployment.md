# Deployment (self-hosted Coolify)

Production runs as one **Docker Compose** resource on a self-hosted [Coolify v4](https://coolify.io) server. The stack is defined in [`docker-compose.yml`](../docker-compose.yml) and built from the [`Dockerfile`](../Dockerfile):

| Service | Command | Port | Public |
|---|---|---|---|
| `app` | `./app migrate --force && ./app db:seed catalog --force && exec ./app` | 8000 | `https://<prod-domain>` |
| `reverb` | `./app reverb:start` (WebSocket server) | 8080 | `https://<ws-domain>` |
| `queue` | `./app queue:work --sleep=1` (sends broadcasts and deletes expired personal data every hour; polls every second so a session's live updates arrive within 2 s) | — | no |
| `db` | `postgres:16-alpine`, volumes `postgres-data` and `postgres-backups` | 5432 | no |

All three app services run the same image: a static Go binary plus `public/` (built Vite assets) on Alpine, as a non-root user. The image has no secrets; everything comes from runtime variables.

## One-time setup

### 1. Server

1. One Ubuntu 24.04 LTS VM, at least **2 vCPU / 4 GB / 40 GB** (the Vite and Go builds run on it).
2. SSH keys only, automatic security updates, and a firewall allowing only 22, 80 and 443:

   ```bash
   apt-get update && apt-get -y upgrade
   apt-get install -y unattended-upgrades ufw
   dpkg-reconfigure -f noninteractive unattended-upgrades
   cat > /etc/ssh/sshd_config.d/99-hardening.conf <<'EOF'
   PasswordAuthentication no
   KbdInteractiveAuthentication no
   PermitRootLogin prohibit-password
   PubkeyAuthentication yes
   EOF
   sshd -t && systemctl reload ssh
   ufw default deny incoming && ufw default allow outgoing
   ufw allow 22/tcp && ufw allow 80/tcp && ufw allow 443/tcp
   ufw --force enable
   ```

   Then go through the [server hardening checklist](security-review.md#server-hardening-checklist), and again before the launch.

   Docker publishes container ports through iptables and bypasses ufw, so create the same rules in the cloud provider's firewall too.
3. DNS: `A <coolify-domain>`, `A <prod-domain>` and `A <ws-domain>` (e.g. `ws.<prod-domain>`) → server IP.

### 2. Coolify

1. Install Coolify v4 (official one-liner from the [Coolify docs](https://coolify.io/docs/get-started/installation)). During the install it listens on port 8000: reach it through an SSH tunnel (`ssh -L 8000:localhost:8000 root@<server-ip>`).
2. Create the admin account, enable **2FA**, set the instance domain to `https://<coolify-domain>`.
3. Settings → **Advanced** → **API access: Enabled** (used by the deploy workflow).

### 3. Google OAuth client

Google Cloud Console → *APIs & Services*:

1. *OAuth consent screen*: external, app name, support email, scopes `openid`, `email`, `profile`, privacy policy `https://<prod-domain>/en/privacy`.
2. *Credentials → Create credentials → OAuth client ID* → **Web application**. Authorized redirect URI: `https://<prod-domain>/auth/google/callback` (add `http://localhost:8000/auth/google/callback` to a separate dev client).
3. Keep the client ID and secret for step 5.

### 4. Generate keys

On any machine with Go (or with the image: `docker run --rm gym-tracker ./app key:generate --show`):

```bash
go run . key:generate --show
```

```bash
openssl rand -hex 16
```

```bash
openssl rand -hex 32
```

The first is `APP_KEY` (encrypts sessions and cookies: changing it signs everyone out), the second `REVERB_APP_KEY` (public, sent to browsers) and the third `REVERB_APP_SECRET`.

### 5. Coolify resource

1. *Projects → New → Production → + New → Docker Compose* (from the GitHub repository through the Coolify GitHub App; branch `main`, compose file `/docker-compose.yml`).
2. **Domains**: service `app` → `https://<prod-domain>:8000`, service `reverb` → `https://<ws-domain>:8080`. Leave `queue` and `db` without domains.
3. **Environment variables** (Coolify lists every `${…}` of the compose file; required ones are marked):

   | Variable | Value |
   |---|---|
   | `APP_KEY` | from step 4 |
   | `APP_URL` | `https://<prod-domain>` |
   | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | from step 3 |
   | `REVERB_APP_KEY`, `REVERB_APP_SECRET` | from step 4 |
   | `REVERB_PUBLIC_HOST` | `<ws-domain>` (no scheme). The pages' security policy allows connections to it |
   | `SENTRY_DSN` | optional; Sentry project DSN |
   | `SENTRY_ENVIRONMENT` | optional; defaults to `production` |
   | `PRIVACY_CONTROLLER_NAME` | the person or company responsible for the data; public on the [privacy policy](privacy.md) |
   | `PRIVACY_CONTACT_EMAIL` | an address for privacy requests; public too, so not a private one |
   | `PRIVACY_HOSTING` | the hosting provider and its country, e.g. `Example Hosting, Finland`; public |

   The app also runs without the `PRIVACY_…` variables, but the policy then says that no contact address has been published. Set them before opening to the public.

   Live updates accept connections only from pages of `APP_URL`'s host; with more than one public host, add `REVERB_APP_ALLOWED_ORIGINS` (comma-separated hosts) to the compose file.

   `SERVICE_PASSWORD_POSTGRES` (the database password) and `SOURCE_COMMIT` (the deployed SHA, shown by `/api/health`) are filled in by Coolify.
4. *Advanced*: turn **automatic deployment** on push off, so that only commits that passed CI are deployed (step 6), and set *Build → Source commit availability* to **Available during build**: the compose file names the image after `SOURCE_COMMIT`, which Coolify keeps out of builds by default.
5. Health checks (`/up` on the app and on Reverb) and CPU and memory limits come from the compose file; don't override them in the UI. The limits fit the server above with room to spare ([performance.md → Load](performance.md#load)). Leave *Enable gzip compression* on: the app doesn't compress.
6. **Deploy** once by hand. The `app` container runs all migrations before it serves.

### 6. Deploy workflow (GitHub Actions)

1. Coolify → *Keys & Tokens → API Tokens*: a token named `github-actions-deploy` with **`read`, `write`, `deploy`** permissions, limited to this resource. Set a renewal reminder.
2. GitHub → *Settings → Environments → New environment `production`* (deployment branch `main`):

   | Name | Kind | Value |
   |---|---|---|
   | `COOLIFY_URL` | secret | `https://<coolify-domain>` |
   | `COOLIFY_API_TOKEN` | secret | the token above |
   | `COOLIFY_APP_UUID` | secret | the resource UUID (from its URL in Coolify) |
   | `PRODUCTION_URL` | variable | `https://<prod-domain>` |

3. Branch protection on `main` with required check **CI passed** ([ci.md](ci.md#branch-protection-on-main-manual-one-time)).
4. Last: repository variable `DEPLOY_ENABLED` = `true`. Until then the Deploy workflow skips with a notice and stays green.

## How a deploy works

[`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml) runs when **CI** succeeds for a push to `main` (or by hand on `main`). One deploy at a time; a newer one waits.

| Job | What it does |
|---|---|
| **Preflight** | Skips everything with a notice unless `DEPLOY_ENABLED` is `true`. |
| **Deploy production** | [`scripts/coolify-deploy.sh`](../scripts/coolify-deploy.sh) pins the resource to the tested commit (`git_commit_sha`), queues a deployment and polls it until `finished` (fails on `failed`/`cancelled` or after 20 min). [`scripts/wait-for-health.sh`](../scripts/wait-for-health.sh) then polls `https://<prod-domain>/api/health` until `version` is that commit (5 min). |

Coolify builds the image while the old containers keep serving, then runs `docker compose up`, which replaces them. Coolify has [no rolling updates for Docker Compose](https://coolify.io/docs/applications/deployments/rolling-updates), so:

- **Every deploy interrupts the app briefly**, while `app` migrates, seeds the catalog and starts.
- **A failed build changes nothing**: the old containers keep serving.
- **A failed migration or seed, or a container that doesn't start, is downtime**: the old containers are already gone. The Deploy workflow fails; [roll back](#roll-back) at once.

### Migrations

- Migrations live in [`database/migrations`](../database/migrations) and run on every `app` start (`migrate --force`; already-applied ones are skipped).
- A rollback runs the old code on the new schema, and `queue` and `reverb` may change over at another moment than `app`, so keep schema changes backwards compatible (add a column in one deploy, start using it in the next; drop it only when no running code reads it).
- There is no automatic down-migration on rollback. Fix forward with a new migration.

### Catalog seed

- The exercise catalog (tags, machines, exercises in EN and LT) is [`database/seeders/catalog.json`](../database/seeders/catalog.json). `app` runs `db:seed catalog --force` after migrating, on every start, so a change to the JSON reaches production with the next deploy.
- The seed is idempotent: seeded rows have fixed ids derived from their keys (tags: their slug) and are inserted or brought in line with the JSON; seeded rows have no creator, so users can't have changed them. Removing an entry from the JSON doesn't delete its row.
- A seeded name that a user's own machine or exercise already holds is skipped with a warning in the log (exercises then use the user's machine of that name). Renaming a seeded entry to a name a user already holds fails the seed, and with it the deploy: pick another name.
- Always name the seeder: the others (`database`, `demo`, `demo-load`) write sample users for local development. `demo` and `demo-load` refuse to run in production, which also fails a `db:seed` without a name.

### Smoke test after a deploy

1. From a checkout, `npm run smoke-check -- https://<prod-domain> --version <sha> --live-updates https://<ws-domain>`: health, HTTPS, headers, caching and compression, both languages, manifests, the privacy contact, and that developer pages are off. It only reads.
2. Sign in with Google; open *Buddies* in two browsers and send a request: the other browser shows it without reloading (Reverb + queue). Then open a session you both joined in both browsers: each shows the other under "Here now", and a set logged in one shows in the other within 2 s.
3. With `SENTRY_DSN` set: set `ENABLE_TEST_ERROR_PAGE=true`, *Restart*, open `/debug/error`, trigger both errors, check them in Sentry with release = SHA, then remove the variable and restart.

### Security updates

When the weekly [Security audit](ci.md#security-audit) reports the image, or a base image was updated: Coolify → resource → **Deploy → Force rebuild without cache**, so Alpine's packages are fetched again. For Postgres, on the server: `docker pull postgres:16-alpine`, then *Restart* the resource.

## Roll back

After a failed deploy the app may be down (see [How a deploy works](#how-a-deploy-works)): roll back first, look for the cause after. The containers are stateless; the database is not rolled back.

1. Coolify → resource → *General* → set the commit SHA to the last good one → **Deploy**. (The deploy workflow pins the SHA on every run, so a plain *Redeploy* rebuilds the last deployed commit.)
2. Or from a machine with the token: `DEPLOY_SHA=<good sha> COOLIFY_URL=… COOLIFY_API_TOKEN=… COOLIFY_APP_UUID=… sh scripts/coolify-deploy.sh`.
3. Check `/api/health` shows the old SHA, then fix forward in a PR.

## Service worker

Browsers keep `/service-worker.js` installed between visits. A deploy or a rollback needs no extra step: each build registers its own worker. If a CDN is ever put in front of the app, it must respect `no-cache` on `/service-worker.js` and `*.webmanifest`.

To retire the worker, don't just delete the file: remove `registerServiceWorker` from `RootLayout` and deploy a `/service-worker.js` that deletes its caches and calls `self.registration.unregister()`. Keep it for some months.

## Database backups

Three steps, all in Coolify; the database's own *Backups* tab exists only for databases created as such, not for the `db` of a compose file.

| What | When | Kept |
|---|---|---|
| [`scripts/database/backup.sh`](../scripts/database/backup.sh) dumps the database into the volume `postgres-backups` (`/backups` in `db`) | 02:30 | 7 days, on the server |
| Coolify archives that volume and copies it to S3 or SFTP storage | 03:30 | 23 days, off the server |

So nothing is older than 30 days, and at most a day of training is lost. A dump is personal data: use a private bucket in the EU with its own access key, and name its provider in `PRIVACY_HOSTING` too. Dumps leave out sign-ins, the cache and jobs.

### Set up

1. Copy the scripts into the volume, from a checkout; again whenever `scripts/database/` changes:

   ```bash
   tar -C scripts/database -c . | ssh root@<server-ip> \
     'docker exec -i "$(docker ps -qf label=com.docker.compose.service=db)" tar -x -C /backups'
   ```

2. Resource → *Scheduled Tasks* → *Add*: command `sh /backups/backup.sh`, frequency `30 2 * * *`, container `db`. Run it once with *Execute now*: the output is `Dumped gym_tracker to /backups/gym_tracker-<time>.dump`.
3. Coolify → *S3 Storages* → add the bucket. Then the resource → *Backups* → *Storage backups* → *Add*: target `postgres-backups`, frequency `30 3 * * *`. In the schedule: *S3 storages* the bucket, *Enable S3*, *Local copy* **Delete after S3 upload**, *Archive behavior* **Keep containers running** (finished dumps don't change); S3 retention *Days to keep* **23** and *Backups to keep* **0** (its default of 7 would delete them after a week). *Back up now*, then look at the file in the bucket.
4. Turn on the notifications under [Monitoring](#monitoring).

### Restore

`restore.sh` restores next to the running database and swaps the two only when told to. On the server:

```bash
db="$(docker ps -qf label=com.docker.compose.service=db)"
docker exec "$db" ls /backups
docker exec "$db" sh /backups/restore.sh load   # the newest dump, or: load /backups/<file>
```

It prints every table's rows, restored and current, and the ids of accounts deleted since the dump. **To rehearse**, compare the numbers and end with `docker exec "$db" sh /backups/restore.sh drop`. **For real:**

```bash
app="$(docker ps -qf label=com.docker.compose.service=app)"
queue="$(docker ps -qf label=com.docker.compose.service=queue)"
docker stop "$app"
docker exec "$db" sh /backups/restore.sh load
# On the restored database: today's schema, then delete the printed accounts again.
docker exec "$queue" sh -c 'DATABASE_URL="${DATABASE_URL%/*}/gym_tracker_restored?sslmode=disable" ./app migrate --force'
docker exec -it "$queue" sh -c 'DATABASE_URL="${DATABASE_URL%/*}/gym_tracker_restored?sslmode=disable" ./app account:delete <ids>'
docker exec "$db" sh /backups/restore.sh swap
docker start "$app"
```

- What was entered after the dump is only in the replaced database, which `swap` keeps under another name. It holds the deleted accounts' data too: drop it with the printed command once nothing in it is needed.
- **From the off-server copy:** download the archive, unpack it, and `docker cp <file>.dump "$db":/backups/`.
- **The server is gone:** set up a new one as above, copy the scripts and the dump in, then `load` and the rest. Nothing can say then which accounts were deleted after the dump (a day at most): tell users, and delete those who ask again.

`tests/feature/database_backup_test.go` does all of this against a real Postgres: every row of the app's tables comes back the same.

## Monitoring

| What fails | Who notices | Set up |
|---|---|---|
| The site, its certificate, the database | an uptime service outside the server: `https://<prod-domain>/api/health` must answer 200 | every minute, alert after 2 failures in a row, warn 14 days before the certificate expires |
| The queue worker, so live updates | the same: `https://<prod-domain>/api/health/queue` | every 5 minutes. 503 when a job has waited over 2 minutes; with nobody using the app a stopped worker shows only at the next change, and at once in Coolify's *Resource status changes* |
| Reverb, so live updates | the same: `https://<ws-domain>/up` | every 5 minutes |
| Browser errors | Sentry | below |
| Backups, disk, containers, the server | Coolify | below |

The two health addresses are public and say only `ok` or `unavailable`; the reason is in the `app` logs. Containers are checked with `/up`, which doesn't ask the database, so a short database outage doesn't stop a deploy or restart the app.

**Sentry** (→ *Monitors & Alerts → Alerts*, environment `production`, action: the team's Slack channel or email):

1. *New errors*: when **a new issue is created** or **a resolved issue regresses**, at most once per issue in 30 minutes.
2. *Spikes*: when **an issue escalates**. And a **metric monitor** on the number of errors, above 20 in 10 minutes, with an alert to the same channel. Adjust 20 after the first weeks.

**Coolify** (→ *Notifications*, to the same channel): *Scheduled task failure*, *Backup failure*, *Resource status changes*, *Disk usage warning*, *Server unreachable*, *Docker cleanup failure* and *Deployment failure*. Then:

- Server → *Advanced*: disk usage warning at 80%.
- Server → *Docker Cleanup*: *Cleanup frequency* `0 0 * * *`, *Run on every schedule*. Keep the defaults that spare unused volumes (deleting them would take the database if the stack were stopped) and the images needed for a rollback.
- *Settings → Backup*: Coolify's own database, daily, with the S3 copy. Keep `APP_KEY` from `/data/coolify/source/.env` in the password manager: without it that backup can't be read.

**Database connections:** the services share Postgres' default of 100. `docker exec "$db" psql -U gym_tracker -c 'select count(*) from pg_stat_activity'` should stay well under it.

## Rotating secrets

| Secret | New value | Apply |
|---|---|---|
| `APP_KEY` | `./app key:generate --show` | Coolify variable → *Restart*; signs everyone out |
| `GOOGLE_CLIENT_SECRET` | Google Cloud Console → client → *Add secret*, then delete the old one | Coolify variable → *Restart* |
| `REVERB_APP_SECRET` / `REVERB_APP_KEY` | `openssl rand -hex 32` / `-hex 16` | Coolify variables → *Restart* (open pages reconnect after reload) |
| Database password | change it in Postgres (`ALTER ROLE gym_tracker PASSWORD …`) and in `SERVICE_PASSWORD_POSTGRES` | *Restart* |
| `COOLIFY_API_TOKEN` | Coolify → API Tokens → new, revoke old | GitHub `production` secret |

## Success metrics

`docker exec "$(docker ps -qf label=com.docker.compose.service=app)" ./app metrics:success` prints the numbers behind the [vision's metrics](product/vision.md#success-metrics) for the last 8 weeks (`--weeks=26` for more). It only reads, and prints totals only.

## Server access

- SSH keys only. Add or remove a person's line in `~/.ssh/authorized_keys`; rotate any secret they could read.
- Logs: Coolify → resource → *Logs* (per service) and *Deployments*. On the server: `docker ps`, `docker logs <container>`.
- Shell into the app: `docker exec -it <app container> sh`, e.g. `./app migrate:status`.

## Troubleshooting

| Symptom | Cause / fix |
|---|---|
| *"Deploy skipped: … DEPLOY_ENABLED"* | Expected until step 6.4. |
| *"Missing secrets/variables: …"* | Add the named secret to the `production` GitHub environment. |
| Coolify API `401` / `403` / `404` | Token wrong or API disabled / token lacks `write`/`deploy` or this resource / wrong `COOLIFY_APP_UUID`. |
| Deployment failed, *health check failed* | `app` didn't answer `/up`: read its logs. Usual causes: a missing required variable (the compose file names it), a failing migration, or `db` not healthy. |
| `/api/health` reports an old or empty `version` | The old container wasn't replaced, or `SOURCE_COMMIT` wasn't passed: check the deployment log. |
| Google says `redirect_uri_mismatch` | The client's redirect URI must be exactly `<APP_URL>/auth/google/callback`; check `APP_URL` has `https` and no trailing slash. |
| Sign-in loops back to the sign-in page | `APP_URL` doesn't match the domain (cookies) or `APP_KEY` changed. |
| Live updates don't arrive | Browser console: the WebSocket to `wss://<ws-domain>` must connect (check the `reverb` domain and `REVERB_PUBLIC_HOST`). If it connects but nothing arrives, check the `queue` logs: broadcasts go through the queue. `POST /broadcasting/auth` `403` means the user asked for someone else's channel, or for a session they aren't an accepted member of (`presence-sessions.{id}`). Session updates late by about 3 s: the `queue` service runs without `--sleep=1`. |
| A container restarts and `docker inspect` says `OOMKilled` | It reached its `mem_limit` in the compose file. Find out why it grew before raising the limit ([performance.md](performance.md#load)). |
| `/api/health` answers 503 `unavailable` | The database doesn't answer: `db` logs, disk space. |
| `/api/health/queue` answers 503 | The `queue` service is stopped or stuck: its logs, then *Restart*. |
| Disk full | Coolify → Server → *Docker cleanup*. |
