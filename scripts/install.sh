#!/usr/bin/env bash
# InnoSchool Einsatzplanung – Installation auf einem Ubuntu- oder Debian-Server
#
#   git clone https://github.com/ertlejulius-ux/innoschool.git /opt/innoschool
#   sudo bash /opt/innoschool/scripts/install.sh
#
# Fragt nach Domain, Admin-Zugang und (optional) Mailversand, installiert Docker, startet die App mit HTTPS,
# richtet tägliche Backups ein und speichert den Admin-Zugang in /opt/innoschool/ZUGANG.txt.
set -euo pipefail
cd "$(dirname "$0")/.."
ORDNER=$(pwd)

[ "$(id -u)" -eq 0 ] || { echo "Bitte mit sudo ausführen:  sudo bash scripts/install.sh" >&2; exit 1; }
frage()  { local a; read -r -p "$1${2:+ [$2]}: " a </dev/tty; echo "${a:-${2:-}}"; }
geheim() { local a; read -r -s -p "$1: " a </dev/tty; echo >&2; echo "$a"; }
jn()     { case "$(frage "$1 (j/n)" "$2")" in j|J|ja|Ja) return 0 ;; *) return 1 ;; esac; }
zufall() { openssl rand -base64 48 | tr -dc 'A-Za-z0-9' | cut -c1-"$1"; }
schritt() { echo; echo "▶ $*"; }

echo
echo "════════════════════════════════════════════"
echo "  InnoSchool Einsatzplanung – Installation"
echo "════════════════════════════════════════════"

if [ -f .env ]; then
  echo
  echo "Hier ist schon eine Installation (.env vorhanden)."
  echo "  • Update:          sudo bash scripts/update.sh"
  echo "  • Admin-Passwort:  sudo bash scripts/passwort.sh"
  echo "  • Ganz neu:        siehe README, Abschnitt „Alte Installation entfernen“"
  exit 1
fi

schritt "Ein paar Fragen (Enter übernimmt den Vorschlag in Klammern)"
DOMAIN=$(frage "Domain der App" "is-orga.at")
DOMAIN=${DOMAIN#https://}; DOMAIN=${DOMAIN#http://}; DOMAIN=${DOMAIN%%/*}
ADMIN_NAME=$(frage "Dein Name (Admin)" "Julius Ertle")
ADMIN_EMAIL=""
while ! [[ "$ADMIN_EMAIL" =~ ^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$ ]]; do ADMIN_EMAIL=$(frage "Deine E-Mail-Adresse (für die Anmeldung)"); done
echo "Admin-Passwort: leer lassen, dann erzeuge ich ein sicheres und zeige es am Ende an."
ADMIN_PW=$(geheim "Passwort (mind. 8 Zeichen, Eingabe unsichtbar)")
if [ -n "$ADMIN_PW" ]; then
  while [ "${#ADMIN_PW}" -lt 8 ]; do ADMIN_PW=$(geheim "Zu kurz. Passwort mit mind. 8 Zeichen"); done
  [ "$(geheim "Passwort wiederholen")" = "$ADMIN_PW" ] || { echo "Die Passwörter sind nicht gleich. Bitte nochmal starten." >&2; exit 1; }
else
  ADMIN_PW=$(zufall 16)
fi

SMTP_HOST=""; SMTP_PORT="587"; SMTP_BENUTZER=""; SMTP_PASSWORT=""; MAIL_ABSENDER=""
echo
echo "E-Mail-Versand (Erinnerungen per Mail). Geht auch später mit: sudo bash scripts/mail.sh"
if jn "Jetzt einrichten?" "n"; then
  MAIL_ABSENDER=$(frage "Absenderadresse" "einsatz@$DOMAIN")
  SMTP_HOST=$(frage "SMTP-Server (steht beim Mail-Anbieter, z. B. mx2f00.netcup.net)")
  SMTP_PORT=$(frage "SMTP-Port (587 oder 465)" "587")
  SMTP_BENUTZER=$(frage "SMTP-Benutzer" "$MAIL_ABSENDER")
  SMTP_PASSWORT=$(geheim "SMTP-Passwort (unsichtbar)")
fi

schritt "Programme installieren (Docker, Git) …"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq >/dev/null
apt-get install -y -qq ca-certificates curl git openssl cron >/dev/null
command -v docker >/dev/null 2>&1 || curl -fsSL https://get.docker.com | sh >/dev/null
systemctl enable --now docker >/dev/null 2>&1 || true
systemctl enable --now cron >/dev/null 2>&1 || true

schritt "Domain prüfen …"
SERVER_IP=$(curl -4 -fsS --max-time 10 https://ifconfig.me 2>/dev/null || true)
DNS_IP=$(curl -4 -fsS --max-time 8 -H 'accept: application/dns-json' "https://cloudflare-dns.com/dns-query?name=$DOMAIN&type=A" 2>/dev/null | grep -o '"data":"[0-9.]*"' | head -n1 | cut -d'"' -f4 || true)
if [ -n "$SERVER_IP" ] && [ "$SERVER_IP" != "$DNS_IP" ]; then
  echo "  Achtung: $DOMAIN zeigt auf '${DNS_IP:-nichts}', dieser Server hat $SERVER_IP."
  echo "  Beim Domain-Anbieter einen A-Eintrag  @ → $SERVER_IP  setzen, sonst klappt HTTPS nicht."
  jn "  Trotzdem weiter?" "n" || exit 1
else
  echo "  OK: $DOMAIN → $SERVER_IP"
fi

schritt "Einstellungen speichern …"
umask 077
cat > .env <<EOF
APP_URL=https://$DOMAIN
DOMAIN=$DOMAIN
HTTP_PORT=8090
ADMIN_EMAIL=$ADMIN_EMAIL
MAIL_ABSENDER=$MAIL_ABSENDER
MAIL_NAME=InnoSchool
SMTP_HOST=$SMTP_HOST
SMTP_PORT=$SMTP_PORT
SMTP_BENUTZER=$SMTP_BENUTZER
SMTP_PASSWORT=$SMTP_PASSWORT
PB_ENCRYPTION_KEY=$(zufall 32)
PUSH_SCHLUESSEL=$(zufall 32)
EOF
umask 022

schritt "App bauen (beim ersten Mal 1–3 Minuten) …"
COMPOSE="docker compose -f docker-compose.yml -f compose.https.yml"
$COMPOSE build
# Schlüssel für Handy-Mitteilungen einmalig erzeugen
$COMPOSE run --rm -T --no-deps push node schluessel.js | tr -d "\r" >> .env

schritt "App starten …"
command -v ufw >/dev/null 2>&1 && { ufw allow 22/tcp >/dev/null; ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null; } || true
$COMPOSE up -d
LAEUFT=nein
for _ in $(seq 1 60); do
  if $COMPOSE exec -T innoschool /bin/sh /pb/healthcheck.sh >/dev/null 2>&1; then LAEUFT=ja; break; fi
  sleep 2
done
[ "$LAEUFT" = ja ] || { echo "  Die App startet nicht. Details:  docker compose logs --tail 40"; exit 1; }

schritt "Admin-Zugang anlegen …"
$COMPOSE exec -T innoschool /pb/pb.sh admin "$ADMIN_EMAIL" "$ADMIN_PW" "$ADMIN_NAME"
# Gleicher Zugang für die technische Datenbank-Verwaltung (https://DOMAIN/_/)
$COMPOSE exec -T innoschool /pb/pb.sh superuser upsert "$ADMIN_EMAIL" "$ADMIN_PW" >/dev/null || echo "  Hinweis: Datenbank-Verwaltung nicht angelegt (für die App nicht nötig)."

umask 077
cat > ZUGANG.txt <<EOF
InnoSchool Einsatzplanung – Zugang (vertraulich)
Erstellt: $(date '+%d.%m.%Y %H:%M')

App:        https://$DOMAIN
            → „Koordination/Admin: mit Passwort anmelden“
E-Mail:     $ADMIN_EMAIL
Passwort:   $ADMIN_PW

Datenbank-Verwaltung (nur Technik): https://$DOMAIN/_/  (gleiche Daten)

Passwort ändern:  in der App unter Mehr → Einstellungen
Passwort vergessen:  sudo bash $ORDNER/scripts/passwort.sh
EOF
umask 022

schritt "Tägliches Backup um 02:00 einrichten …"
mkdir -p backups
CRON_ALT=$(crontab -l 2>/dev/null | grep -v 'innoschool' || true)
printf '%s\n%s\n' "$CRON_ALT" "0 2 * * * cd $ORDNER && sh scripts/backup.sh >> $ORDNER/backups/backup.log 2>&1 # innoschool" | crontab - || echo "  Hinweis: Backup konnte nicht eingerichtet werden."

cat <<EOF

════════════════════════════════════════════
  ✅ Fertig!
════════════════════════════════════════════

  1. Öffne  https://$DOMAIN
     (beim allerersten Aufruf holt die App das HTTPS-Zertifikat, das dauert 10–30 Sekunden)
  2. Tippe auf „Koordination/Admin: mit Passwort anmelden“

       E-Mail:    $ADMIN_EMAIL
       Passwort:  $ADMIN_PW

     Steht auch in:  $ORDNER/ZUGANG.txt   (anzeigen: sudo cat $ORDNER/ZUGANG.txt)

  3. In der App: Mehr → Einstellungen → Automatik → „Nummer für Koordination anschreiben“ eintragen,
     dann unter Team Florian und Elena anlegen und ihnen ihren Link per WhatsApp schicken.

  Update:            sudo bash $ORDNER/scripts/update.sh
  Passwort neu:      sudo bash $ORDNER/scripts/passwort.sh
  Mail einrichten:   sudo bash $ORDNER/scripts/mail.sh
EOF
