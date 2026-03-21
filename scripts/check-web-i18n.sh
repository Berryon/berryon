#!/usr/bin/env bash

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WEB_DIR="$ROOT_DIR/apps/web"
SRC_DIR="$WEB_DIR/src"
LOCALES_DIR="$SRC_DIR/locales"

if ! command -v rg >/dev/null 2>&1; then
  echo "rg is required for i18n checks" >&2
  exit 1
fi

if [[ ! -d "$LOCALES_DIR/en" || ! -d "$LOCALES_DIR/zh-CN" ]]; then
  echo "Missing locale directories under $LOCALES_DIR" >&2
  exit 1
fi

echo "Checking frontend i18n baseline..."

non_locale_han_matches="$(rg -n '"[^"]*[\p{Han}][^"]*"' "$SRC_DIR" \
  -g '!**/*.test.*' \
  -g '!**/locales/**' \
  -g '!**/storyboard-table-component.tsx' || true)"

if [[ -n "$non_locale_han_matches" ]]; then
  echo
  echo "Found hardcoded Chinese strings outside locale files:"
  echo "$non_locale_han_matches"
  exit 1
fi

echo "No hardcoded Chinese UI strings found outside locale files."
