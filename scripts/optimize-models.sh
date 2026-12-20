#!/usr/bin/env bash
# Usage: scripts/optimize-models.sh <in.glb|in.gltf> <out.glb> [characters]
# Keeps material names, no palette/join/instance/simplify; quantize unless "characters".
set -euo pipefail
IN="$1"; OUT="$2"; MODE="${3:-}"
mkdir -p "$(dirname "$OUT")"
TMP="$(mktemp --suffix=.glb)"
case "$IN" in
  *.gltf) npx --no-install gltf-transform copy "$IN" "$TMP" >/dev/null; SRC="$TMP";;
  *) SRC="$IN";;
esac
COMP=quantize; [ "$MODE" = characters ] && COMP=false
npx --no-install gltf-transform optimize "$SRC" "$OUT" --compress "$COMP" --texture-compress false --texture-size 512 \
  --simplify false --palette false --join false --instance false --flatten false >/dev/null
rm -f "$TMP"
