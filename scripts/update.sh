#!/usr/bin/env bash
# InnoSchool Einsatzplanung – Update auf dem Server
#
# Aufruf auf dem Server:   cd /opt/innoschool && sudo bash scripts/update.sh
#
# Sichert zuerst die Daten, holt den neuesten Stand von GitHub, baut die App neu und startet sie.
# Die Daten (Ordner pb_data) bleiben dabei erhalten.
set -euo pipefail
cd "$(dirname "$0")/.."

[ "$(id -u)" -eq 0 ] || { echo "Bitte mit sudo ausführen." >&2; exit 1; }
[ -f .env ] || { echo "Keine .env gefunden – ist das der richtige Ordner?" >&2; exit 1; }

DOMAIN=$(grep -E '^DOMAIN=' .env | cut -d= -f2- || true)
TUNNEL=$(grep -E '^CLOUDFLARE_TUNNEL_TOKEN=' .env | cut -d= -f2- || true)
DATEIEN="-f docker-compose.yml"
if [ -n "$DOMAIN" ]; then DATEIEN="$DATEIEN -f compose.https.yml"
elif [ -n "$TUNNEL" ]; then DATEIEN="$DATEIEN -f compose.tunnel.yml"; fi

echo "1/4 Sicherung der Daten …"
sh scripts/backup.sh || echo "Hinweis: Die Sicherung ist fehlgeschlagen. Abbrechen mit Strg+C, sonst geht es in 5 Sekunden weiter."
sleep 5

echo "2/4 Neuesten Stand von GitHub holen …"
git pull --ff-only

echo "3/4 App neu bauen und starten …"
# shellcheck disable=SC2086
docker compose $DATEIEN up -d --build

echo "4/4 Warte, bis die App läuft …"
LAEUFT=nein
for _ in $(seq 1 60); do
  if docker compose exec -T innoschool /bin/sh /pb/healthcheck.sh >/dev/null 2>&1; then LAEUFT=ja; break; fi
  sleep 2
done
if [ "$LAEUFT" = ja ]; then
  echo "Fertig: Die App läuft mit dem neuesten Stand."
else
  echo "Hinweis: Die App meldet sich noch nicht. Details: docker compose logs --tail 50 | grep -v pbinstall"
fi
