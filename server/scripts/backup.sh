#!/usr/bin/env bash
# Saves the whole game database into one file with a checksum. Keeps the newest 14. Use: DATABASE_URL=... BACKUP_DIR=... scripts/backup.sh
set -euo pipefail; umask 077
B=${PG_BIN:+$PG_BIN/}; D=${BACKUP_DIR:?set BACKUP_DIR}; mkdir -p "$D"; F="$D/gravity-flip-$(date -u +%Y%m%d-%H%M%S).dump"
"${B}pg_dump" --format=custom --schema=gf --no-owner --no-privileges --file="$F.part" "$DATABASE_URL"
mv "$F.part" "$F"; (cd "$D" && sha256sum "$(basename "$F")" > "$(basename "$F").sha256")
ls -1t "$D"/gravity-flip-*.dump | tail -n +15 | while read -r o; do rm -f "$o" "$o.sha256"; done
echo "$F"
