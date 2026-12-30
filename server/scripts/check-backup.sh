#!/usr/bin/env bash
# Proves a backup works: checks the checksum, restores it into a new empty database, compares every table with the live one, removes the copy.
set -euo pipefail; B=${PG_BIN:+$PG_BIN/}; F=${1:?backup file}; (cd "$(dirname "$F")" && sha256sum -c --quiet "$(basename "$F").sha256")
N="gf_check_$$"; "${B}psql" -qAt "$SCRATCH_URL" -c "CREATE DATABASE $N"; T="${SCRATCH_URL%/*}/$N"; trap '"${B}psql" -qAt "$SCRATCH_URL" -c "DROP DATABASE IF EXISTS $N WITH (FORCE)"' EXIT
"${B}pg_restore" --no-owner --no-privileges --exit-on-error -d "$T" "$F"
sums() { for t in $("${B}psql" -qAt "$1" -c "SELECT tablename FROM pg_tables WHERE schemaname='gf' ORDER BY 1"); do echo "$t $("${B}psql" -qAt "$1" -c "SELECT count(*)||' '||coalesce(md5(string_agg(md5(x::text),'' ORDER BY md5(x::text))),'-') FROM gf.\"$t\" x")"; done; }
if diff <(sums "$DATABASE_URL") <(sums "$T"); then echo "SAME: the restored copy matches the live data"; else echo "DIFFERENT (normal only if people played since the backup)"; exit 1; fi
