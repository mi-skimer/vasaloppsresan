-- Additive v3, no table/policy/trigger/old RPC changes.
create function public.vasalopp_reconcile_activity_v3(p_mode text,p_target uuid,p_expected jsonb,p_group jsonb,p_separate jsonb)
returns jsonb language plpgsql security invoker set search_path to '' set lock_timeout to '5s' as $$
declare
 uid uuid:=auth.uid();
 w public.vasalopp_workouts%rowtype;
 r public.vasalopp_results%rowtype;
 rc integer; d date; sec numeric; mins integer; wk integer; yr integer; sy text;
 sid text; nm text; source_nm text; sp text; det jsonb; rev jsonb; stat text;
 source_count integer; new_id uuid; old_claims bigint; final_claims bigint; classic boolean; effective_sp text; guarded uuid[]; compared jsonb; needs_separate boolean; separate_audit jsonb;
begin
 if uid is null or not coalesce(public.vasalopp_has_access(),false) then raise exception 'Access denied' using errcode='42501'; end if;
 if p_mode is null or p_mode not in ('match','history','extra') or jsonb_typeof(p_group) is distinct from 'object' or jsonb_typeof(p_group->'details') is distinct from 'object' then raise exception 'Invalid match'; end if;
 d:=(p_group->>'date')::date; sec:=(p_group->>'seconds')::numeric;
 sid:=p_group->>'source_id'; nm:=p_group->>'name'; source_nm:=nm; sp:=p_group->>'sport'; det:=p_group->'details';
 if d is null or d not between (now() at time zone 'Europe/Stockholm')::date-13 and (now() at time zone 'Europe/Stockholm')::date
 or sec is null or sec<=0 or sec>86400 or sid is null or sid !~ '^(garmin|concept2)-[0-9]{1,20}$'
 or nm is null or length(nm) not between 1 and 160 or sp is null or length(sp) not between 1 and 80
 or jsonb_typeof(det->'externalSources') is distinct from 'object'
 or jsonb_typeof(det->'metrics') is distinct from 'object' then raise exception 'Invalid source'; end if;
 if exists(select 1 from jsonb_object_keys(det->'externalSources') k where k not in ('garmin','concept2')) then raise exception 'Unsupported source'; end if;
 select count(*) into source_count from public.vasalopp_match_claims_v1(det,null);
 if source_count not in (1,2) or not exists(select 1 from public.vasalopp_match_claims_v1(det,null) c where c.source||'-'||c.external_id=sid)
 or (source_count=2 and (sid not like 'concept2-%' or coalesce(det->'externalSources'->'garmin'->>'role','')<>'complement' or not exists(select 1 from public.vasalopp_match_claims_v1(det,null) c where c.source='garmin')))
 or (sid like 'concept2-%' and (sp<>'Stakmaskin' or coalesce(det->'externalSources'->'concept2'->>'type','')<>'skierg'))
 then raise exception 'Invalid source group'; end if;
 -- Same lock ordering and mode as the existing automatic-import transaction.
 lock table public.vasalopp_workouts,public.vasalopp_results in share row exclusive mode;
 select count(*) into old_claims from public.vasalopp_workouts a cross join lateral public.vasalopp_match_claims_v1(a.details,a.source_id) c where a.user_id=uid;
 if exists(select 1 from public.vasalopp_workouts a cross join lateral public.vasalopp_match_claims_v1(a.details,a.source_id) c join public.vasalopp_match_claims_v1(det,null) n on n.source=c.source and n.external_id=c.external_id where a.user_id=uid) then raise exception 'Source already linked'; end if;
 wk:=extract(week from d)::integer; yr:=extract(isoyear from d)::integer;
 if wk<27 then yr:=yr-1; end if; sy:=yr::text||'/'||(yr+1)::text; mins:=greatest(1,round(sec/60)::integer);
 classic:=source_count=1 and sid like 'garmin-%' and sp in ('Skidor klassiskt','Skidor stakning');
 effective_sp:=sp;
 -- Under the same transaction lock, require fresh, exact explicit confirmation before allowing a distinct activity in the presence of a probable match.
 if classic then
  select array_agg(distinct rr.workout_id),jsonb_agg(jsonb_build_object('target',rr.workout_id,'result',rr.id,'name',ww.name,'sport',rr.sport,'minutes',rr.actual_minutes,'date',rr.workout_date,'status',rr.status) order by rr.workout_id,rr.id) into guarded,compared
  from public.vasalopp_results rr join public.vasalopp_workouts ww on ww.id=rr.workout_id and ww.user_id=rr.user_id
  where rr.user_id=uid and rr.workout_date=d and rr.sport in ('Skidor klassiskt','Skidor stakning') and rr.status in ('done','alt','extra')
   and jsonb_typeof(ww.details)='object' and coalesce(ww.details->'externalSources','{}'::jsonb)='{}'::jsonb
   and not exists(select 1 from public.vasalopp_match_claims_v1(ww.details,ww.source_id))
   and abs(sec/60-rr.actual_minutes)<=greatest(3,greatest(sec/60,rr.actual_minutes)*0.08);
 end if;
 needs_separate:=coalesce(cardinality(guarded),0)>0 and not (p_mode='match' and coalesce(p_target=any(guarded),false));
 if needs_separate then
  if p_separate is distinct from jsonb_build_object('confirmed',true,'candidates',compared) then raise exception 'Separate activity confirmation missing or comparison changed'; end if;
  separate_audit:=jsonb_build_object('separateActivityConfirmed',true,'comparedResultIds',(select jsonb_agg(x->>'result') from jsonb_array_elements(compared) x));
 else
  if p_separate is not null then raise exception 'Unexpected or stale separate activity confirmation'; end if;
  separate_audit:='{}'::jsonb;
 end if;
 if p_mode='extra' then
  if p_target is not null or p_expected is not null then raise exception 'Unexpected target'; end if;
 else
  if p_target is null or jsonb_typeof(p_expected) is distinct from 'object' then raise exception 'Target required'; end if;
  select * into w from public.vasalopp_workouts a where a.id=p_target and a.user_id=uid;
  if not found then raise exception 'Target unavailable'; end if;
  select count(*) into rc from public.vasalopp_results a where a.workout_id=w.id and a.user_id=uid;
  if rc>1 then raise exception 'Ambiguous target'; end if;
  select * into r from public.vasalopp_results a where a.workout_id=w.id and a.user_id=uid;
  rev:=jsonb_build_object('details',w.details,'name',w.name,'sport',w.sport,'week',w.week,'season',w.season,'planned_minutes',w.planned_minutes,'result',case when rc=1 then jsonb_build_object('id',r.id,'workout_id',r.workout_id,'name',r.name,'sport',r.sport,'actual_minutes',r.actual_minutes,'workout_date',r.workout_date,'status',r.status) else null end);
  if rev is distinct from p_expected then raise exception 'Target changed'; end if;
  if p_mode='history' then
   if rc<>1 or r.workout_date>=d or r.sport<>sp or r.status not in ('done','alt','extra') then raise exception 'Invalid historic template'; end if;
   nm:=w.name;
  else
   if ((w.week<>wk or w.season<>sy) and not (classic and rc=1 and r.workout_date=d and r.sport in ('Skidor klassiskt','Skidor stakning'))) or jsonb_typeof(w.details) is distinct from 'object'
   or coalesce(w.details->'externalSources','{}'::jsonb)<>'{}'::jsonb
   or exists(select 1 from public.vasalopp_match_claims_v1(w.details,w.source_id))
   or (rc=1 and (r.workout_date<>d or (r.sport<>sp and not (classic and r.sport in ('Skidor klassiskt','Skidor stakning'))) or r.status not in ('done','alt','extra')))
   or (rc=0 and coalesce(w.details->>'status','')<>'')
   then raise exception 'Invalid weekly target'; end if;
   effective_sp:=case when rc=1 then r.sport when classic and w.sport in ('Skidor klassiskt','Skidor stakning') then w.sport else sp end;
   stat:=case when rc=1 then r.status when w.sport=effective_sp then 'done' else 'alt' end;
   nm:=w.name; new_id:=w.id;
   update public.vasalopp_workouts a set details=w.details||jsonb_build_object(
    'actual',mins,'date',d,'status',stat,'externalSources',det->'externalSources',
    'metrics',case when jsonb_typeof(w.details->'metrics')='object' then w.details->'metrics' else '{}'::jsonb end || jsonb_strip_nulls(det->'metrics'),
    'actualWorkoutName',case when classic and rc=1 then coalesce(nullif(w.details->>'actualWorkoutName',''),source_nm) else source_nm end,'category',coalesce(w.details->>'category',det->>'category'),
    'reconciliation',jsonb_build_object('version','5.3.1','previousMinutes',case when rc=1 then r.actual_minutes else null end,'sourceSeconds',sec)||separate_audit)
    ||case when stat='alt' and not (classic and rc=1) then jsonb_build_object('alternative',effective_sp) else '{}'::jsonb end
   where a.id=w.id and a.user_id=uid;
   if rc=1 then
    update public.vasalopp_results a set actual_minutes=mins where a.id=r.id and a.user_id=uid;
   else
    insert into public.vasalopp_results(id,user_id,workout_id,name,sport,actual_minutes,workout_date,status,notes)
    values(w.id,uid,w.id,nm,effective_sp,mins,d,stat,nullif(w.details->>'note',''));
   end if;
  end if;
 end if;
 if p_mode in ('history','extra') then
  insert into public.vasalopp_workouts(user_id,source_id,season,week,name,sport,planned_minutes,details)
  values(uid,sid,sy,wk,nm,sp,0,det||jsonb_build_object('id',sid,'date',d,'name',nm,'sport',sp,'week',wk,'status','extra','actual',mins,'planned','0','alternative','','details','','note','','actualWorkoutName',source_nm,'reconciliation',jsonb_build_object('version','5.3.1','sourceSeconds',sec)||separate_audit))
  returning id into new_id;
  insert into public.vasalopp_results(id,user_id,workout_id,name,sport,actual_minutes,workout_date,status)
  values(new_id,uid,new_id,nm,sp,mins,d,'extra');
 end if;
 select count(*) into final_claims from public.vasalopp_workouts a cross join lateral public.vasalopp_match_claims_v1(a.details,a.source_id) c where a.user_id=uid;
 if final_claims<>old_claims+source_count or
 exists(select 1 from public.vasalopp_workouts a cross join lateral public.vasalopp_match_claims_v1(a.details,a.source_id) c join public.vasalopp_match_claims_v1(det,null) n on n.source=c.source and n.external_id=c.external_id where a.user_id=uid group by c.source,c.external_id having count(*)<>1) or
 (select count(*) from public.vasalopp_results a where a.user_id=uid and a.workout_id=new_id)<>1 then raise exception 'Match invariant failed'; end if;
 return jsonb_build_object('status','saved');
end
$$;
revoke all on function public.vasalopp_reconcile_activity_v3(text,uuid,jsonb,jsonb,jsonb) from public,anon,service_role;
grant execute on function public.vasalopp_reconcile_activity_v3(text,uuid,jsonb,jsonb,jsonb) to authenticated;
