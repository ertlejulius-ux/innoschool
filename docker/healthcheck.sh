#!/bin/sh
# Gesundheitsprüfung für den Container.
#  - Mit DOMAIN (HTTPS): PocketBase leitet Port 80 immer auf HTTPS um. Eine Umleitung (301/302/307/308)
#    zeigt, dass der Server antwortet; der Aufruf folgt der Umleitung bewusst nicht.
#  - Ohne DOMAIN: normale HTTP-Prüfung auf Port 8090.
if [ -n "$DOMAIN" ]; then
  code=$(curl -s -o /dev/null -m 4 -w '%{http_code}' http://127.0.0.1:80/api/health || true)
  case "$code" in 200|301|302|307|308) exit 0 ;; *) exit 1 ;; esac
fi
wget -q -T 4 -O /dev/null "http://127.0.0.1:${HEALTH_PORT:-8090}/api/health" || exit 1
