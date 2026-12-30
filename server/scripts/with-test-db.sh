#!/usr/bin/env bash
# Starts a throw-away PostgreSQL, runs the given command against it, then removes it. Never touches a real database.
set -euo pipefail
BIN=$(ls -d /usr/lib/postgresql/*/bin | tail -1); D=$(mktemp -d); P=${TEST_PG_PORT:-54329}
RUN=""; if [ "$(id -u)" = 0 ]; then chown postgres "$D"; RUN="runuser -u postgres --"; fi
$RUN "$BIN/initdb" -D "$D/db" -A trust -U postgres >/dev/null
$RUN "$BIN/pg_ctl" -D "$D/db" -o "-p $P -k $D -c listen_addresses=127.0.0.1 -c max_connections=100" -l "$D/log" -w start >/dev/null
trap '$RUN "$BIN/pg_ctl" -D "$D/db" -m immediate stop >/dev/null; rm -rf "$D"' EXIT
export TEST_ADMIN_URL="postgres://postgres@127.0.0.1:$P/postgres" PG_BIN="$BIN" NODE_ENV=test
"$@"
