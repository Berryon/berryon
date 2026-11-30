#!/usr/bin/env bash
# Starts the pinned PostgreSQL container used by CI checks.
# The image digest is pinned so a moved `postgres:16` tag cannot change CI behavior.
set -euo pipefail

container="${CONTAINER_NAME:?CONTAINER_NAME is required}"
database="${POSTGRES_DB:-berryon_test}"
port="${POSTGRES_PORT:-5432}"
image="postgres:16@sha256:933463a6c8eba2b9f5cd414138738cd8d5519cd2c471214c222652f547a66a32"

docker rm -f "$container" >/dev/null 2>&1 || true

docker run --rm --detach --name "$container" \
  --env POSTGRES_USER=postgres \
  --env POSTGRES_PASSWORD=postgres \
  --env POSTGRES_DB="$database" \
  --publish "127.0.0.1:${port}:5432" \
  "$image"

for attempt in {1..30}; do
  if docker exec "$container" pg_isready --username postgres >/dev/null 2>&1; then
    echo "PostgreSQL is ready on 127.0.0.1:${port}."
    exit 0
  fi
  sleep 1
done

echo "PostgreSQL container did not become ready within 30 seconds." >&2
docker rm -f "$container" >/dev/null 2>&1 || true
exit 1
