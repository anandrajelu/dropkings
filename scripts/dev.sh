#!/usr/bin/env bash
#
# One-shot local bootstrap for DropKings.
#
# Brings up Postgres, waits until it is healthy, applies migrations, optionally
# seeds sample data, then starts the Next.js dev server (hot-reload watcher).
#
# Usage:
#   npm run dev:local            # up + migrate + dev (keeps existing data)
#   npm run dev:local -- --seed  # also reset + load sample leagues
#   npm run dev:local -- --fresh # wipe the DB volume, migrate, seed, then dev
#   npm run dev:local -- --no-dev # do everything except start the dev server
#
set -euo pipefail

# Always run from the repo root (this script lives in ./scripts).
cd "$(dirname "$0")/.."

SEED=false
FRESH=false
RUN_DEV=true

for arg in "$@"; do
  case "$arg" in
    --seed) SEED=true ;;
    --fresh) FRESH=true; SEED=true ;;
    --no-dev) RUN_DEV=false ;;
    *) echo "Unknown option: $arg" >&2; exit 1 ;;
  esac
done

log() { printf '\033[36m▸ %s\033[0m\n' "$1"; }

# 1. Ensure an env file exists so the app / migrations can read DATABASE_URL.
if [[ ! -f .env.local ]]; then
  log "No .env.local found — creating one from .env.example"
  cp .env.example .env.local
  echo "  Fill in ORGANIZER_EMAIL, ORGANIZER_PASSWORD_HASH and SESSION_SECRET"
  echo "  (run: npm run hash:password -- \"your-password\") before logging in."
fi

# 2. (Optional) tear down the volume for a truly clean database.
if [[ "$FRESH" == true ]]; then
  log "Wiping local Postgres volume (--fresh)"
  docker compose down -v
fi

# 3. Start Postgres in the background.
log "Starting Postgres (docker compose up -d)"
docker compose up -d

# 4. Wait for the container healthcheck to report healthy.
log "Waiting for Postgres to be ready"
for i in $(seq 1 60); do
  status=$(docker inspect -f '{{.State.Health.Status}}' dropkings-db 2>/dev/null || echo "starting")
  if [[ "$status" == "healthy" ]]; then
    echo "  Postgres is healthy."
    break
  fi
  if [[ "$i" == 60 ]]; then
    echo "  Timed out waiting for Postgres to become healthy." >&2
    exit 1
  fi
  sleep 1
done

# 5. Apply migrations (idempotent).
log "Applying migrations (npm run db:migrate)"
npm run db:migrate

# 6. Seed sample data on request.
if [[ "$SEED" == true ]]; then
  log "Seeding sample leagues (npm run db:seed)"
  npm run db:seed
fi

# 7. Hand off to the Next.js dev server (the live-reload watcher).
if [[ "$RUN_DEV" == true ]]; then
  log "Starting Next.js dev server → http://localhost:3000"
  exec npm run dev
else
  log "Setup complete. Run 'npm run dev' to start the watcher."
fi
