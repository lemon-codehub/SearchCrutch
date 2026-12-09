#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
DIST_DIR="$ROOT_DIR/dist"

cd "$ROOT_DIR"
pnpm run zip:all

rm -rf "$DIST_DIR"
mkdir -p "$DIST_DIR/quickSearch" "$DIST_DIR/quickSearch-firefox"

cp -r "$ROOT_DIR/.output/chrome-mv3/"* "$DIST_DIR/quickSearch/"
cp "$ROOT_DIR/LICENSE" "$DIST_DIR/quickSearch/LICENSE"

cp -r "$ROOT_DIR/.output/firefox-mv3/"* "$DIST_DIR/quickSearch-firefox/"
cp "$ROOT_DIR/LICENSE" "$DIST_DIR/quickSearch-firefox/LICENSE"

(cd "$DIST_DIR" && zip -rq quickSearch.zip quickSearch/)
(cd "$DIST_DIR/quickSearch-firefox" && zip -rq "$DIST_DIR/quickSearch-firefox.zip" .)
