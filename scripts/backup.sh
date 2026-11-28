#!/bin/sh
# Sicherung der InnoSchool-Daten (Datenbank, Dateien, Einstellungen).
# Aufruf aus dem Projektordner:  sh scripts/backup.sh
# Für tägliche Sicherung um 02:00 per cron:  0 2 * * * cd /opt/innoschool && sh scripts/backup.sh >> backups/backup.log 2>&1
#
# Optional: verschlüsselte Kopie außer Haus mit restic. Dafür vorher setzen:
#   RESTIC_REPOSITORY=…  RESTIC_PASSWORD=…  (z. B. in /etc/environment oder im cron-Eintrag)
set -eu
cd "$(dirname "$0")/.."

ZIEL="${BACKUP_DIR:-./backups}"
BEHALTEN="${BACKUP_BEHALTEN:-14}"
STEMPEL=$(date +%Y-%m-%d_%H%M)
DATEI="$ZIEL/innoschool_$STEMPEL.tar.gz"
mkdir -p "$ZIEL"

# Für eine garantiert konsistente Datenbank wird der Dienst kurz (wenige Sekunden) angehalten.
docker compose stop innoschool >/dev/null
trap 'docker compose start innoschool >/dev/null' EXIT
if [ -f .env ]; then tar -czf "$DATEI" pb_data .env; else tar -czf "$DATEI" pb_data; fi
docker compose start innoschool >/dev/null
trap - EXIT
chmod 600 "$DATEI"
echo "$(date '+%d.%m.%Y %H:%M') Sicherung erstellt: $DATEI ($(du -h "$DATEI" | cut -f1))"

# Alte lokale Sicherungen löschen
ls -1t "$ZIEL"/innoschool_*.tar.gz 2>/dev/null | tail -n +"$((BEHALTEN + 1))" | while read -r alt; do rm -f -- "$alt"; done

# Außer Haus (optional)
if [ -n "${RESTIC_REPOSITORY:-}" ]; then
  restic backup "$DATEI" --tag innoschool
  restic forget --tag innoschool --keep-daily 7 --keep-weekly 4 --keep-monthly 6 --prune
fi
