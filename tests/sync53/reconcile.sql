\set ON_ERROR_STOP 1
set role authenticated;
set request.jwt.claim.sub='00000000-0000-4000-8000-000000000053';
set fixture.allowed='true';
do $$
declare d date:=(now() at time zone 'Europe/Stockholm')::date;u uuid:=auth.uid(); w uuid:='00000000-0000-4000-8000-000000000531';p uuid:='00000000-0000-4000-8000-000000000532';s uuid:='00000000-0000-4000-8000-000000000533';h uuid:='00000000-0000-4000-8000-000000000534';g jsonb; rev jsonb; failed boolean; rows_before integer; total_before integer;
begin
 insert into public.vasalopp_workouts(id,user_id,source_id,season,week,name,sport,planned_minutes,details) values
 (w,u,'manual-ski',public.fixture_season(d),extract(week from d),'Stakpass demo','Skidor stakning',55,'{"note":"keep","program":"keep","status":"done","actual":64,"actualWorkoutName":"keep actual name","metrics":{"rpe":4}}'),
 (p,u,'planned-ski',public.fixture_season(d),extract(week from d),'Planerat stakpass','Skidor stakning',45,'{"status":"","note":"keep"}'),
 (s,u,'skate-old',public.fixture_season(d),extract(week from d),'Skejt','Skidor skejt',64,'{"status":"done","actual":64}'),
 (h,u,'ski-history',public.fixture_season(d-7),extract(week from d-7),'Historiskt','Skidor klassiskt',45,'{"status":"done","actual":45}');
 insert into public.vasalopp_results(id,user_id,workout_id,name,sport,actual_minutes,workout_date,status,notes) values (w,u,w,'Stakpass demo','Skidor stakning',64,d,'done','keep result note'),(s,u,s,'Skejt','Skidor skejt',64,d,'done','skate'),(h,u,h,'Historiskt','Skidor klassiskt',45,d-7,'done','history');
 g:=public.fixture_group('5301','Skidor klassiskt',d,3840);g:=jsonb_set(g,'{details,metrics}','{"hr":126}'::jsonb);rev:=public.fixture_rev(w);
 rows_before:=(select count(*) from public.vasalopp_workouts);total_before:=(select sum(actual_minutes) from public.vasalopp_results);
 failed:=false;begin perform public.vasalopp_reconcile_activity_v2('extra',null,null,g);exception when others then failed:=true;end;if not failed then raise exception 'duplicate manual time accepted as extra';end if;
 failed:=false;begin perform public.vasalopp_reconcile_activity_v2('match',p,public.fixture_rev(p),g);exception when others then failed:=true;end;if not failed then raise exception 'duplicate manual time assigned elsewhere';end if;
 failed:=false;begin perform public.vasalopp_reconcile_activity_v2('history',h,public.fixture_rev(h),g);exception when others then failed:=true;end;if not failed then raise exception 'duplicate manual time accepted as history template';end if;
 failed:=false;begin perform public.vasalopp_reconcile_activity_v2('match',w,'{}',g);exception when others then failed:=true;end;if not failed or public.fixture_rev(w)<>rev then raise exception 'stale revision accepted';end if;
 if public.vasalopp_reconcile_activity_v2('match',w,rev,g)->>'status'<>'saved' then raise exception 'save rejected';end if;
 if not exists(select 1 from public.vasalopp_workouts where id=w and sport='Skidor stakning' and name='Stakpass demo' and planned_minutes=55 and details->>'program'='keep' and details->>'note'='keep' and details->>'actualWorkoutName'='keep actual name' and details->'metrics'->>'rpe'='4' and details->'metrics'->>'hr'='126' and details->'externalSources'->'garmin'->>'id'='5301') or not exists(select 1 from public.vasalopp_results where id=w and sport='Skidor stakning' and actual_minutes=64 and status='done' and notes='keep result note') then raise exception 'existing metadata altered';end if;
 if (select count(*) from public.vasalopp_workouts)<>rows_before or (select sum(actual_minutes) from public.vasalopp_results)<>total_before then raise exception 'double counted';end if;
 failed:=false;begin perform public.vasalopp_reconcile_activity_v2('extra',null,null,g);exception when others then failed:=true;end;if not failed then raise exception 'repeat source accepted';end if;
 failed:=false;begin perform public.vasalopp_reconcile_activity_v2('match',s,public.fixture_rev(s),public.fixture_group('5302','Skidor klassiskt',d,3840));exception when others then failed:=true;end;if not failed then raise exception 'incompatible skate accepted';end if;
 perform public.vasalopp_reconcile_activity_v2('match',p,public.fixture_rev(p),public.fixture_group('5303','Skidor klassiskt',d,1800));
 if not exists(select 1 from public.vasalopp_results where id=p and sport='Skidor stakning' and status='done' and actual_minutes=30) then raise exception 'planned sport not preserved';end if;
 raise notice 'PASS: cross-compatible existing and planned, original data and source claim, guard, stale revision, incompatibility';
end $$;
set request.jwt.claim.sub='00000000-0000-4000-8000-000000000054';
do $$ declare d date:=(now() at time zone 'Europe/Stockholm')::date;failed boolean:=false;begin
 begin perform public.vasalopp_reconcile_activity_v2('match','00000000-0000-4000-8000-000000000531','{}',public.fixture_group('5301','Skidor klassiskt',d,3840));exception when others then failed:=true;end;if not failed then raise exception 'other owner matched';end if;
 if (select count(*) from public.vasalopp_workouts)<>0 then raise exception 'RLS leak';end if;
 perform public.vasalopp_reconcile_activity_v2('extra',null,null,public.fixture_group('5301','Skidor klassiskt',d,3840));
end $$;
set fixture.allowed='false';
do $$declare failed boolean:=false;begin begin perform public.vasalopp_reconcile_activity_v2('extra',null,null,public.fixture_group('5305','Skidor klassiskt',(now() at time zone 'Europe/Stockholm')::date,1200));exception when insufficient_privilege then failed:=true;end;if not failed then raise exception 'denied owner accepted';end if;end$$;
reset role;
do $$begin if has_function_privilege('anon','public.vasalopp_reconcile_activity_v2(text,uuid,jsonb,jsonb)','execute') or has_function_privilege('service_role','public.vasalopp_reconcile_activity_v2(text,uuid,jsonb,jsonb)','execute') or not has_function_privilege('authenticated','public.vasalopp_reconcile_activity_v2(text,uuid,jsonb,jsonb)','execute') then raise exception 'bad ACL';end if;raise notice 'PASS: denied and ACL';end$$;
