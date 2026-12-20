#!/usr/bin/env bash
# Usage: scripts/fetch-kenney.sh <slug>  -> third_party/raw/<slug>.zip
set -euo pipefail
SLUG="$1"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
mkdir -p "$ROOT/third_party/raw"
JAR="$(mktemp)"
ID=$(printf 'assets/%s' "$SLUG" | xxd -p | tr -d '\n')
curl -s -c "$JAR" -A "Mozilla/5.0" -o /dev/null "https://kenney.nl/assets/$SLUG"
URL=$(curl -s -b "$JAR" -A "Mozilla/5.0" -H "Referer: https://kenney.nl/assets/$SLUG" "https://kenney.nl/download-link/$ID" | python3 -I -c 'import sys,json;print(json.load(sys.stdin)["url"])')
curl -sL -b "$JAR" -A "Mozilla/5.0" -o "$ROOT/third_party/raw/$SLUG.zip" "$URL"
rm -f "$JAR"
echo "$SLUG: $(du -h "$ROOT/third_party/raw/$SLUG.zip" | cut -f1)"
