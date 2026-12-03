#!/usr/bin/env bash
# Runs every migration in supabase/sql/ against a throwaway local Postgres
# (with supabase/tests/supabase-shim.sql standing in for Supabase's own
# auth schema and roles), then supabase/tests/rls.test.sql, which acts as
# different users and checks what Row Level Security lets each of them do.
#
# Needs a local PostgreSQL server install (initdb/pg_ctl), e.g.
# `apt install postgresql` or `brew install postgresql`. Usage:
#   npm run test:rls
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"

PG_BIN="$(pg_config --bindir 2>/dev/null || true)"
if [ ! -x "$PG_BIN/initdb" ]; then
  PG_BIN="$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1 || true)"
fi
if [ ! -x "$PG_BIN/initdb" ]; then
  echo "test-rls: PostgreSQL server binaries (initdb, pg_ctl) not found." >&2
  exit 1
fi

WORK="$(mktemp -d)"
PORT="${RLS_TEST_PORT:-54329}"

# Postgres refuses to run as root; in a root shell (e.g. a container), run
# the server as the postgres OS user instead.
as_db_owner() {
  if [ "$(id -u)" = "0" ]; then runuser -u postgres -- "$@"; else "$@"; fi
}
if [ "$(id -u)" = "0" ]; then chown postgres "$WORK"; fi

cleanup() {
  as_db_owner "$PG_BIN/pg_ctl" -D "$WORK/data" -m immediate stop >/dev/null 2>&1 || true
  rm -rf "$WORK"
}
trap cleanup EXIT

as_db_owner "$PG_BIN/initdb" -D "$WORK/data" -U postgres --auth=trust >/dev/null
as_db_owner "$PG_BIN/pg_ctl" -D "$WORK/data" -o "-p $PORT -k $WORK -c listen_addresses=''" -l "$WORK/log" -w start >/dev/null

run_sql() {
  PGOPTIONS='-c client_min_messages=warning' psql -X -q -v ON_ERROR_STOP=1 -h "$WORK" -p "$PORT" -U postgres -d postgres -f "$1"
}

run_sql "$ROOT/supabase/tests/supabase-shim.sql"
for migration in "$ROOT"/supabase/sql/*.sql; do
  case " ${RLS_TEST_SKIP:-} " in *" $(basename "$migration") "*) continue ;; esac
  run_sql "$migration" >/dev/null
done
# Query results go nowhere; each passing check prints "NOTICE: ok: ...".
psql -X -q -v ON_ERROR_STOP=1 -h "$WORK" -p "$PORT" -U postgres -d postgres \
  -o /dev/null -f "$ROOT/supabase/tests/rls.test.sql" 2>&1 | sed -E 's/^psql:[^ ]* (NOTICE|WARNING|ERROR):  /  /'
test "${PIPESTATUS[0]}" -eq 0
echo "test-rls: all RLS tests passed."
