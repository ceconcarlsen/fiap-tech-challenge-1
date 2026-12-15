#!/bin/sh
set -e

echo "Applying database migrations..."
npx prisma migrate deploy

if [ "${SEED_DEMO_DATA:-false}" = "true" ]; then
  echo "Loading demo data..."
  node dist/seed.js
fi

exec node dist/main.js
