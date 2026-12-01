#!/usr/bin/env bash
# Sicherung zurückspielen:  sudo bash scripts/restore.sh backups/innoschool_DATUM.tar.gz
set -euo pipefail
cd "$(dirname "$0")/.."
[ "$(id -u)" -eq 0 ] || { echo "Bitte mit sudo ausführen." >&2; exit 1; }
DATEI="${1:-}"; [ -f "$DATEI" ] || { echo "Aufruf: sudo bash scripts/restore.sh backups/innoschool_….tar.gz"; ls -1t backups/*.tar.gz 2>/dev/null | head -5; exit 1; }
read -r -p "Aktuelle Daten werden durch die Sicherung ersetzt. Weiter? (j/n) " a </dev/tty; [ "$a" = j ] || exit 1
docker stop innoschool >/dev/null 2>&1 || true
mv pb_data "pb_data.vor-restore.$(date +%s)"
tar -xzf "$DATEI"
. scripts/gemeinsam.sh
$COMPOSE up -d
warten && echo "✅ Sicherung zurückgespielt."
