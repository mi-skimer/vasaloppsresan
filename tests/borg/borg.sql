-- Only isolated test database. Run after original recovery preference regression.
set role authenticated;
set request.jwt.claim.sub='00000000-0000-4000-8000-000000000501';
set fixture.allowed='true';
-- Existing v1 record and valid legacy RPE before extending validator.
do $$declare p jsonb:='{"schema":1,"edits":{"10000000-0000-4000-8000-000000000001":{"rpe":5,"type":"Intervaller"}},"rules":{"SkiErg|test":"Intervaller"},"bands":{}}'; v integer;begin
 select version into v from public.vasalopp_recovery_preferences_v1;
 if public.vasalopp_recovery_preferences_save_v1(auth.uid(),v,p)->>'status'<>'saved' then raise exception 'legacy seed';end if;
end $$;
reset role;
create temp table borg_before as select md5(string_agg(to_jsonb(t)::text,',' order by user_id)) as pref from public.vasalopp_recovery_preferences_v1 t;
create temp table borg_function_acl as select oid,proacl::text,prosecdef,proconfig from pg_proc where proname like 'vasalopp_recovery_preferences_%';
\ir ../../docs/sql/recovery-borg-v1.sql
do $$begin
 if (select pref from borg_before) is distinct from (select md5(string_agg(to_jsonb(t)::text,',' order by user_id)) from public.vasalopp_recovery_preferences_v1 t) then raise exception 'migration changed legacy data';end if;
 if exists(select from borg_function_acl a join pg_proc p on a.oid=p.oid where a.proacl is distinct from p.proacl::text or a.prosecdef is distinct from p.prosecdef or a.proconfig is distinct from p.proconfig) then raise exception 'migration changed access';end if;
end $$;
set role authenticated;
set request.jwt.claim.sub='00000000-0000-4000-8000-000000000501';
set fixture.allowed='true';
do $$declare p jsonb; v integer; n jsonb; r jsonb;begin
 select version,prefs into v,p from public.vasalopp_recovery_preferences_v1;
 if p#>>'{edits,10000000-0000-4000-8000-000000000001,rpe}'<>'5' then raise exception 'legacy changed';end if;
 foreach n in array array['5'::jsonb,'21','12.5','"15"','null'] loop
  begin
   perform public.vasalopp_recovery_preferences_save_v1(auth.uid(),v,jsonb_set(p,'{edits,10000000-0000-4000-8000-000000000001,borg}',n));
   raise exception 'invalid Borg accepted';
  exception when sqlstate '22023' then null;end;
 end loop;
 foreach n in array array['6'::jsonb,'20'] loop
  p:=jsonb_set(p,'{edits,10000000-0000-4000-8000-000000000001,borg}',n);
  r:=public.vasalopp_recovery_preferences_save_v1(auth.uid(),v,p);
  if r->>'status'<>'saved' or r#>'{row,prefs}'<>p then raise exception 'valid Borg rejected';end if;v:=v+1;
 end loop;
 if public.vasalopp_recovery_preferences_save_v1(auth.uid(),v-1,p)->>'status'<>'conflict' then raise exception 'stale version';end if;
 begin
  perform public.vasalopp_recovery_preferences_save_v1(auth.uid(),v,jsonb_set(p,'{edits,10000000-0000-4000-8000-000000000002}','{"borg":16}'::jsonb));
  raise exception 'foreign result accepted';
 exception when insufficient_privilege then null;end;
 if (select prefs from public.vasalopp_recovery_preferences_v1)<>p then raise exception 'old prefs changed';end if;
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
\echo 'PASS: Borg bounds, legacy compatibility, ownership, CAS, ACL and no original data changes'
