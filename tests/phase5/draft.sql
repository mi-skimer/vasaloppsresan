\set ON_ERROR_STOP 1
-- Run after all existing SQL regression tests; preserve their fixture data.
create function public.fixture_draft5(mins integer default 60) returns jsonb language sql immutable as $$
 select jsonb_build_object('00000000-0000-4000-8000-000000000511',
 jsonb_build_object('revision','["2026/2027",53,"Styrka",54,null,"Stakning","Stakning",1,false,false]',
 'date','2027-01-02','sport','Styrka','minutes',mins))
$$;
create temp table baseline5 as select
 (select md5(coalesce(string_agg(md5(to_jsonb(w)::text),',' order by id),'')) from public.vasalopp_workouts w) workouts,
 (select md5(coalesce(string_agg(md5(to_jsonb(r)::text),',' order by id),'')) from public.vasalopp_results r) results;
set role authenticated;
set request.jwt.claim.sub='00000000-0000-4000-8000-000000000501';
set fixture.allowed='true';
do $$
declare u uuid:=auth.uid(); w date:='2026-12-28'; d jsonb:=public.fixture_draft5(); result jsonb; fail boolean; bad jsonb;
begin
 result:=public.vasalopp_save_week_draft_v1(u,w,0,d);
 if result->>'status'<>'saved' or result->'row'->>'version'<>'1' or result->'row'->'draft'<>d then raise exception 'initial save';end if;
 if public.vasalopp_save_week_draft_v1(u,w,0,public.fixture_draft5(45))->>'status'<>'conflict' then raise exception 'insert stale';end if;
 if public.vasalopp_save_week_draft_v1(u,w,1,public.fixture_draft5(45))->'row'->>'version'<>'2' then raise exception 'update CAS';end if;
 if public.vasalopp_save_week_draft_v1(u,w,1,d)->>'status'<>'conflict' then raise exception 'update stale';end if;
 if (select draft from public.vasalopp_week_drafts_v1 where week_start=w)<>public.fixture_draft5(45) then raise exception 'stale overwrite';end if;
 for bad in select x from unnest(array['[]'::jsonb,'null'::jsonb,null::jsonb,public.fixture_draft5(0),public.fixture_draft5(1441),jsonb_set(d,'{00000000-0000-4000-8000-000000000511,date}','"2027-01-04"'),jsonb_set(d,'{00000000-0000-4000-8000-000000000511,date}','"2026-12-32"'),jsonb_set(d,'{00000000-0000-4000-8000-000000000511,heartRate}','123'),jsonb_set(d,'{00000000-0000-4000-8000-000000000511,revision}','"bad"'),jsonb_set(d,'{00000000-0000-4000-8000-000000000511,revision}','"[\"2026/2027\",53,\"Styrka\",54,null,\"Stakning\",\"Stakning\",1,true,false]"')]) x loop
  fail:=false;begin perform public.vasalopp_save_week_draft_v1(u,w,2,bad);exception when invalid_parameter_value then fail:=true;end;if not fail then raise exception 'malformed draft accepted';end if;
 end loop;
 fail:=false;begin perform public.vasalopp_save_week_draft_v1(u,w+1,0,'{}');exception when invalid_parameter_value then fail:=true;end;if not fail then raise exception 'not a Monday';end if;
 fail:=false;begin perform public.vasalopp_save_week_draft_v1('00000000-0000-4000-8000-000000000502',w,2,d);exception when insufficient_privilege then fail:=true;end;if not fail then raise exception 'wrong owner accepted';end if;
 fail:=false;begin update public.vasalopp_week_drafts_v1 set draft=d where user_id=u and week_start=w;exception when invalid_parameter_value then fail:=true;end;if not fail then raise exception 'direct version bypass';end if;
 fail:=false;begin delete from public.vasalopp_week_drafts_v1 where user_id=u;exception when insufficient_privilege then fail:=true;end;if not fail then raise exception 'delete privilege';end if;
 if public.vasalopp_save_week_draft_v1(u,w,2,'{}')->'row'->>'version'<>'3' then raise exception 'reset CAS';end if;
 if public.vasalopp_save_week_draft_v1(u,w,3,d)->'row'->>'version'<>'4' then raise exception 'restore after reset';end if;
 if (select count(*) from public.vasalopp_week_drafts_v1)<>1 then raise exception 'unexpected rows';end if;
 raise notice 'PASS: initial save, stale insert/update, strict payload, wrong week/owner, direct revision and delete guards, reset and resave';
end $$;
set request.jwt.claim.sub='00000000-0000-4000-8000-000000000502';
do $$declare u uuid:=auth.uid();fail boolean:=false;begin
 if exists(select 1 from public.vasalopp_week_drafts_v1) then raise exception 'RLS leak';end if;
 if public.vasalopp_save_week_draft_v1(u,'2026-12-28',0,'{}')->>'status'<>'saved' then raise exception 'independent owner';end if;
 begin perform public.vasalopp_save_week_draft_v1('00000000-0000-4000-8000-000000000501','2026-12-28',4,'{}');exception when insufficient_privilege then fail:=true;end;if not fail then raise exception 'foreign save';end if;
 if (select count(*) from public.vasalopp_week_drafts_v1)<>1 then raise exception 'RLS isolation';end if;
 raise notice 'PASS: independent owners and no foreign read or write';
end$$;
set fixture.allowed='false';
do $$declare failed boolean:=false;begin
 if exists(select 1 from public.vasalopp_week_drafts_v1) then raise exception 'denied owner read';end if;
 begin perform public.vasalopp_save_week_draft_v1(auth.uid(),'2026-12-28',1,'{}');exception when insufficient_privilege then failed:=true;end;if not failed then raise exception 'denied owner save';end if;
end$$;
reset role;
do $$begin
 if has_function_privilege('anon','public.vasalopp_save_week_draft_v1(uuid,date,integer,jsonb)','execute') or has_function_privilege('service_role','public.vasalopp_save_week_draft_v1(uuid,date,integer,jsonb)','execute') or not has_function_privilege('authenticated','public.vasalopp_save_week_draft_v1(uuid,date,integer,jsonb)','execute') then raise exception 'bad RPC ACL';end if;
 if has_table_privilege('anon','public.vasalopp_week_drafts_v1','select') or has_table_privilege('service_role','public.vasalopp_week_drafts_v1','select') or has_table_privilege('authenticated','public.vasalopp_week_drafts_v1','delete') or has_column_privilege('authenticated','public.vasalopp_week_drafts_v1','user_id','update') then raise exception 'bad table ACL';end if;
 if (select workouts from baseline5)<>(select md5(coalesce(string_agg(md5(to_jsonb(w)::text),',' order by id),'')) from public.vasalopp_workouts w) or (select results from baseline5)<>(select md5(coalesce(string_agg(md5(to_jsonb(r)::text),',' order by id),'')) from public.vasalopp_results r) then raise exception 'training changed';end if;
 raise notice 'PASS: denied access, minimum privileges, original workouts and results unchanged';
end$$;
