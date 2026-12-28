-- Additive transaction; original v1 RPC and all tables, RLS, triggers and grants unchanged.
create function public.vasalopp_reconcile_skierg_session_v2(p_parts jsonb)
returns jsonb language plpgsql security invoker set search_path to '' set lock_timeout to '5s' as $$
declare
 uid uuid:=auth.uid(); n integer; x jsonb; grp jsonb; det jsonb; meta jsonb; session_meta jsonb;
 d date; session_date date; sec numeric; mins integer; sid text; nm text; mode text; target uuid;
 wk integer; yr integer; sy text; stat text; w public.vasalopp_workouts%rowtype; r public.vasalopp_results%rowtype;
 rc integer; rev jsonb; new_id uuid; c_count integer; g_count integer:=0; claim_count integer;
 total numeric:=0; declared_total numeric; gid text; old_claims bigint; final_claims bigint;
 claims text[]:='{}'; selected uuid[]:='{}'; saved uuid[]:='{}'; indexes integer[]:='{}'; idx integer;
begin
 if uid is null or not coalesce(public.vasalopp_has_access(),false) then raise exception 'Access denied' using errcode='42501'; end if;
 if jsonb_typeof(p_parts) is distinct from 'array' or length(p_parts::text)>524288 then raise exception 'Invalid session'; end if;
 n:=jsonb_array_length(p_parts); if n not between 2 and 5 then raise exception 'Invalid part count'; end if;
 -- Exact source identity / session invariants before any write.
 for x in select value from jsonb_array_elements(p_parts) loop
  grp:=x->'group'; det:=grp->'details'; meta:=det->'externalSources'; session_meta:=det->'sessionMatch';
  if jsonb_typeof(x) is distinct from 'object' or jsonb_typeof(grp) is distinct from 'object' or jsonb_typeof(det) is distinct from 'object'
    or jsonb_typeof(meta) is distinct from 'object' or jsonb_typeof(det->'metrics') is distinct from 'object' or jsonb_typeof(session_meta) is distinct from 'object' then raise exception 'Invalid part'; end if;
  mode:=x->>'mode'; target:=(x->>'target')::uuid; d:=(grp->>'date')::date; sec:=(grp->>'seconds')::numeric; sid:=grp->>'source_id'; nm:=grp->>'name';
  if mode is null or mode not in ('match','history','extra')
   or (mode='extra' and (target is not null or x->'expected' is distinct from 'null'::jsonb))
   or (mode<>'extra' and (target is null or jsonb_typeof(x->'expected') is distinct from 'object'))
   or d is null or d not between (now() at time zone 'Europe/Stockholm')::date-13 and (now() at time zone 'Europe/Stockholm')::date
   or sec is null or sec<=0 or sec>86400 or sid is null or sid !~ '^concept2-[0-9]{1,20}$'
   or nm is null or length(nm) not between 1 and 160 or grp->>'sport' is distinct from 'Stakmaskin'
   or coalesce(meta->'concept2'->>'type','')<>'skierg'
   or (meta->'concept2'->>'exactSeconds')::numeric is distinct from sec
   or meta->'concept2'->>'date' is distinct from d::text
   or session_meta->>'version' is distinct from '5.2.0' or session_meta->>'scope' is distinct from 'whole-session'
   or (session_meta->>'partCount')::int is distinct from n
   or coalesce(session_meta->>'garminActivityId','') !~ '^[0-9]{1,20}$'
   or exists(select 1 from jsonb_object_keys(meta) k where k not in ('garmin','concept2')) then raise exception 'Invalid source'; end if;
  idx:=(session_meta->>'partIndex')::integer;
  if idx is null or idx not between 1 and n or idx=any(indexes) then raise exception 'Invalid part index'; end if;
  indexes:=array_append(indexes,idx);
  if session_date is null then session_date:=d; gid:=session_meta->>'garminActivityId'; declared_total:=(session_meta->>'totalConceptSeconds')::numeric; end if;
  if d<>session_date or gid is distinct from session_meta->>'garminActivityId' or declared_total is distinct from (session_meta->>'totalConceptSeconds')::numeric then raise exception 'Inconsistent session'; end if;
  total:=total+sec;
  select count(*) into c_count from public.vasalopp_match_claims_v1(det,null) c where c.source='concept2';
  if c_count<>1 or not exists(select 1 from public.vasalopp_match_claims_v1(det,null) c where c.source||'-'||c.external_id=sid) then raise exception 'Invalid Concept2 identity'; end if;
  if meta?'garmin' then
   if meta->'garmin'->>'scope' is distinct from 'whole-session' or meta->'garmin'->>'role' is distinct from 'complement'
    or not exists(select 1 from public.vasalopp_match_claims_v1(det,null) c where c.source='garmin' and c.external_id=gid)
    or (select count(*) from public.vasalopp_match_claims_v1(det,null) c where c.source='garmin')<>1 then raise exception 'Invalid Garmin scope'; end if;
   g_count:=g_count+1;
  end if;
  if sid=any(claims) then raise exception 'Duplicate Concept2 source'; end if; claims:=array_append(claims,sid);
  if mode='match' then if target=any(selected) then raise exception 'Duplicate target'; end if; selected:=array_append(selected,target); end if;
 end loop;
 if g_count<>1 or total>86400 or total is distinct from declared_total then raise exception 'Invalid session total'; end if;
 claims:=array_append(claims,'garmin-'||gid);
 -- Compatible with automatic import lock order; all parts commit or none.
 lock table public.vasalopp_workouts,public.vasalopp_results in share row exclusive mode;
 select count(*) into old_claims from public.vasalopp_workouts a cross join lateral public.vasalopp_match_claims_v1(a.details,a.source_id) c where a.user_id=uid;
 if exists(select 1 from public.vasalopp_workouts a cross join lateral public.vasalopp_match_claims_v1(a.details,a.source_id) c where a.user_id=uid and c.source||'-'||c.external_id=any(claims)) then raise exception 'Source already linked'; end if;
 -- An unlinked, same-date, similarly long manual SkiErg result must be explicitly matched, not duplicated.
 if exists(select 1 from public.vasalopp_results z join public.vasalopp_workouts a on a.id=z.workout_id and a.user_id=z.user_id
  cross join lateral jsonb_array_elements(p_parts) v
  where z.user_id=uid and z.workout_date=session_date and regexp_replace(lower(btrim(z.sport)),'[[:space:]]+','','g') in ('skierg','stakmaskin','stakmadskin')
  and not (a.id=any(selected)) and not exists(select 1 from public.vasalopp_match_claims_v1(a.details,a.source_id))
  and coalesce(a.details->'externalSources','{}'::jsonb)='{}'::jsonb
  and abs(z.actual_minutes-(v->'group'->>'seconds')::numeric/60)<=greatest(3,greatest(z.actual_minutes,(v->'group'->>'seconds')::numeric/60)*.08)) then raise exception 'An existing manual part must be matched'; end if;
 wk:=extract(week from session_date)::integer; yr:=extract(isoyear from session_date)::integer; if wk<27 then yr:=yr-1; end if; sy:=yr::text||'/'||(yr+1)::text;
 for x in select value from jsonb_array_elements(p_parts) loop
  grp:=x->'group'; det:=grp->'details'; sid:=grp->>'source_id'; nm:=grp->>'name'; sec:=(grp->>'seconds')::numeric; mins:=greatest(1,round(sec/60)::integer);
  mode:=x->>'mode'; target:=(x->>'target')::uuid;
  if mode<>'extra' then
   select * into w from public.vasalopp_workouts a where a.id=target and a.user_id=uid;
   if not found then raise exception 'Target unavailable'; end if;
   select count(*) into rc from public.vasalopp_results a where a.workout_id=w.id and a.user_id=uid;
   if rc>1 then raise exception 'Ambiguous target'; end if;
   select * into r from public.vasalopp_results a where a.workout_id=w.id and a.user_id=uid;
   rev:=jsonb_build_object('details',w.details,'name',w.name,'sport',w.sport,'week',w.week,'season',w.season,'planned_minutes',w.planned_minutes,'result',case when rc=1 then jsonb_build_object('id',r.id,'workout_id',r.workout_id,'name',r.name,'sport',r.sport,'actual_minutes',r.actual_minutes,'workout_date',r.workout_date,'status',r.status) else null end);
   if rev is distinct from x->'expected' then raise exception 'Target changed'; end if;
   if mode='history' then
    if rc<>1 or r.workout_date>=session_date or regexp_replace(lower(btrim(r.sport)),'[[:space:]]+','','g') not in ('skierg','stakmaskin','stakmadskin') or r.status not in ('done','alt','extra') then raise exception 'Invalid historic template'; end if;
    nm:=w.name;
   else
    if w.week<>wk or w.season<>sy or jsonb_typeof(w.details) is distinct from 'object'
     or coalesce(w.details->'externalSources','{}'::jsonb)<>'{}'::jsonb or exists(select 1 from public.vasalopp_match_claims_v1(w.details,w.source_id))
     or (rc=1 and (r.workout_date<>session_date or regexp_replace(lower(btrim(r.sport)),'[[:space:]]+','','g') not in ('skierg','stakmaskin','stakmadskin') or r.status not in ('done','alt','extra')
      or abs(r.actual_minutes-sec/60)>greatest(3,greatest(r.actual_minutes,sec/60)*.08)))
     or (rc=0 and (coalesce(w.details->>'status','')<>'' or regexp_replace(lower(btrim(w.sport)),'[[:space:]]+','','g') not in ('skierg','stakmaskin','stakmadskin'))) then raise exception 'Invalid weekly target'; end if;
    stat:=case when rc=1 then r.status else 'done' end; new_id:=w.id;
    -- Keep original sport/name/notes/status; do not overwrite a manual classification or unrelated data.
    update public.vasalopp_workouts a set details=w.details||jsonb_build_object('actual',mins,'date',session_date,'status',stat,
     'externalSources',det->'externalSources','sessionMatch',det->'sessionMatch',
     'metrics',case when jsonb_typeof(w.details->'metrics')='object' then w.details->'metrics' else '{}'::jsonb end||jsonb_strip_nulls(det->'metrics'),
     'actualWorkoutName',grp->>'name','category',coalesce(w.details->>'category',det->>'category'),
     'reconciliation',jsonb_build_object('version','5.2.0','previousMinutes',case when rc=1 then r.actual_minutes else null end,'sourceSeconds',sec))
    where a.id=w.id and a.user_id=uid;
    if rc=1 then
     if r.actual_minutes<>mins then update public.vasalopp_results a set actual_minutes=mins where a.id=r.id and a.user_id=uid; end if;
    else insert into public.vasalopp_results(id,user_id,workout_id,name,sport,actual_minutes,workout_date,status,notes)
      values(w.id,uid,w.id,w.name,'Stakmaskin',mins,session_date,stat,nullif(w.details->>'note','')); end if;
   end if;
  end if;
  if mode in ('history','extra') then
   insert into public.vasalopp_workouts(user_id,source_id,season,week,name,sport,planned_minutes,details)
   values(uid,sid,sy,wk,nm,'Stakmaskin',0,det||jsonb_build_object('id',sid,'date',session_date,'name',nm,'sport','Stakmaskin','week',wk,'status','extra','actual',mins,'planned','0','alternative','','details','','note','','actualWorkoutName',grp->>'name','reconciliation',jsonb_build_object('version','5.2.0','sourceSeconds',sec))) returning id into new_id;
   insert into public.vasalopp_results(id,user_id,workout_id,name,sport,actual_minutes,workout_date,status) values(new_id,uid,new_id,nm,'Stakmaskin',mins,session_date,'extra');
  end if;
  saved:=array_append(saved,new_id);
 end loop;
 select count(*) into final_claims from public.vasalopp_workouts a cross join lateral public.vasalopp_match_claims_v1(a.details,a.source_id) c where a.user_id=uid;
 if final_claims<>old_claims+n+1 or (select count(*) from public.vasalopp_workouts a cross join lateral public.vasalopp_match_claims_v1(a.details,a.source_id) c where a.user_id=uid and c.source||'-'||c.external_id=any(claims))<>n+1
  or exists(select 1 from public.vasalopp_workouts a cross join lateral public.vasalopp_match_claims_v1(a.details,a.source_id) c where a.user_id=uid and c.source||'-'||c.external_id=any(claims) group by c.source,c.external_id having count(*)<>1)
  or (select count(*) from public.vasalopp_results a where a.user_id=uid and a.workout_id=any(saved))<>n then raise exception 'Session invariant failed'; end if;
 return jsonb_build_object('status','saved');
end
$$;
revoke all on function public.vasalopp_reconcile_skierg_session_v2(jsonb) from public,anon,service_role;
grant execute on function public.vasalopp_reconcile_skierg_session_v2(jsonb) to authenticated;
