#!/usr/bin/env bash
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
du -sh "$ROOT"/public/assets/* "$ROOT/public/assets"
find "$ROOT/public/assets" -type f | sed 's|.*/public/assets/||;s|/.*||' | sort | uniq -c
