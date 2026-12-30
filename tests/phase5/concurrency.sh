#!/usr/bin/env bash
set -euo pipefail
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
base="set role authenticated; set request.jwt.claim.sub='00000000-0000-4000-8000-000000000503'; set fixture.allowed='true';"
psql -v ON_ERROR_STOP=1 -Atc "$base select public.vasalopp_save_week_draft_v1(auth.uid(),'2026-12-28',0,'{}')->>'status';" | grep -q '^saved$'
psql -v ON_ERROR_STOP=1 -Atc "$base begin; select public.vasalopp_save_week_draft_v1(auth.uid(),'2026-12-28',1,public.fixture_draft5(40))->>'status'; select pg_sleep(1); commit;" >"$tmp/a" &
a=$!
sleep .2
psql -v ON_ERROR_STOP=1 -Atc "$base select public.vasalopp_save_week_draft_v1(auth.uid(),'2026-12-28',1,public.fixture_draft5(50))->>'status';" >"$tmp/b" &
b=$!
wait "$a" "$b"
grep -q '^saved$' "$tmp/a"
grep -q '^conflict$' "$tmp/b"
psql -v ON_ERROR_STOP=1 -Atc "$base select version||':'||((draft->'00000000-0000-4000-8000-000000000511')->>'minutes') from public.vasalopp_week_drafts_v1 where week_start='2026-12-28';" | grep -q '^2:40$'
echo 'PASS: concurrent owner updates serialize, stale device never overwrites'
