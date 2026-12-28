\set ON_ERROR_STOP 1
-- Synthetic session fixture, dynamic date; unique IDs not shared with v1 fixtures.
create function public.fixture_session_part(cid text,gid text,d date,sec int,part int,with_garmin boolean,mode text,target uuid,rev jsonb,session_total int default 4680)
returns jsonb language sql as $$
 select jsonb_build_object('mode',mode,'target',target,'expected',rev,'group',jsonb_build_object('date',d,'seconds',sec,'source_id','concept2-'||cid,'name',case when part=1 then 'Uppvärmning' else 'Distanspass' end,'sport','Stakmaskin','details',
 jsonb_build_object('externalSources',jsonb_build_object('concept2',jsonb_build_object('id',cid,'type','skierg','date',d,'exactSeconds',sec,'workSeconds',sec,'restSeconds',0,'averageHeartRate',120))||case when with_garmin then jsonb_build_object('garmin',jsonb_build_object('id',gid,'role','complement','scope','whole-session','exactSeconds',4920,'averageHeartRate',130)) else '{}'::jsonb end,
 'metrics','{}'::jsonb,'sessionMatch',jsonb_build_object('version','5.2.0','garminActivityId',gid,'partCount',2,'partIndex',part,'scope','whole-session','totalConceptSeconds',session_total))))
$$;
set role authenticated;
set request.jwt.claim.sub='00000000-0000-4000-8000-000000000003';
set fixture.allowed='true';
do $$
declare d date:=(now() at time zone 'Europe/Stockholm')::date; u uuid:=auth.uid();
 w uuid:='00000000-0000-4000-8000-000000000401'; s jsonb; rev jsonb; failed boolean; before_rows bigint; before_claims bigint; before_minutes bigint; invalid jsonb;
begin
 insert into public.vasalopp_workouts(id,user_id,source_id,season,week,name,sport,planned_minutes,details) values
 (w,u,'manual-distans',public.fixture_season(d),extract(week from d),'Planerad distans','Skierg ',67,'{"note":"keep","program":"keep","status":"alt","actual":67}');
 insert into public.vasalopp_results(id,user_id,workout_id,name,sport,actual_minutes,workout_date,status,notes) values(w,u,w,'Planerad distans','Skierg ',67,d,'alt','keep result note');
 rev:=public.fixture_rev(w);
 s:=jsonb_build_array(public.fixture_session_part('501','601',d,660,1,false,'extra',null,null),public.fixture_session_part('502','601',d,4020,2,true,'match',w,rev));
 select count(*) into before_rows from public.vasalopp_workouts;
 -- Second part stale after first insertion must roll back all writes.
 invalid:=jsonb_set(s,'{1,expected,details,note}','"stale"');failed:=false;
 begin perform public.vasalopp_reconcile_skierg_session_v2(invalid);exception when others then failed:=true;end;
 if not failed or (select count(*) from public.vasalopp_workouts)<>before_rows or public.fixture_rev(w)<>rev then raise exception 'partial or stale write';end if;
 -- Existing matching manual result cannot be duplicated as an extra.
 invalid:=s||'[]'::jsonb;invalid:=jsonb_set(jsonb_set(jsonb_set(invalid,'{1,mode}','"extra"'),'{1,target}','null'),'{1,expected}','null');
 failed:=false;begin perform public.vasalopp_reconcile_skierg_session_v2(invalid);exception when others then failed:=true;end;if not failed then raise exception 'manual duplicate accepted';end if;
 -- Repeated source, incorrect ownership, incorrect Garmin scope and missing Garmin must fail.
 invalid:=jsonb_set(s,'{1,group,details,externalSources,garmin,scope}','"part"');failed:=false;
 begin perform public.vasalopp_reconcile_skierg_session_v2(invalid);exception when others then failed:=true;end;if not failed then raise exception 'scope accepted';end if;
 invalid:=s #- '{1,group,details,externalSources,garmin}';failed:=false;
 begin perform public.vasalopp_reconcile_skierg_session_v2(invalid);exception when others then failed:=true;end;if not failed then raise exception 'missing Garmin accepted';end if;
 invalid:=jsonb_set(s,'{1,target}','"00000000-0000-4000-8000-000000000101"');failed:=false;
 begin perform public.vasalopp_reconcile_skierg_session_v2(invalid);exception when others then failed:=true;end;if not failed then raise exception 'other owner accepted';end if;
 if (select count(*) from public.vasalopp_workouts)<>before_rows or public.fixture_rev(w)<>rev then raise exception 'failed attempts altered data';end if;
 if public.vasalopp_reconcile_skierg_session_v2(s)->>'status'<>'saved' then raise exception 'session failed';end if;
 if (select count(*) from public.vasalopp_results)<>2 or (select sum(actual_minutes) from public.vasalopp_results)<>78 then raise exception 'incorrect time';end if;
 if not exists(select 1 from public.vasalopp_results where id=w and sport='Skierg ' and status='alt' and notes='keep result note' and actual_minutes=67) or not exists(select 1 from public.vasalopp_workouts where id=w and details->>'note'='keep' and details->>'program'='keep') then raise exception 'manual data changed';end if;
 if (select count(*) from public.vasalopp_workouts a cross join lateral public.vasalopp_match_claims_v1(a.details,a.source_id))<>3 or (select count(*) from public.vasalopp_workouts where details->'externalSources'?'garmin')<>1 then raise exception 'source claims incorrect';end if;
 failed:=false;begin perform public.vasalopp_reconcile_skierg_session_v2(s);exception when others then failed:=true;end;if not failed or (select sum(actual_minutes) from public.vasalopp_results)<>78 then raise exception 'duplicate accepted';end if;
 raise notice 'PASS: multipart, alias, preserve manual, source uniqueness, stale rollback, missing manual, scope, cross-owner, retry';
end$$;
set fixture.allowed='false';
do $$declare failed boolean:=false;begin begin perform public.vasalopp_reconcile_skierg_session_v2('[]');exception when insufficient_privilege then failed:=true;end;if not failed then raise exception 'denied owner accepted';end if;end$$;
reset role;
do $$begin if has_function_privilege('anon','public.vasalopp_reconcile_skierg_session_v2(jsonb)','execute') or has_function_privilege('service_role','public.vasalopp_reconcile_skierg_session_v2(jsonb)','execute') or not has_function_privilege('authenticated','public.vasalopp_reconcile_skierg_session_v2(jsonb)','execute') then raise exception 'bad ACL';end if;raise notice 'PASS: session ACL';end$$;
