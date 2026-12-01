#!/usr/bin/env bash
# E-Mail-Versand einrichten oder ändern:  sudo bash scripts/mail.sh
set -euo pipefail
cd "$(dirname "$0")/.."
. scripts/gemeinsam.sh

DOMAIN=$(wert DOMAIN)
echo "Die Daten findest du beim Mail-Anbieter (z. B. netcup: Webhosting/Mail → E-Mail-Konto → „Server-Einstellungen“)."
ABS=$(frage "Absenderadresse" "$(wert MAIL_ABSENDER || true)")
[ -n "$ABS" ] || ABS="einsatz@$DOMAIN"
HOST=$(frage "SMTP-Server" "$(wert SMTP_HOST)")
PORT=$(frage "SMTP-Port (587 oder 465)" "$(wert SMTP_PORT)")
BEN=$(frage "SMTP-Benutzer" "${ABS}")
PW=$(geheim "SMTP-Passwort (unsichtbar)")
setze MAIL_ABSENDER "$ABS"; setze SMTP_HOST "$HOST"; setze SMTP_PORT "${PORT:-587}"; setze SMTP_BENUTZER "$BEN"; setze SMTP_PASSWORT "$PW"
$COMPOSE up -d --force-recreate innoschool >/dev/null
warten && echo "✅ Mailversand eingerichtet. Test: In der App unter Nachrichten eine Nachricht an alle schicken (kommt innerhalb einer Minute)."
