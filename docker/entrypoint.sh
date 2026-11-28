#!/bin/sh
# Startet PocketBase.
#  - DOMAIN gesetzt  → PocketBase holt selbst ein Let's-Encrypt-Zertifikat (Ports 80/443)
#  - DOMAIN leer     → HTTP auf Port 8090 (lokales Netz, Tunnel oder eigener Reverse-Proxy)
set -e

ARGS="--dir=/pb/pb_data --hooksDir=/pb/pb_hooks --migrationsDir=/pb/pb_migrations --publicDir=/pb/pb_public"

# Einstellungen (z. B. SMTP-Passwort) verschlüsselt speichern, wenn ein 32-stelliger Schlüssel gesetzt ist
if [ -n "$PB_ENCRYPTION_KEY" ]; then
  ARGS="$ARGS --encryptionEnv=PB_ENCRYPTION_KEY"
fi

# CORS auf die eigene Adresse beschränken
if [ -n "$APP_URL" ]; then
  ARGS="$ARGS --origins=$APP_URL"
fi

if [ -n "$DOMAIN" ]; then
  exec /pb/pocketbase serve "$DOMAIN" $ARGS
else
  exec /pb/pocketbase serve --http=0.0.0.0:8090 $ARGS
fi
