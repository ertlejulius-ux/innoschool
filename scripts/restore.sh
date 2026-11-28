#!/bin/sh
# Wiederherstellung aus einer Sicherung von scripts/backup.sh.
# Aufruf aus dem Projektordner:  sh scripts/restore.sh backups/innoschool_2026-12-01_0200.tar.gz
set -eu
cd "$(dirname "$0")/.."
DATEI="${1:-}"
if [ -z "$DATEI" ] || [ ! -f "$DATEI" ]; then
  echo "Bitte die Sicherungsdatei angeben, z. B.: sh scripts/restore.sh backups/innoschool_2026-12-01_0200.tar.gz" >&2
  exit 1
fi
printf "Aktuelle Daten werden durch %s ersetzt (die bisherigen bleiben als Kopie erhalten). Fortfahren? [j/N] " "$DATEI"
read -r antwort
[ "$antwort" = "j" ] || [ "$antwort" = "J" ] || { echo "Abgebrochen."; exit 1; }

docker compose down
if [ -d pb_data ]; then mv pb_data "pb_data.vor-wiederherstellung.$(date +%Y%m%d%H%M%S)"; fi
if [ -f .env ]; then cp .env ".env.vor-wiederherstellung.$(date +%Y%m%d%H%M%S)"; fi
tar -xzf "$DATEI"
docker compose up -d
echo "Wiederhergestellt. Bitte in der App prüfen, ob die letzten Termine vorhanden sind."
