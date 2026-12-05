#!/usr/bin/env bash
# Neuen Stand von GitHub holen und App neu starten (Daten bleiben erhalten):  sudo bash scripts/update.sh
set -euo pipefail
cd "$(dirname "$0")/.."
. scripts/gemeinsam.sh

# In geschweiften Klammern: Bash liest alles vorab ein, auch wenn git pull dieses Skript gerade ändert
{
echo "1/4 Sicherung …";        sh scripts/backup.sh || { echo "Sicherung fehlgeschlagen – Abbruch."; exit 1; }
echo "2/4 Neuester Stand …";   git pull --ff-only
echo "3/4 Bauen und starten …"; $COMPOSE up -d --build
echo "4/4 Warten …";           warten
echo "✅ Fertig – die App läuft mit dem neuesten Stand."
exit 0
}
