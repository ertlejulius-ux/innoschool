#!/usr/bin/env bash
# InnoSchool Einsatzplanung – Installation auf einem frischen Ubuntu- oder Debian-Server
#
# Aufruf auf dem Server (als root oder mit sudo):
#   curl -fsSL https://raw.githubusercontent.com/ertlejulius-ux/innoschool/main/scripts/install.sh | sudo bash
#
# Das Skript fragt nach Domain und Mailzugang, installiert Docker, lädt die App,
# startet sie mit automatischem HTTPS, richtet tägliche Backups ein und legt
# einen Zugang für die Server-Verwaltung an.
set -euo pipefail

REPO="https://github.com/ertlejulius-ux/innoschool.git"
ZIEL="/opt/innoschool"

if [ "$(id -u)" -ne 0 ]; then echo "Bitte mit sudo ausführen." >&2; exit 1; fi
frage() { local text="$1" std="${2:-}" a; read -r -p "$text${std:+ [$std]}: " a </dev/tty; echo "${a:-$std}"; }
geheim() { local text="$1" a; read -r -s -p "$text: " a </dev/tty; echo >&2; echo "$a"; }
zufall() { openssl rand -hex 32 | cut -c1-"$1"; }

echo
echo "=== InnoSchool Einsatzplanung – Installation ==="
echo

DOMAIN=$(frage "Domain, unter der die App laufen soll (z. B. einsatz.innoschool.at)")
DOMAIN=${DOMAIN#https://}; DOMAIN=${DOMAIN#http://}; DOMAIN=${DOMAIN%%/*}
[ -n "$DOMAIN" ] || { echo "Ohne Domain geht es nicht." >&2; exit 1; }

apt-get update -qq
apt-get install -y -qq ca-certificates curl git openssl cron >/dev/null

SERVER_IP=$(curl -4 -fsS --max-time 10 https://ifconfig.me 2>/dev/null || true)
DNS_IP=$(getent ahostsv4 "$DOMAIN" 2>/dev/null | awk '{print $1; exit}' || true)
# Ubuntu trägt den eigenen Servernamen intern als 127.x ein (Datei /etc/hosts). Das ist nicht die öffentliche
# Adresse; dann den öffentlichen DNS fragen (Cloudflare), sonst gäbe es einen Fehlalarm.
case "$DNS_IP" in 127.*) DNS_IP=$(curl -4 -fsS --max-time 8 -H 'accept: application/dns-json' "https://cloudflare-dns.com/dns-query?name=$DOMAIN&type=A" 2>/dev/null | grep -o '"data":"[0-9.]*"' | head -n1 | cut -d'"' -f4 || true) ;; esac
if [ -n "$SERVER_IP" ] && [ -n "$DNS_IP" ] && [ "$SERVER_IP" != "$DNS_IP" ]; then
  echo
  echo "Achtung: $DOMAIN zeigt auf '${DNS_IP:-nichts}', dieser Server hat die Adresse $SERVER_IP."
  echo "Bitte beim Domain-Anbieter einen A-Eintrag $DOMAIN → $SERVER_IP anlegen, sonst klappt das HTTPS-Zertifikat nicht."
  case "$(frage "Trotzdem fortfahren? (j/n)" n)" in j|J) ;; *) exit 1 ;; esac
fi

echo
echo "Mailversand (für Anmeldecodes und Einladungen). Leer lassen = später in der Verwaltung einrichten."
MAIL_ABSENDER=$(frage "Absenderadresse" "einsatz@${DOMAIN#*.}")
SMTP_HOST=$(frage "SMTP-Server (z. B. smtp.world4you.com, smtp-relay.brevo.com)" "")
SMTP_PORT="587"; SMTP_USER=""; SMTP_PASS=""; SMTP_TLS="false"
if [ -n "$SMTP_HOST" ]; then
  SMTP_PORT=$(frage "SMTP-Port (587 = STARTTLS, 465 = TLS)" "587")
  SMTP_USER=$(frage "SMTP-Benutzer" "$MAIL_ABSENDER")
  SMTP_PASS=$(geheim "SMTP-Passwort (Eingabe unsichtbar)")
  [ "$SMTP_PORT" = "465" ] && SMTP_TLS="true"
fi
ADMIN_EMAIL=$(frage "E-Mail für den Zugang zur Server-Verwaltung" "$MAIL_ABSENDER")

echo
echo "Installiere Docker (falls nötig) …"
if ! command -v docker >/dev/null 2>&1; then curl -fsSL https://get.docker.com | sh >/dev/null; fi
systemctl enable --now docker >/dev/null 2>&1 || true

if [ -d "$ZIEL/.git" ]; then git -C "$ZIEL" pull -q; else git clone -q "$REPO" "$ZIEL"; fi
cd "$ZIEL"

SETUP_CODE=$(zufall 10)
if [ -f .env ]; then
  echo ".env existiert schon – wird nicht überschrieben."
  SETUP_CODE=$(grep -E '^SETUP_CODE=' .env | cut -d= -f2- || true)
else
  umask 077
  cat > .env <<EOF
APP_URL=https://$DOMAIN
DOMAIN=$DOMAIN
HTTP_PORT=8090
APP_NAME=InnoSchool Einsatzplanung
MAIL_SENDER_ADDRESS=$MAIL_ABSENDER
MAIL_SENDER_NAME=InnoSchool
SMTP_HOST=$SMTP_HOST
SMTP_PORT=$SMTP_PORT
SMTP_USERNAME=$SMTP_USER
SMTP_PASSWORD=$SMTP_PASS
SMTP_TLS=$SMTP_TLS
SETUP_CODE=$SETUP_CODE
PB_ENCRYPTION_KEY=$(zufall 32)
CLOUDFLARE_TUNNEL_TOKEN=
EOF
  umask 022
fi

if command -v ufw >/dev/null 2>&1; then ufw allow 22/tcp >/dev/null; ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null; fi

echo "Baue und starte die App (das dauert beim ersten Mal 1–2 Minuten) …"
docker compose -f docker-compose.yml -f compose.https.yml up -d --build

echo "Warte, bis die App läuft …"
LAEUFT=nein
for i in $(seq 1 60); do
  if docker compose exec -T innoschool /bin/sh /pb/healthcheck.sh >/dev/null 2>&1; then LAEUFT=ja; break; fi
  sleep 2
done
[ "$LAEUFT" = ja ] || echo "Hinweis: Die App meldet sich noch nicht. Ich mache trotzdem weiter; Details: docker compose logs --tail 50"

ADMIN_PASS=$(zufall 20)
if ! docker compose exec -T innoschool /pb/pocketbase superuser upsert "$ADMIN_EMAIL" "$ADMIN_PASS" --dir=/pb/pb_data >/dev/null; then
  ADMIN_PASS="(konnte nicht angelegt werden – siehe README: superuser upsert)"
fi

# Tägliches Backup um 02:00
mkdir -p backups
# (ohne bestehende Crontab liefert "crontab -l" einen Fehler; das darf das Skript nicht abbrechen)
CRON_ALT=$(crontab -l 2>/dev/null | grep -v 'scripts/backup.sh' || true)
printf '%s\n%s\n' "$CRON_ALT" "0 2 * * * cd $ZIEL && sh scripts/backup.sh >> $ZIEL/backups/backup.log 2>&1" | crontab - || echo "Hinweis: Das tägliche Backup konnte nicht eingerichtet werden (crontab)."

cat <<EOF

=== Fertig ===

1. Öffne https://$DOMAIN
   (das HTTPS-Zertifikat wird beim ersten Aufruf geholt – kann 10–30 Sekunden dauern)
2. Ersteinrichtung: Name, E-Mail, Passwort der ersten Organisationsperson.
   Einrichtungscode: $SETUP_CODE
3. Server-Verwaltung (Mail testen, Einstellungen): https://$DOMAIN/_/
   E-Mail:   $ADMIN_EMAIL
   Passwort: $ADMIN_PASS
   → Bitte sofort sicher notieren; es wird nicht noch einmal angezeigt.

Backups: täglich 02:00 nach $ZIEL/backups (14 werden behalten).
Update:  cd $ZIEL && git pull && docker compose -f docker-compose.yml -f compose.https.yml up -d --build
EOF
