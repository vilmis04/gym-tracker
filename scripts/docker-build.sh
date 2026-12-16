#!/bin/sh
# Builds the production image locally (`npm run docker:build`), as Coolify
# does, tagged with the current commit as its version. Nothing secret goes
# into the build: settings come from the environment when the container
# runs (`docker run --env-file .env -p 8000:8000 gym-tracker`). Extra
# arguments go to `docker build`.
set -eu

exec docker build \
  --tag gym-tracker \
  --build-arg APP_VERSION="$(git rev-parse --short HEAD 2>/dev/null || true)" \
  "$@" \
  .
