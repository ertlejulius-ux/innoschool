#!/bin/sh
# PocketBase-Befehle im laufenden Container mit den richtigen Ordnern ausführen, z. B.:  /pb/pb.sh admin mail@x.at Passwort "Name"
exec /pb/pocketbase "$@" --dir=/pb/pb_data --hooksDir=/pb/pb_hooks --migrationsDir=/pb/pb_migrations --encryptionEnv=PB_ENCRYPTION_KEY
