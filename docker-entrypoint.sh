#!/bin/sh
set -e

echo "Applying database migrations..."
node node_modules/prisma/build/index.js migrate deploy

if [ "${SEED_DEMO_DATA:-false}" = "true" ]; then
  echo "Loading demo data..."
  node dist/seed.js
fi

exec node dist/main.js
