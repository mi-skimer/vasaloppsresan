-- Isolated regression only, following original and Borg tests.
create temp table sport_before as select md5(string_agg(to_jsonb(t)::text,',' order by user_id)) as pref from public.vasalopp_recovery_preferences_v1 t;
create temp table sport_acl as select oid,proacl::text,prosecdef,proconfig from pg_proc where proname like 'vasalopp_recovery_preferences_%';
\ir ../../docs/sql/recovery-sport-technique-v1.sql
do $$begin
 if (select pref from sport_before) is distinct from (select md5(string_agg(to_jsonb(t)::text,',' order by user_id)) from public.vasalopp_recovery_preferences_v1 t) then raise exception 'old prefs changed';end if;
 if exists(select from sport_acl a join pg_proc p on a.oid=p.oid where a.proacl is distinct from p.proacl::text or a.prosecdef is distinct from p.prosecdef or a.proconfig is distinct from p.proconfig) then raise exception 'ACL changed';end if;
end $$;
set role authenticated;
set request.jwt.claim.sub='00000000-0000-4000-8000-000000000501';
set fixture.allowed='true';
do $$declare p jsonb; v integer; e jsonb; r jsonb; original jsonb;begin
 select version,prefs into v,p from public.vasalopp_recovery_preferences_v1;original:=p;
 foreach e in array array['{"sport":"Okänd form"}'::jsonb,'{"sport":null}','{"technique":"Freestyle"}','{"sport":"Cykel","technique":"Skate"}','{"borg":21}','{"rpe":11}'] loop
  begin
   perform public.vasalopp_recovery_preferences_save_v1(auth.uid(),v,jsonb_set(p,'{edits,10000000-0000-4000-8000-000000000001}',p#>'{edits,10000000-0000-4000-8000-000000000001}'||e));
   raise exception 'invalid field accepted';
  exception when sqlstate '22023' then null;end;
 end loop;
 p:=jsonb_set(p,'{edits,10000000-0000-4000-8000-000000000001}',p#>'{edits,10000000-0000-4000-8000-000000000001}'||'{"sport":"Rullskidor","technique":"Skate"}'::jsonb);
 r:=public.vasalopp_recovery_preferences_save_v1(auth.uid(),v,p);
 if r->>'status'<>'saved' or r#>'{row,prefs}'<>p then raise exception 'new fields rejected';end if;
 if (p#>'{edits,10000000-0000-4000-8000-000000000001}')-array['sport','technique'] <> original#>'{edits,10000000-0000-4000-8000-000000000001}' then raise exception 'manual classification changed';end if;
 if public.vasalopp_recovery_preferences_save_v1(auth.uid(),v,p)->>'status'<>'conflict' then raise exception 'stale version';end if;
 begin
  perform public.vasalopp_recovery_preferences_save_v1(auth.uid(),v+1,jsonb_set(p,'{edits,10000000-0000-4000-8000-000000000002}','{"sport":"Rullskidor"}'::jsonb));
  raise exception 'foreign result accepted';
 exception when insufficient_privilege then null;end;
 if (select prefs from public.vasalopp_recovery_preferences_v1)<>p then raise exception 'prefs changed';end if;
end $$;
set request.jwt.claim.sub='00000000-0000-4000-8000-000000000502';
do $$begin
 if exists(select from public.vasalopp_recovery_preferences_v1) then raise exception 'foreign read';end if;
 begin perform public.vasalopp_recovery_preferences_save_v1('00000000-0000-4000-8000-000000000501',5,'{"schema":1,"edits":{},"rules":{},"bands":{}}'); raise exception 'foreign write';exception when insufficient_privilege then null;end;
end $$;
reset role;
do $$begin
 if (select results from baseline6p) is distinct from (select md5(string_agg(to_jsonb(r)::text,',' order by id)) from public.vasalopp_results r) or (select workouts from baseline6p) is distinct from (select md5(string_agg(to_jsonb(w)::text,',' order by id)) from public.vasalopp_workouts w) then raise exception 'original training changed';end if;
end $$;
\echo 'PASS: new fields, legacy compatibility, ownership and original training'
