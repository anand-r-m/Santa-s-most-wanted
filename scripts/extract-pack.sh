#!/usr/bin/env bash
# Usage: scripts/extract-pack.sh <slug>  -> third_party/raw/<slug>/ (whitelisted extensions only)
set -euo pipefail
SLUG="$1"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DIR="$ROOT/third_party/raw/$SLUG"
[ -e "$DIR" ] && { echo "$DIR exists"; exit 1; }
mkdir -p "$DIR"
unzip -q "$ROOT/third_party/raw/$SLUG.zip" '*.glb' '*.gltf' '*.bin' '*.fbx' '*.obj' '*.mtl' '*.png' '*.ogg' '*.wav' '*.mp3' '*.txt' -d "$DIR" || true
echo "== license files in $SLUG"
find "$DIR" -iname '*licen*' -o -iname 'readme*' | head
