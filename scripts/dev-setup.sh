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

s3_endpoint=$(sed -n 's/^[[:space:]]*S3_ENDPOINT=//p' apps/api/.env | tail -n 1 | tr -d '\r' | tr -d '"' | tr -d "'")
s3_endpoint=${s3_endpoint%/}
if [ -z "$s3_endpoint" ]; then
  s3_endpoint=http://127.0.0.1:9005
fi

s3_ready() {
  curl -fsS --max-time 2 "$s3_endpoint/health" >/dev/null 2>&1
}

db_ok=0
if migrate >/dev/null 2>&1; then
  db_ok=1
fi

s3_ok=0
if s3_ready; then
  s3_ok=1
fi

if [ "$db_ok" = 1 ] && [ "$s3_ok" = 1 ]; then
  echo "Development services ready."
  exit 0
fi

if ! docker info >/dev/null 2>&1; then
  echo "Local services from apps/api/.env are unreachable and Docker is not running." >&2
  echo "Start Docker Desktop (or your own PostgreSQL and S3 storage), then rerun: pnpm dev" >&2
  exit 1
fi

services=""
if [ "$db_ok" = 0 ]; then
  services="db"
fi
if [ "$s3_ok" = 0 ]; then
  services="${services:+$services }s3"
fi

echo "Starting $services in Docker..."
if ! output=$(docker compose -f docker-compose.yml up -d --wait $services 2>&1); then
  echo "$output" >&2
  echo "Docker services failed to start." >&2
  exit 1
fi

if [ "$db_ok" = 0 ]; then
  if ! output=$(migrate 2>&1); then
    echo "$output" >&2
    echo "Database migrations failed." >&2
    exit 1
  fi
fi

if ! s3_ready; then
  echo "Object storage did not become ready at $s3_endpoint." >&2
  exit 1
fi

echo "Development services ready."
