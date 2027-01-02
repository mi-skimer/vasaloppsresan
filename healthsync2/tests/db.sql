\set ON_ERROR_STOP on
create role authenticated nologin;
create role anon nologin;
create role service_role nologin bypassrls;
create table public.vasalopp_private_health_sync(
 user_id uuid primary key, last_success_at timestamptz, through_date date, next_attempt_at timestamptz, lease_id uuid
);
alter table public.vasalopp_private_health_sync enable row level security;
create policy owner_read on public.vasalopp_private_health_sync for select to authenticated using (user_id=current_setting('fixture.uid',true)::uuid);
grant select on public.vasalopp_private_health_sync to authenticated;
grant all on public.vasalopp_private_health_sync to service_role;
insert into public.vasalopp_private_health_sync values
('11111111-1111-4111-8111-111111111111','2027-01-01T08:21:23Z','2027-01-01','2027-01-02T08:03:20Z',null),
('22222222-2222-4222-8222-222222222222','2027-01-01T08:21:23Z','2027-01-01','2027-01-02T08:03:20Z',null);
create temp table baseline as select * from public.vasalopp_private_health_sync;
\ir ../docs/health-sync-diagnostics-v1.sql
do $$begin
 if exists(select 1 from public.vasalopp_private_health_sync where last_attempt is not null) then raise exception 'old rows changed'; end if;
 if not (select relrowsecurity from pg_class where oid='public.vasalopp_private_health_sync'::regclass) then raise exception 'RLS missing'; end if;
end$$;
set role service_role;
update public.vasalopp_private_health_sync set last_attempt='{"v":1,"at":"2027-01-02T07:48:00.000Z","outcome":"partial","sources":{"hrv":{"status":"error","reason":"http_error","http":503},"sleep":{"status":"rate_limited","reason":"rate_limited","http":429},"summary":{"status":"ok"},"vo2":{"status":"empty"}}}' where user_id='11111111-1111-4111-8111-111111111111';
do $$declare d jsonb; x jsonb; begin
 select last_attempt into d from public.vasalopp_private_health_sync where last_attempt is not null;
 foreach x in array array[d||'{"private_value":1}'::jsonb,jsonb_set(d,'{sources,hrv,hrvNight}','52'),jsonb_set(d,'{outcome}','null'),jsonb_set(d,'{sources,vo2,status}','"invalid"'),jsonb_set(d,'{sources,hrv,http}','200'),jsonb_set(d,'{sources,hrv,reason}','"raw error"')] loop
  begin update public.vasalopp_private_health_sync set last_attempt=x; raise exception 'invalid diagnostic accepted'; exception when check_violation then null;end;
 end loop;
end$$;
reset role;
set role authenticated;
select set_config('fixture.uid','11111111-1111-4111-8111-111111111111',false);
do $$begin
 if (select count(*) from public.vasalopp_private_health_sync)<>1 or (select last_attempt->>'outcome' from public.vasalopp_private_health_sync)<>'partial' then raise exception 'owner read failed';end if;
 begin update public.vasalopp_private_health_sync set last_attempt=null;raise exception 'owner write accepted';exception when insufficient_privilege then null;end;
end$$;
select set_config('fixture.uid','22222222-2222-4222-8222-222222222222',false);
do $$begin
 if (select count(*) from public.vasalopp_private_health_sync)<>1 or exists(select 1 from public.vasalopp_private_health_sync where last_attempt is not null) then raise exception 'foreign row exposed';end if;
end$$;
reset role;
set role anon;
do $$begin
 begin perform last_attempt from public.vasalopp_private_health_sync;raise exception 'anonymous read accepted';exception when insufficient_privilege then null;end;
end$$;
reset role;
do $$begin
 if exists(select 1 from baseline b full join public.vasalopp_private_health_sync s using(user_id) where to_jsonb(b) is distinct from (to_jsonb(s)-'last_attempt')) then raise exception 'existing metadata changed';end if;
end$$;
