#!/bin/sh
set -e

echo "[entrypoint] running migrations…"
node dist/db/migrate.js

if [ "$SEED_ON_BOOT" = "true" ]; then
  echo "[entrypoint] seeding…"
  node dist/db/seed.js
fi

echo "[entrypoint] starting server…"
exec node dist/index.js
