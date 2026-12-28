\set ON_ERROR_STOP 1
set role authenticated;
set request.jwt.claim.sub='00000000-0000-4000-8000-000000005311';
set fixture.allowed='true';
do $$
declare d date:=(now() at time zone 'Europe/Stockholm')::date;u uuid:=auth.uid(); w uuid:='00000000-0000-4000-8000-000000053111';p uuid:='00000000-0000-4000-8000-000000053112';h uuid:='00000000-0000-4000-8000-000000053113';g jsonb; rev jsonb; sep jsonb; bad jsonb; failed boolean; rows_before integer; total_before integer;
begin
 insert into public.vasalopp_workouts(id,user_id,source_id,season,week,name,sport,planned_minutes,details) values
 (w,u,'manual-ski',public.fixture_season(d),extract(week from d),'Stakpass demo','Skidor stakning',55,'{"note":"keep","program":"keep","status":"done","actual":64,"metrics":{"rpe":4}}'),
 (p,u,'planned-ski',public.fixture_season(d),extract(week from d),'Planerat stakpass','Skidor stakning',45,'{"status":"","note":"keep"}'),
 (h,u,'ski-history',public.fixture_season(d-7),extract(week from d-7),'Historiskt','Skidor klassiskt',45,'{"status":"done","actual":45}');
 insert into public.vasalopp_results(id,user_id,workout_id,name,sport,actual_minutes,workout_date,status,notes) values (w,u,w,'Stakpass demo','Skidor stakning',64,d,'done','keep result note'),(h,u,h,'Historiskt','Skidor klassiskt',45,d-7,'done','history');
 g:=public.fixture_group('53101','Skidor klassiskt',d,3840);rev:=public.fixture_rev(w);
 sep:=jsonb_build_object('confirmed',true,'candidates',jsonb_build_array(jsonb_build_object('target',w,'result',w,'name','Stakpass demo','sport','Skidor stakning','minutes',64,'date',d,'status','done')));
 rows_before:=(select count(*) from public.vasalopp_workouts);total_before:=(select sum(actual_minutes) from public.vasalopp_results);
 for bad in select x from unnest(array[null::jsonb,'{"confirmed":false}'::jsonb,jsonb_set(sep,'{candidates,0,minutes}','63'),jsonb_set(sep,'{candidates,0,status}','"alt"')]) x loop
   failed:=false;begin perform public.vasalopp_reconcile_activity_v3('match',p,public.fixture_rev(p),g,bad);exception when others then failed:=true;end;if not failed then raise exception 'missing or stale confirmation accepted';end if;
 end loop;
 failed:=false;begin perform public.vasalopp_reconcile_activity_v3('match',w,rev,g,sep);exception when others then failed:=true;end;if not failed then raise exception 'unexpected confirmation accepted';end if;
 failed:=false;begin perform public.vasalopp_reconcile_activity_v3('extra',null,null,g,null);exception when others then failed:=true;end;if not failed then raise exception 'extra bypassed';end if;
 failed:=false;begin perform public.vasalopp_reconcile_activity_v3('history',h,public.fixture_rev(h),g,null);exception when others then failed:=true;end;if not failed then raise exception 'history bypassed';end if;
 update public.vasalopp_results set actual_minutes=65 where id=w;
 failed:=false;begin perform public.vasalopp_reconcile_activity_v3('match',p,public.fixture_rev(p),g,sep);exception when others then failed:=true;end;if not failed then raise exception 'changed candidate accepted';end if;
 update public.vasalopp_results set actual_minutes=64 where id=w;
 if public.fixture_rev(w)<>rev or (select count(*) from public.vasalopp_workouts)<>rows_before or (select sum(actual_minutes) from public.vasalopp_results)<>total_before then raise exception 'failed attempts modified records';end if;
 if public.vasalopp_reconcile_activity_v3('match',p,public.fixture_rev(p),g,sep)->>'status'<>'saved' then raise exception 'explicit alternative rejected';end if;
 if public.fixture_rev(w)<>rev or (select sum(actual_minutes) from public.vasalopp_results)<>total_before+64 or not exists(select 1 from public.vasalopp_workouts where id=p and details->'reconciliation'->>'separateActivityConfirmed'='true' and details->'reconciliation'->'comparedResultIds'=jsonb_build_array(w::text)) then raise exception 'original pass or time or audit incorrect';end if;
 failed:=false;begin perform public.vasalopp_reconcile_activity_v3('extra',null,null,g,sep);exception when others then failed:=true;end;if not failed then raise exception 'duplicate source accepted';end if;
 perform public.vasalopp_reconcile_activity_v3('history',h,public.fixture_rev(h),public.fixture_group('53102','Skidor klassiskt',d,3840),sep);
 perform public.vasalopp_reconcile_activity_v3('extra',null,null,public.fixture_group('53103','Skidor klassiskt',d,3840),sep);
 if public.fixture_rev(w)<>rev or (select sum(actual_minutes) from public.vasalopp_results)<>total_before+192 then raise exception 'explicit history or extra incorrect';end if;
 perform public.vasalopp_reconcile_activity_v3('match',w,rev,public.fixture_group('53104','Skidor klassiskt',d,3840),null);
 if (select sum(actual_minutes) from public.vasalopp_results)<>total_before+192 or not exists(select 1 from public.vasalopp_workouts where id=w and details->>'note'='keep' and details->'externalSources'->'garmin'->>'id'='53104') then raise exception 'recommended match altered time or old data';end if;
 failed:=false;begin perform public.vasalopp_reconcile_activity_v3('extra',null,null,public.fixture_group('53105','Skidor klassiskt',d,3840),sep);exception when others then failed:=true;end;if not failed then raise exception 'stale confirmation accepted after candidate linked';end if;
 raise notice 'PASS: explicit planned/history/extra, missing/stale/unexpected rejected, exact candidate snapshot, unchanged original, same-source duplicate, recommended zero extra time';
end $$;
set request.jwt.claim.sub='00000000-0000-4000-8000-000000005312';
do $$declare d date:=(now() at time zone 'Europe/Stockholm')::date;failed boolean:=false;begin
 begin perform public.vasalopp_reconcile_activity_v3('match','00000000-0000-4000-8000-000000053111','{}',public.fixture_group('53101','Skidor klassiskt',d,3840),null);exception when others then failed:=true;end;if not failed then raise exception 'other owner matched';end if;
 if (select count(*) from public.vasalopp_workouts)<>0 then raise exception 'RLS leak';end if;
 perform public.vasalopp_reconcile_activity_v3('extra',null,null,public.fixture_group('53101','Skidor klassiskt',d,3840),null);
end $$;
set fixture.allowed='false';
do $$declare failed boolean:=false;begin begin perform public.vasalopp_reconcile_activity_v3('extra',null,null,public.fixture_group('53105','Skidor klassiskt',(now() at time zone 'Europe/Stockholm')::date,1200),null);exception when insufficient_privilege then failed:=true;end;if not failed then raise exception 'denied owner accepted';end if;end$$;
reset role;
do $$begin if has_function_privilege('anon','public.vasalopp_reconcile_activity_v3(text,uuid,jsonb,jsonb,jsonb)','execute') or has_function_privilege('service_role','public.vasalopp_reconcile_activity_v3(text,uuid,jsonb,jsonb,jsonb)','execute') or not has_function_privilege('authenticated','public.vasalopp_reconcile_activity_v3(text,uuid,jsonb,jsonb,jsonb)','execute') then raise exception 'bad ACL';end if;raise notice 'PASS: denied and ACL';end$$;
