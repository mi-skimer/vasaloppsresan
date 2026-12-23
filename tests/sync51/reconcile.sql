\set ON_ERROR_STOP 1
-- Isolated, synthetic values only. Dynamic date stays valid independent of CI execution day.
create function public.fixture_rev(a uuid) returns jsonb language sql as $$
 select jsonb_build_object('details',w.details,'name',w.name,'sport',w.sport,'week',w.week,'season',w.season,'planned_minutes',w.planned_minutes,'result',case when r.id is null then null else jsonb_build_object('id',r.id,'workout_id',r.workout_id,'name',r.name,'sport',r.sport,'actual_minutes',r.actual_minutes,'workout_date',r.workout_date,'status',r.status) end)
 from public.vasalopp_workouts w left join public.vasalopp_results r on r.workout_id=w.id where w.id=a
$$;
create function public.fixture_group(k text,sp text,d date,sec integer) returns jsonb language sql as $$
 select jsonb_build_object('date',d,'seconds',sec,'source_id','garmin-'||k,'name','Synthetic activity','sport',sp,'details',jsonb_build_object('externalSources',jsonb_build_object('garmin',jsonb_build_object('id',k,'role','primary','exactSeconds',sec)),'category','Ej klassificerat','metrics','{}'::jsonb))
$$;
create function public.fixture_season(d date) returns text language sql as $$select y::text||'/'||(y+1)::text from (select extract(isoyear from d)::int-case when extract(week from d)<27 then 1 else 0 end y) t$$;
set role authenticated;
set request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
set fixture.allowed='true';
do $$
declare d date:=(now() at time zone 'Europe/Stockholm')::date; u uuid:=auth.uid();
 w uuid:='00000000-0000-4000-8000-000000000101'; h uuid:='00000000-0000-4000-8000-000000000102'; p uuid:='00000000-0000-4000-8000-000000000103'; g jsonb; rev jsonb; failed boolean;
begin
 insert into public.vasalopp_workouts(id,user_id,source_id,season,week,name,sport,planned_minutes,details) values
 (w,u,'manual-standard',public.fixture_season(d),extract(week from d),'Standardstyrka','Styrka',60,'{"note":"keep","program":"keep","status":"done","actual":60}'),
 (h,u,'manual-old',public.fixture_season(d-7),extract(week from d-7),'Historiskt pass','Stakmaskin',40,'{"note":"old","status":"done","actual":40}'),
 (p,u,'manual-plan',public.fixture_season(d),extract(week from d),'Planerat pass','Löpning',45,'{"status":"","note":"keep"}');
 insert into public.vasalopp_results(id,user_id,workout_id,name,sport,actual_minutes,workout_date,status,notes) values
 (w,u,w,'Standardstyrka','Styrka',60,d,'done','keep result note'),(h,u,h,'Historiskt pass','Stakmaskin',40,d-7,'done','old');
 rev:=public.fixture_rev(w);g:=public.fixture_group('101','Styrka',d,3240);
 if public.vasalopp_reconcile_activity_v1('match',w,rev,g)->>'status'<>'saved' then raise exception 'strength not saved'; end if;
 if not exists(select 1 from public.vasalopp_workouts where id=w and name='Standardstyrka' and planned_minutes=60 and details->>'note'='keep' and details->>'program'='keep' and details->>'actual'='54') or not exists(select 1 from public.vasalopp_results where id=w and actual_minutes=54 and notes='keep result note') then raise exception 'strength altered'; end if;
 failed:=false;begin perform public.vasalopp_reconcile_activity_v1('extra',null,null,g);exception when others then failed:=true;end;if not failed then raise exception 'duplicate accepted';end if;
 failed:=false;begin perform public.vasalopp_reconcile_activity_v1('match',w,rev,public.fixture_group('104','Styrka',d,3600));exception when others then failed:=true;end;if not failed then raise exception 'stale accepted';end if;
 g:=jsonb_build_object('date',d,'seconds',600,'source_id','concept2-201','name','Uppvärmning','sport','Stakmaskin','details',jsonb_build_object('externalSources',jsonb_build_object('garmin',jsonb_build_object('id','102','role','complement'),'concept2',jsonb_build_object('id','201','type','skierg')),'metrics','{}'::jsonb));
 rev:=public.fixture_rev(h);
 perform public.vasalopp_reconcile_activity_v1('history',h,rev,g);
 if public.fixture_rev(h)<>rev then raise exception 'history changed';end if;
 if not exists(select 1 from public.vasalopp_results r join public.vasalopp_workouts w2 on w2.id=r.workout_id where r.name='Historiskt pass' and r.actual_minutes=10 and r.status='extra' and w2.source_id='concept2-201') then raise exception 'warmup missing';end if;
 if (select count(*) from public.vasalopp_workouts a cross join lateral public.vasalopp_match_claims_v1(a.details,a.source_id))<>3 then raise exception 'claim count';end if;
 perform public.vasalopp_reconcile_activity_v1('match',p,public.fixture_rev(p),public.fixture_group('103','Cykel',d,1800));
 if not exists(select 1 from public.vasalopp_results where id=p and status='alt' and sport='Cykel' and actual_minutes=30) then raise exception 'alternative missing';end if;
 failed:=false;begin perform public.vasalopp_reconcile_activity_v1('match',h,public.fixture_rev(h),public.fixture_group('105','Stakmaskin',d,3600));exception when others then failed:=true;end;if not failed then raise exception 'old weekly accepted';end if;
 raise notice 'PASS: existing, duplicate, stale, history, two-source, planned alternative and historical guard';
end $$;
set request.jwt.claim.sub='00000000-0000-4000-8000-000000000002';
do $$
declare failed boolean:=false;d date:=(now() at time zone 'Europe/Stockholm')::date;
begin begin perform public.vasalopp_reconcile_activity_v1('match','00000000-0000-4000-8000-000000000101','{}',public.fixture_group('301','Styrka',d,1200));exception when others then failed:=true;end;if not failed then raise exception 'other owner matched';end if;
 if (select count(*) from public.vasalopp_workouts)<>0 then raise exception 'RLS leak';end if;
 perform public.vasalopp_reconcile_activity_v1('extra',null,null,public.fixture_group('101','Styrka',d,1200));
 if (select count(*) from public.vasalopp_workouts)<>1 then raise exception 'other owners claim incorrectly blocked';end if;
 raise notice 'PASS: other owner isolated';
end $$;
set fixture.allowed='false';
do $$declare failed boolean:=false;begin begin perform public.vasalopp_reconcile_activity_v1('extra',null,null,public.fixture_group('303','Styrka',(now() at time zone 'Europe/Stockholm')::date,1200));exception when insufficient_privilege then failed:=true;end;if not failed then raise exception 'denied owner accepted';end if;end$$;
reset role;
do $$begin if has_function_privilege('anon','public.vasalopp_reconcile_activity_v1(text,uuid,jsonb,jsonb)','execute') or has_function_privilege('service_role','public.vasalopp_reconcile_activity_v1(text,uuid,jsonb,jsonb)','execute') or not has_function_privilege('authenticated','public.vasalopp_reconcile_activity_v1(text,uuid,jsonb,jsonb)','execute') then raise exception 'bad ACL';end if;raise notice 'PASS: denied and ACL';end$$;
