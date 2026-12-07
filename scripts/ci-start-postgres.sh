#!/usr/bin/env bash
# Starts the pinned PostgreSQL container used by CI checks.
# The image digest is pinned so a moved `postgres:16` tag cannot change CI behavior.
set -euo pipefail

container="${CONTAINER_NAME:?CONTAINER_NAME is required}"
database="${POSTGRES_DB:-berryon_test}"
port="${POSTGRES_PORT:-5432}"
image="postgres:16@sha256:933463a6c8eba2b9f5cd414138738cd8d5519cd2c471214c222652f547a66a32"

# A cancelled job can leave its container behind on a persistent Docker daemon.
# Only collect a previous attempt once GitHub confirms it has finished.
if [[ -n "${GITHUB_REPOSITORY:-}" && -n "${GH_TOKEN:-}" ]]; then
  candidates=$(docker ps -a --filter 'name=berryon-test-postgres-' --format '{{.Names}}')
  while read -r candidate; do
    [[ "$candidate" =~ ^berryon-test-postgres-([0-9]+)-([0-9]+)$ ]] || continue
    attempt_path="repos/$GITHUB_REPOSITORY/actions/runs/${BASH_REMATCH[1]}/attempts/${BASH_REMATCH[2]}"
    if status=$(gh api "$attempt_path" --jq .status) && [[ "$status" == completed ]]; then
      docker rm -f "$candidate" || echo "Could not remove completed attempt $candidate" >&2
    fi
  done <<< "$candidates"
fi

if [[ "$port" == auto ]]; then
  : "${GITHUB_ENV:?Automatic PostgreSQL ports require GITHUB_ENV}"
  port=""
fi

docker run --rm --detach --name "$container" \
  --tmpfs /var/lib/postgresql/data:rw,noexec,nosuid,size=1024m \
  --env POSTGRES_USER=postgres \
  --env POSTGRES_PASSWORD=postgres \
  --env POSTGRES_DB="$database" \
  --publish "127.0.0.1:${port}:5432" \
  "$image" \
  -c fsync=off \
  -c synchronous_commit=off \
  -c full_page_writes=off \
  -c checkpoint_timeout=1h \
  -c max_wal_size=2GB \
  -c shared_buffers=256MB \
  -c max_connections=200 \
  -c log_min_messages=ERROR

if [[ -z "$port" ]]; then
  binding=$(docker port "$container" 5432/tcp)
  port=${binding##*:}
  url="postgresql://postgres:postgres@127.0.0.1:$port/$database"
  printf 'DATABASE_URL=%s\nTEST_DATABASE_URL=%s\n' "$url" "$url" >> "$GITHUB_ENV"
fi

for attempt in {1..150}; do
  if docker exec "$container" pg_isready --username postgres >/dev/null 2>&1; then
    echo "PostgreSQL is ready on 127.0.0.1:${port}."
    exit 0
  fi
  sleep 0.2
done

echo "PostgreSQL container did not become ready within 30 seconds." >&2
docker rm -f "$container" >/dev/null 2>&1 || true
exit 1
