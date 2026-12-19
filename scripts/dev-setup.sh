#!/bin/sh
set -eu

cd "$(dirname "$0")/.."

for app in api web; do
  if [ ! -f "apps/$app/.env" ]; then
    cp "apps/$app/.env.example" "apps/$app/.env"
    echo "Created apps/$app/.env from the example."
  fi
done

if ! docker info >/dev/null 2>&1; then
  echo "Docker is not running. Start Docker Desktop, then rerun: pnpm dev:setup" >&2
  exit 1
fi

docker compose -f docker-compose.yml up -d --wait db
corepack pnpm@12.5.1 db:migrate

echo ""
echo "Ready. Run: pnpm dev"
