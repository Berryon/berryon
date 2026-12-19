#!/bin/sh
# Local quick start. Never source user input or print credentials.
set -eu
cd "$(dirname "$0")/.."
case "$#:${1:-}" in
  0:|1:--init-only) ;;
  *) echo "Usage: sh scripts/setup-selfhost.sh [--init-only]" >&2; exit 2 ;;
esac

fail() {
  printf '%s\n' "$*" >&2
  exit 1
}

random_hex() {
  value=$(od -An -N32 -tx1 -v /dev/urandom | tr -d '[:space:]')
  [ "${#value}" = 64 ] || fail "Could not generate a 32-byte secret."
  printf '%s' "$value"
}

config=.env.selfhost
if [ -L "$config" ]; then
  fail "Refusing to use a symlink at $config."
elif [ ! -e "$config" ]; then
  umask 077
  tmp=$(mktemp .env.selfhost.tmp.XXXXXX)
  trap 'rm -f "$tmp"' EXIT
  trap 'exit 1' INT TERM HUP
  auth=$(random_hex)
  byok=$(random_hex)
  db=$(random_hex)
  storage=$(random_hex)
  # Keep the DB password and connection URL in sync.
  AUTH="$auth" BYOK="$byok" DB="$db" STORAGE="$storage" awk '
    { gsub("replace-with-a-random-32-character-minimum-secret", ENVIRON["AUTH"])
      gsub("replace-with-a-separate-32-character-byok-secret", ENVIRON["BYOK"])
      gsub("replace-with-strong-postgres-password", ENVIRON["DB"])
      gsub("replace-with-strong-s3-secret-key", ENVIRON["STORAGE"])
      print }
  ' .env.selfhost.example > "$tmp"
  # An atomic link cannot overwrite a concurrent initialization.
  ln "$tmp" "$config" || fail "Cannot create $config. Check the directory and permissions."
  rm -f "$tmp"
  trap - EXIT INT TERM HUP
  echo "Created $config. Keep it private and back it up with your data."
else
  [ -f "$config" ] && [ -r "$config" ] || fail "Cannot read $config."
  echo "Using existing $config without changing it."
fi

if grep -Eq '^[A-Za-z_]+=.*(replace-with-|\$\(openssl )' "$config"; then
  fail "Replace placeholders in $config with actual random values. See docs/self-hosting.md."
fi
if grep -Eq '^OPENAI_BASE_URL=https://api[.]deepseek[.]com/?[[:space:]]*$' "$config"; then
  echo "Check $config before using an OpenAI key. OPENAI_BASE_URL points to DeepSeek. For OpenAI, set OPENAI_BASE_URL=https://api.openai.com/v1 and OPENAI_MODEL=gpt-4o." >&2
fi
[ "${1:-}" = --init-only ] && exit 0

# Host shell variables (especially DATABASE_URL and provider keys) normally
# override --env-file. Only use the settings of this installation.
unset DEEPSEEK_API_KEY DEEPSEEK_BASE_URL DEEPSEEK_MODEL BERRYON_MINIO_PORT
while IFS='=' read -r key rest; do
  case "$key" in
    ''|*[!A-Z0-9_]*) continue ;;
    *) unset "$key" ;;
  esac
done < .env.selfhost.example

compose() {
  docker compose -f docker-compose.selfhost.yml --env-file "$config" "$@"
}

docker compose version >/dev/null 2>&1 || fail "Install Docker with Compose v2.20+ first."
docker info >/dev/null 2>&1 || fail "Start Docker, then run this command again."
compose config --quiet
echo "Starting Berryon. The first build downloads dependencies and may take several minutes."
compose up --build --detach --wait --wait-timeout 180 || {
  compose ps --all
  fail "Startup failed. See docs/self-hosting.md for port conflicts, logs and retry steps."
}
echo "Open http://localhost:$(compose port web 8080 | awk -F: 'END {print $NF}')"
if grep -Eq '^SELF_HOST_LOCAL_LOGIN=false[[:space:]]*$' "$config"; then
  echo "Sign in with an email code. See docs/self-hosting.md."
else
  echo "You are signed in automatically on this computer."
fi
