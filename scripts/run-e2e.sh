#!/usr/bin/env bash
# End-to-end test of the safety, Vehicle Guard and tax routes against an in-memory Firestore.
# Needs only Node 22+. Usage: bash scripts/run-e2e.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TMP="$(mktemp -d)"
mkdir -p "$TMP/node_modules/firebase-admin" "$TMP/test"
cp "$ROOT"/tests/e2e/fake-firebase-admin/* "$TMP/node_modules/firebase-admin/"
cp -r "$ROOT/server" "$ROOT/shared" "$TMP/"
cp "$ROOT/tests/e2e/e2e.ts" "$TMP/test/"
cd "$TMP" && node --experimental-strip-types --no-warnings test/e2e.ts
rm -rf "$TMP"
