#!/bin/bash
set -euo pipefail
cmd="set role authenticated; set request.jwt.claim.sub='00000000-0000-4000-8000-000000000001'; set fixture.allowed='true'; select public.vasalopp_reconcile_activity_v3('extra',null,null,public.fixture_group('53199','Styrka',(now() at time zone 'Europe/Stockholm')::date,1200),null);"
set +e
psql -v ON_ERROR_STOP=1 -c "$cmd" >/tmp/match531-first.out 2>&1 & a=$!
psql -v ON_ERROR_STOP=1 -c "$cmd" >/tmp/match531-second.out 2>&1 & b=$!
wait "$a"; ra=$?
wait "$b"; rb=$?
set -e
if [ "$ra" -eq 0 ] && [ "$rb" -eq 0 ] || [ "$ra" -ne 0 ] && [ "$rb" -ne 0 ]; then cat /tmp/match531-first.out /tmp/match531-second.out; exit 1;fi
test "$(psql -Atc "select count(*) from public.vasalopp_workouts where source_id='garmin-53199'")" = 1
echo 'PASS: concurrent duplicate blocked atomically'
