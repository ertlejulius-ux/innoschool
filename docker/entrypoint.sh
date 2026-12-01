#!/bin/sh
# Startet PocketBase.
#  - DOMAIN gesetzt → PocketBase holt selbst ein Let's-Encrypt-Zertifikat (Ports 80/443)
#  - DOMAIN leer    → HTTP auf Port 8090 (z. B. zum Ausprobieren)
set -e
ARGS="--dir=/pb/pb_data --hooksDir=/pb/pb_hooks --migrationsDir=/pb/pb_migrations --publicDir=/pb/pb_public"
[ -n "$PB_ENCRYPTION_KEY" ] && ARGS="$ARGS --encryptionEnv=PB_ENCRYPTION_KEY"
[ -n "$APP_URL" ] && ARGS="$ARGS --origins=$APP_URL"
if [ -n "$DOMAIN" ]; then exec /pb/pocketbase serve "$DOMAIN" $ARGS
else exec /pb/pocketbase serve --http=0.0.0.0:8090 $ARGS; fi
