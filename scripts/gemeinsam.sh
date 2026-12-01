# Gemeinsame Hilfen für die Skripte (wird per "source" geladen)
[ "$(id -u)" -eq 0 ] || { echo "Bitte mit sudo ausführen." >&2; exit 1; }
[ -f .env ] || { echo "Keine Installation gefunden (.env fehlt). Zuerst: sudo bash scripts/install.sh" >&2; exit 1; }
frage()  { local a; read -r -p "$1${2:+ [$2]}: " a </dev/tty; echo "${a:-${2:-}}"; }
geheim() { local a; read -r -s -p "$1: " a </dev/tty; echo >&2; echo "$a"; }
zufall() { openssl rand -base64 48 | tr -dc 'A-Za-z0-9' | cut -c1-"$1"; }
wert()   { grep -E "^$1=" .env | head -n1 | cut -d= -f2- || true; }
setze()  { if grep -qE "^$1=" .env; then sed -i "s|^$1=.*|$1=$(printf '%s' "$2" | sed 's/[|&\\]/\\&/g')|" .env; else echo "$1=$2" >> .env; fi; }
if [ -n "$(wert DOMAIN)" ]; then COMPOSE="docker compose -f docker-compose.yml -f compose.https.yml"; else COMPOSE="docker compose"; fi
warten() {
  for _ in $(seq 1 60); do
    if $COMPOSE exec -T innoschool /bin/sh /pb/healthcheck.sh >/dev/null 2>&1; then return 0; fi
    sleep 2
  done
  echo "Die App meldet sich nicht. Details: docker compose logs --tail 40" >&2; return 1
}
