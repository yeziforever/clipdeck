#!/bin/sh
set -e

if [ -n "$DATABASE_URL" ]; then
  echo "[ClipDeck] Syncing database schema..."
  npx drizzle-kit push --force || echo "[ClipDeck] Schema push warning (continuing startup)"
fi

echo "[ClipDeck] Starting production server on 0.0.0.0:${PORT:-7860}..."
exec npx next start -H 0.0.0.0 -p "${PORT:-7860}"
