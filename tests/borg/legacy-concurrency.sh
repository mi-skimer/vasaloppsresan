#!/usr/bin/env bash
set -euo pipefail
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
base="set role authenticated;set request.jwt.claim.sub='00000000-0000-4000-8000-000000000503';set fixture.allowed='true';"
p1='{"schema":1,"edits":{"10000000-0000-4000-8000-000000000003":{"rpe":5}},"rules":{},"bands":{}}'
p2='{"schema":1,"edits":{"10000000-0000-4000-8000-000000000003":{"rpe":9}},"rules":{},"bands":{}}'
runpair(){ local expected="$1"
 psql -v ON_ERROR_STOP=1 -Atc "$base begin;select public.vasalopp_recovery_preferences_save_v1(auth.uid(),$expected,'$p1')->>'status';select pg_sleep(1);commit;" >"$tmp/a" &
 a=$!;sleep .2
 psql -v ON_ERROR_STOP=1 -Atc "$base select public.vasalopp_recovery_preferences_save_v1(auth.uid(),$expected,'$p2')->>'status';" >"$tmp/b" &
 b=$!;wait "$a" "$b"
 grep -q '^saved$' "$tmp/a";grep -q '^conflict$' "$tmp/b"
}
runpair 0
runpair 1
psql -v ON_ERROR_STOP=1 -Atc "$base select version||':'||(prefs#>>'{edits,10000000-0000-4000-8000-000000000003,rpe}') from public.vasalopp_recovery_preferences_v1;" | grep -q '^2:5$'
echo 'PASS: initial and subsequent simultaneous saves keep first revision'
