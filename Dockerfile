# syntax=docker/dockerfile:1
# Production image (docs/deployment.md): one binary that serves the app
# (`./app`), runs the queue worker (`./app queue:work`) and Reverb
# (`./app reverb:start`); docker-compose.yml runs each as its own service.
#
#   docker build -t gym-tracker --build-arg APP_VERSION="$(git rev-parse --short HEAD)" .
#   docker run --env-file .env -p 8000:8000 gym-tracker
#
# Nothing here is a secret: every setting (APP_KEY, DATABASE_URL, Google and
# Reverb credentials) is read at runtime from the container's environment,
# and the browser gets what it needs from the server's shared props, so one
# image serves any host.

ARG NODE_IMAGE=node:22.23.5-alpine3.24@sha256:1314fb30ec37592d5845e5a160d522c0e680972aa534549940b8d73bde88481a
ARG GO_IMAGE=golang:1.27-alpine3.24
ARG RUNTIME_IMAGE=alpine:3.24

# --- assets: Vite build into public/build -------------------------------------
FROM ${NODE_IMAGE} AS assets
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci --ignore-scripts --no-audit --no-fund
COPY vite.config.ts tsconfig.json ./
# The build's message compiler.
COPY scripts/i18n ./scripts/i18n
COPY messages ./messages
COPY resources ./resources
COPY public ./public
RUN npm run build

# --- binary: the Go application, migrations and views embedded ----------------
FROM ${GO_IMAGE} AS binary
WORKDIR /src
COPY go.mod go.sum ./
RUN --mount=type=cache,target=/go/pkg/mod go mod download
COPY . .
RUN --mount=type=cache,target=/go/pkg/mod \
    --mount=type=cache,target=/root/.cache/go-build \
    CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/app .

# --- runtime -------------------------------------------------------------------
FROM ${RUNTIME_IMAGE}
WORKDIR /app

# The commit reported by /api/health and sent to Sentry; a runtime
# APP_VERSION (Coolify's SOURCE_COMMIT) overrides it.
ARG APP_VERSION=""
ENV APP_ENV=production \
    APP_DEBUG=false \
    APP_VERSION=${APP_VERSION} \
    LOG_CHANNEL=stderr \
    SERVER_HOST=0.0.0.0 \
    SERVER_PORT=8000

# ca-certificates: Google sign-in and Sentry over HTTPS. Unprivileged user;
# only storage/ is writable.
RUN apk add --no-cache ca-certificates \
    && addgroup -S -g 1001 app \
    && adduser -S -u 1001 -G app -H -s /sbin/nologin app

COPY --from=binary /out/app ./app
COPY --from=assets /app/public ./public
COPY --chown=app:app storage ./storage

USER app
EXPOSE 8000

# /up answers once the server has started (Reverb answers on its own /up).
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --start-interval=2s --retries=3 \
    CMD wget -q -O /dev/null "http://127.0.0.1:${SERVER_PORT}/up" || exit 1

CMD ["./app"]
