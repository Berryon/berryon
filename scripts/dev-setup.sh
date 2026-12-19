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

s3_endpoint=http://127.0.0.1:9005
use_local_s3=$(node --env-file=apps/api/.env --input-type=module -e '
  import { usesLocalDevStorage } from "./apps/api/src/lib/dev-s3-defaults.ts";
  console.log(usesLocalDevStorage(process.env));
')

s3_ready() {
  [ "$use_local_s3" != true ] || NODE_USE_ENV_PROXY=0 node --input-type=module -e '
    try {
      const response = await fetch(process.argv[1], { signal: AbortSignal.timeout(2000) });
      const data = await response.json();
      if (!response.ok || data.service !== "rustfs-endpoint" || data.status !== "ok") process.exit(1);
    } catch { process.exit(1); }
  ' "$s3_endpoint/health"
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
