#!/bin/sh
# Sicherung von Datenbank, Dateien und Einstellungen nach ./backups (die letzten 14 bleiben).
# Läuft automatisch täglich um 02:00. Manuell:  sudo sh scripts/backup.sh
set -eu
cd "$(dirname "$0")/.."
ZIEL="${BACKUP_DIR:-./backups}"; BEHALTEN="${BACKUP_BEHALTEN:-14}"
DATEI="$ZIEL/innoschool_$(date +%Y-%m-%d_%H%M).tar.gz"
mkdir -p "$ZIEL"
# Für eine garantiert stimmige Datenbank wird die App wenige Sekunden angehalten
docker stop innoschool >/dev/null 2>&1 || true
trap 'docker start innoschool >/dev/null 2>&1 || true' EXIT
tar -czf "$DATEI" pb_data .env $( [ -f ZUGANG.txt ] && echo ZUGANG.txt )
docker start innoschool >/dev/null 2>&1 || true
trap - EXIT
chmod 600 "$DATEI"
echo "$(date '+%d.%m.%Y %H:%M') Sicherung: $DATEI ($(du -h "$DATEI" | cut -f1))"
ls -1t "$ZIEL"/innoschool_*.tar.gz 2>/dev/null | tail -n +"$((BEHALTEN + 1))" | while read -r alt; do rm -f -- "$alt"; done
