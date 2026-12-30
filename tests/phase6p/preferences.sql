-- Only isolated fixture DB, fake accounts already created by phase5 fixtures.
insert into public.vasalopp_results(id,user_id,name,sport,actual_minutes,status)
values ('10000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000501','Fixture A','Stakmaskin',45,'done'),
('10000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000502','Fixture B','Stakmaskin',52,'done'),
('10000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000503','Fixture C','Stakmaskin',50,'done');
create temp table baseline6p as select (select md5(string_agg(to_jsonb(r)::text,',' order by id)) from public.vasalopp_results r) results,(select md5(string_agg(to_jsonb(w)::text,',' order by id)) from public.vasalopp_workouts w) workouts;
set role authenticated;
set request.jwt.claim.sub='00000000-0000-4000-8000-000000000501';
set fixture.allowed='true';
do $$
declare p jsonb:='{"schema":1,"edits":{"10000000-0000-4000-8000-000000000001":{"rpe":0,"type":"Intervaller"}},"rules":{"SkiErg|test":"Intervaller"},"bands":{"SkiErg":{"watts":{"low":100,"high":200}}}}';
 empty jsonb:='{"schema":1,"edits":{},"rules":{},"bands":{}}'; res jsonb;
begin
 if exists(select from public.vasalopp_recovery_preferences_v1) then raise exception 'unexpected initial row';end if;
 res:=public.vasalopp_recovery_preferences_save_v1(auth.uid(),0,p);
 if res->>'status'<>'saved' or res#>>'{row,version}'<>'1' or res#>'{row,prefs}'<>p then raise exception 'initial save';end if;
 if public.vasalopp_recovery_preferences_save_v1(auth.uid(),0,empty)->>'status'<>'conflict' then raise exception 'stale insert';end if;
 if public.vasalopp_recovery_preferences_save_v1(auth.uid(),1,p)->>'status'<>'saved' then raise exception 'revision';end if;
 if public.vasalopp_recovery_preferences_save_v1(auth.uid(),1,empty)->>'status'<>'conflict' then raise exception 'stale revision';end if;
 if (select prefs from public.vasalopp_recovery_preferences_v1)<>p or (select version from public.vasalopp_recovery_preferences_v1)<>2 then raise exception 'stale overwrite';end if;
 begin perform public.vasalopp_recovery_preferences_save_v1(auth.uid(),2,jsonb_set(p,'{edits,10000000-0000-4000-8000-000000000001,rpe}','11'));raise exception 'invalid RPE accepted';exception when sqlstate '22023' then null;end;
 begin perform public.vasalopp_recovery_preferences_save_v1(auth.uid(),2,jsonb_set(p,'{edits}','{"10000000-0000-4000-8000-000000000002":{"rpe":8}}'));raise exception 'foreign result accepted';exception when insufficient_privilege then null;end;
 begin perform public.vasalopp_recovery_preferences_save_v1('00000000-0000-4000-8000-000000000502',2,empty);raise exception 'foreign owner accepted';exception when insufficient_privilege then null;end;
 begin update public.vasalopp_recovery_preferences_v1 set prefs=empty;raise exception 'direct update skipped revision';exception when sqlstate '22023' then null;end;
 begin update public.vasalopp_recovery_preferences_v1 set user_id='00000000-0000-4000-8000-000000000502';raise exception 'owner change';exception when insufficient_privilege then null;end;
 begin delete from public.vasalopp_recovery_preferences_v1;raise exception 'delete allowed';exception when insufficient_privilege then null;end;
 if public.vasalopp_recovery_preferences_valid_v1('{"schema":1,"edits":{},"rules":{"SkiErg|test":"Motstånd"},"bands":{}}') then raise exception 'category accepted';end if;
 if public.vasalopp_recovery_preferences_valid_v1('{"schema":1,"edits":{},"rules":{},"bands":{"Löpning":{"watts":{"low":1,"high":2}}}}') then raise exception 'source accepted';end if;
 if public.vasalopp_recovery_preferences_save_v1(auth.uid(),2,empty)->>'status'<>'saved' then raise exception 'reset';end if;
end $$;
set request.jwt.claim.sub='00000000-0000-4000-8000-000000000502';
do $$begin if exists(select from public.vasalopp_recovery_preferences_v1) then raise exception 'foreign read';end if;end $$;
set fixture.allowed='false';
do $$begin
 if exists(select from public.vasalopp_recovery_preferences_v1) then raise exception 'denied read';end if;
 begin perform public.vasalopp_recovery_preferences_save_v1(auth.uid(),0,'{"schema":1,"edits":{},"rules":{},"bands":{}}');raise exception 'denied save';exception when insufficient_privilege then null;end;
end $$;
reset role;set role anon;
do $$begin begin perform count(*) from public.vasalopp_recovery_preferences_v1;raise exception 'anon read';exception when insufficient_privilege then null;end;end $$;
reset role;set role service_role;
do $$begin begin perform count(*) from public.vasalopp_recovery_preferences_v1;raise exception 'service read';exception when insufficient_privilege then null;end;end $$;
reset role;
do $$begin
 if (select results from baseline6p) is distinct from (select md5(string_agg(to_jsonb(r)::text,',' order by id)) from public.vasalopp_results r) or (select workouts from baseline6p) is distinct from (select md5(string_agg(to_jsonb(w)::text,',' order by id)) from public.vasalopp_workouts w) then raise exception 'original training changed';end if;
 if has_function_privilege('anon','public.vasalopp_recovery_preferences_save_v1(uuid,integer,jsonb)','execute') or has_function_privilege('service_role','public.vasalopp_recovery_preferences_save_v1(uuid,integer,jsonb)','execute') then raise exception 'unexpected execute grants';end if;
end $$;
\echo 'PASS: owner, RPE, names, stale version, reset, ACL and original training'
