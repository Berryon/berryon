#!/bin/sh
set -eu

cd "$(dirname "$0")/.."

for app in api web; do
  if [ ! -f "apps/$app/.env" ]; then
    cp "apps/$app/.env.example" "apps/$app/.env"
    echo "Created apps/$app/.env from the example."
  fi
done

migrate() {
  corepack pnpm@12.5.1 --silent db:migrate
}

if migrate >/dev/null 2>&1; then
  echo "Database ready."
  exit 0
fi

if ! docker info >/dev/null 2>&1; then
  echo "PostgreSQL from apps/api/.env is unreachable and Docker is not running." >&2
  echo "Start Docker Desktop (or your own PostgreSQL), then rerun: pnpm dev" >&2
  exit 1
fi

echo "Starting PostgreSQL in Docker..."
docker compose -f docker-compose.yml up -d --wait db
if ! output=$(migrate 2>&1); then
  echo "$output" >&2
  echo "Database migrations failed." >&2
  exit 1
fi
echo "Database ready."
