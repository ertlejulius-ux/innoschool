#!/usr/bin/env bash
# Admin-Passwort neu setzen (z. B. wenn vergessen):  sudo bash scripts/passwort.sh
set -euo pipefail
cd "$(dirname "$0")/.."
. scripts/gemeinsam.sh

EMAIL=$(frage "E-Mail-Adresse des Admins" "$(wert ADMIN_EMAIL)")
echo "Neues Passwort: leer lassen, dann erzeuge ich eines."
PW=$(geheim "Neues Passwort (mind. 8 Zeichen, unsichtbar)")
[ -n "$PW" ] || PW=$(zufall 16)
[ "${#PW}" -ge 8 ] || { echo "Zu kurz (mind. 8 Zeichen)." >&2; exit 1; }

$COMPOSE exec -T innoschool /pb/pb.sh admin "$EMAIL" "$PW"
$COMPOSE exec -T innoschool /pb/pb.sh superuser upsert "$EMAIL" "$PW" >/dev/null || true
setze ADMIN_EMAIL "$EMAIL"
DOMAIN=$(wert DOMAIN)
umask 077
cat > ZUGANG.txt <<EOT
InnoSchool Einsatzplanung – Zugang (vertraulich)
Geändert: $(date '+%d.%m.%Y %H:%M')

App:        https://$DOMAIN   → „Koordination/Admin: mit Passwort anmelden“
E-Mail:     $EMAIL
Passwort:   $PW
EOT
echo
echo "✅ Neues Passwort gesetzt."
echo "   E-Mail:    $EMAIL"
echo "   Passwort:  $PW"
echo "   (auch in $(pwd)/ZUGANG.txt)"
