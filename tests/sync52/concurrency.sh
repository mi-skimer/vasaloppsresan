#!/bin/bash
set -euo pipefail
cmd="set role authenticated; set request.jwt.claim.sub='00000000-0000-4000-8000-000000000004'; set fixture.allowed='true'; select public.vasalopp_reconcile_skierg_session_v2(jsonb_build_array(public.fixture_session_part('701','801',current_date,660,1,false,'extra',null,null),public.fixture_session_part('702','801',current_date,4020,2,true,'extra',null,null)));"
set +e
psql -v ON_ERROR_STOP=1 -c "$cmd" >/tmp/session-first.out 2>&1 & a=$!
psql -v ON_ERROR_STOP=1 -c "$cmd" >/tmp/session-second.out 2>&1 & b=$!
wait "$a"; ra=$?
wait "$b"; rb=$?
set -e
if [ "$ra" -eq 0 ] && [ "$rb" -eq 0 ] || [ "$ra" -ne 0 ] && [ "$rb" -ne 0 ]; then cat /tmp/session-first.out /tmp/session-second.out; exit 1;fi
test "$(psql -Atc "select count(*) from public.vasalopp_workouts where source_id in ('concept2-701','concept2-702')")" = 2
test "$(psql -Atc "select sum(actual_minutes) from public.vasalopp_results where user_id='00000000-0000-4000-8000-000000000004'")" = 78
echo 'PASS: concurrent duplicate blocked atomically'
