#!/bin/sh
set -eu
umask 077
: "${PGHOST:?Set PGHOST}"
: "${PGDATABASE:?Set PGDATABASE}"
: "${PGUSER:?Set PGUSER}"
dir=${1:?Usage: backup-postgres.sh /secure/backup/directory}
mkdir -p "$dir"
stamp=$(date -u +%Y%m%dT%H%M%SZ)
tmp=$(mktemp "$dir/.racun-ai-$stamp-XXXXXX")
trap 'rm -f "$tmp"' EXIT HUP INT TERM
PGOPTIONS="${PGOPTIONS:-} -c racun.org=service" pg_dump --enable-row-security --format=custom --no-owner --no-acl --file="$tmp"
test -s "$tmp"
pg_restore --list "$tmp" >/dev/null
final="$dir/racun-ai-$stamp-$(basename "$tmp" | sed 's/.*-//').dump"
mv "$tmp" "$final"
trap - EXIT HUP INT TERM
printf '%s\n' "$final"
