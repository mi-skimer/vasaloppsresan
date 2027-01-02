-- Additive, nullable owner-readable metadata only. Existing RLS and GRANTs stay unchanged.
begin;
set local lock_timeout = '5s';
alter table public.vasalopp_private_health_sync add column last_attempt jsonb;
alter table public.vasalopp_private_health_sync add constraint vasalopp_health_sync_last_attempt_shape check (
 last_attempt is null or ((
 jsonb_typeof(last_attempt) = 'object'
 and octet_length(last_attempt::text) <= 4096
 and last_attempt ?& array['v','at','outcome','sources']
 and (last_attempt - array['v','at','outcome','reason','sources']) = '{}'::jsonb
 and last_attempt->'v' = '1'::jsonb
 and jsonb_typeof(last_attempt->'at') = 'string'
 and last_attempt->>'at' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\.[0-9]{3}Z$'
 and (not (last_attempt ? 'reason') or last_attempt->>'reason' in ('garmin_auth','http_error','network','timeout','invalid_rows','schema','rate_limited','token_error','cache_error','unexpected'))
 and last_attempt->>'outcome' in ('synced','catching_up','partial','failed')
 and jsonb_typeof(last_attempt->'sources') = 'object'
 and last_attempt->'sources' ?& array['hrv','sleep','summary','vo2']
 and ((last_attempt->'sources') - array['hrv','sleep','summary','vo2']) = '{}'::jsonb

 and jsonb_typeof(last_attempt->'sources'->'hrv') = 'object'
 and ((last_attempt->'sources'->'hrv') - array['status','reason','http']) = '{}'::jsonb
 and last_attempt->'sources'->'hrv'->>'status' in ('ok','empty','no_values','partial','rate_limited','schema_error','error','not_attempted')
 and (not (last_attempt->'sources'->'hrv' ? 'reason') or last_attempt->'sources'->'hrv'->>'reason' in ('garmin_auth','http_error','network','timeout','invalid_rows','schema','rate_limited','token_error','cache_error','unexpected'))
 and (not (last_attempt->'sources'->'hrv' ? 'http') or (jsonb_typeof(last_attempt->'sources'->'hrv'->'http')='number' and last_attempt->'sources'->'hrv'->>'http' ~ '^[45][0-9]{2}$'))
 and jsonb_typeof(last_attempt->'sources'->'sleep') = 'object'
 and ((last_attempt->'sources'->'sleep') - array['status','reason','http']) = '{}'::jsonb
 and last_attempt->'sources'->'sleep'->>'status' in ('ok','empty','no_values','partial','rate_limited','schema_error','error','not_attempted')
 and (not (last_attempt->'sources'->'sleep' ? 'reason') or last_attempt->'sources'->'sleep'->>'reason' in ('garmin_auth','http_error','network','timeout','invalid_rows','schema','rate_limited','token_error','cache_error','unexpected'))
 and (not (last_attempt->'sources'->'sleep' ? 'http') or (jsonb_typeof(last_attempt->'sources'->'sleep'->'http')='number' and last_attempt->'sources'->'sleep'->>'http' ~ '^[45][0-9]{2}$'))
 and jsonb_typeof(last_attempt->'sources'->'summary') = 'object'
 and ((last_attempt->'sources'->'summary') - array['status','reason','http']) = '{}'::jsonb
 and last_attempt->'sources'->'summary'->>'status' in ('ok','empty','no_values','partial','rate_limited','schema_error','error','not_attempted')
 and (not (last_attempt->'sources'->'summary' ? 'reason') or last_attempt->'sources'->'summary'->>'reason' in ('garmin_auth','http_error','network','timeout','invalid_rows','schema','rate_limited','token_error','cache_error','unexpected'))
 and (not (last_attempt->'sources'->'summary' ? 'http') or (jsonb_typeof(last_attempt->'sources'->'summary'->'http')='number' and last_attempt->'sources'->'summary'->>'http' ~ '^[45][0-9]{2}$'))
 and jsonb_typeof(last_attempt->'sources'->'vo2') = 'object'
 and ((last_attempt->'sources'->'vo2') - array['status','reason','http']) = '{}'::jsonb
 and last_attempt->'sources'->'vo2'->>'status' in ('ok','empty','no_values','partial','rate_limited','schema_error','error','not_attempted')
 and (not (last_attempt->'sources'->'vo2' ? 'reason') or last_attempt->'sources'->'vo2'->>'reason' in ('garmin_auth','http_error','network','timeout','invalid_rows','schema','rate_limited','token_error','cache_error','unexpected'))
 and (not (last_attempt->'sources'->'vo2' ? 'http') or (jsonb_typeof(last_attempt->'sources'->'vo2'->'http')='number' and last_attempt->'sources'->'vo2'->>'http' ~ '^[45][0-9]{2}$'))
 ) is true));
commit;
