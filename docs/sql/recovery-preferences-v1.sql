-- Additive preferences only. No changes to original training/health tables or policies.
begin;

create function public.vasalopp_recovery_preferences_valid_v1(p jsonb)
returns boolean language plpgsql immutable security invoker set search_path='' as $$
declare k text; v jsonb; src text; b jsonb; n numeric;
 types constant text[]:=array['Lugn distans','Distans med fartvariation','Långpass','Intervaller','Tempo / tröskel','Styrka / teknik','Referenspass','Test / tävling','Uppvärmning','Nedvarvning / återhämtning','Ej klassificerad'];
 sports constant text[]:=array['Längdskidor','SkiErg','Löpning','Rullskidor','Cykel','Styrka','Roddmaskin','Övrigt','Okänd'];
 levels constant text[]:=array['Låg','Medel','Hög','Ej bedömd'];
begin
 if jsonb_typeof(p) is distinct from 'object' or octet_length(p::text)>524288 then return false;end if;
 if not(p ?& array['schema','edits','rules','bands']) or (select count(*) from jsonb_object_keys(p))<>4 or p->'schema' is distinct from '1'::jsonb then return false;end if;
 if jsonb_typeof(p->'edits') is distinct from 'object' or jsonb_typeof(p->'rules') is distinct from 'object' or jsonb_typeof(p->'bands') is distinct from 'object' then return false;end if;
 if (select count(*) from jsonb_object_keys(p->'edits'))>6000 or (select count(*) from jsonb_object_keys(p->'rules'))>1000 or (select count(*) from jsonb_object_keys(p->'bands'))>7 then return false;end if;
 for k,v in select key,value from jsonb_each(p->'edits') loop
  if k !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' or jsonb_typeof(v) is distinct from 'object' then return false;end if;
  if (select count(*) from jsonb_object_keys(v)) not between 1 and 3 or (v-array['type','intensity','rpe'])<>'{}'::jsonb then return false;end if;
  if v?'type' and (jsonb_typeof(v->'type') is distinct from 'string' or not(v->>'type'=any(types))) then return false;end if;
  if v?'intensity' and (jsonb_typeof(v->'intensity') is distinct from 'string' or not(v->>'intensity'=any(levels))) then return false;end if;
  if v?'rpe' then
   if jsonb_typeof(v->'rpe') is distinct from 'number' then return false;end if;
   n:=(v->>'rpe')::numeric;if n<>trunc(n) or n<0 or n>10 then return false;end if;
  end if;
 end loop;
 for k,v in select key,value from jsonb_each(p->'rules') loop
  if length(k)>230 or position('|' in k)=0 or not(split_part(k,'|',1)=any(sports)) or length(btrim(substr(k,position('|' in k)+1)))<1 or k~'[[:cntrl:]]' or jsonb_typeof(v) is distinct from 'string' or not((v#>>'{}')=any(types)) then return false;end if;
 end loop;
 for k,v in select key,value from jsonb_each(p->'bands') loop
  if not(k=any(array['Längdskidor','SkiErg','Löpning','Rullskidor','Cykel','Roddmaskin'])) or jsonb_typeof(v) is distinct from 'object' then return false;end if;
  if (select count(*) from jsonb_object_keys(v)) not between 1 and 3 or (v-array['garmin','concept2','watts'])<>'{}'::jsonb then return false;end if;
  for src,b in select key,value from jsonb_each(v) loop
   if (k<>'SkiErg' and src<>'garmin') or jsonb_typeof(b) is distinct from 'object' then return false;end if;
   if not(b?&array['low','high']) or (select count(*) from jsonb_object_keys(b))<>2 or jsonb_typeof(b->'low') is distinct from 'number' or jsonb_typeof(b->'high') is distinct from 'number' then return false;end if;
   if (b->>'low')::numeric<>trunc((b->>'low')::numeric) or (b->>'high')::numeric<>trunc((b->>'high')::numeric) or (b->>'low')::numeric>=(b->>'high')::numeric then return false;end if;
   if src='watts' then if (b->>'low')::numeric<1 or (b->>'high')::numeric>3000 then return false;end if;
   else if (b->>'low')::numeric<30 or (b->>'high')::numeric>250 then return false;end if;end if;
  end loop;
 end loop;
 return true;
 exception when others then return false;
end $$;
revoke all on function public.vasalopp_recovery_preferences_valid_v1(jsonb) from public,anon,authenticated,service_role;
grant execute on function public.vasalopp_recovery_preferences_valid_v1(jsonb) to authenticated;

create table public.vasalopp_recovery_preferences_v1(
 user_id uuid primary key references auth.users(id) on delete cascade,
 version integer not null check(version>=1),
 prefs jsonb not null check(public.vasalopp_recovery_preferences_valid_v1(prefs)),
 updated_at timestamptz not null default statement_timestamp()
);
alter table public.vasalopp_recovery_preferences_v1 enable row level security;
revoke all on public.vasalopp_recovery_preferences_v1 from public,anon,authenticated,service_role;
grant select on public.vasalopp_recovery_preferences_v1 to authenticated;
grant insert(user_id,version,prefs),update(version,prefs) on public.vasalopp_recovery_preferences_v1 to authenticated;
create policy recovery_prefs_select_v1 on public.vasalopp_recovery_preferences_v1 for select to authenticated using(user_id=(select auth.uid()) and (select public.vasalopp_has_access()));
create policy recovery_prefs_insert_v1 on public.vasalopp_recovery_preferences_v1 for insert to authenticated with check(user_id=(select auth.uid()) and (select public.vasalopp_has_access()));
create policy recovery_prefs_update_v1 on public.vasalopp_recovery_preferences_v1 for update to authenticated using(user_id=(select auth.uid()) and (select public.vasalopp_has_access())) with check(user_id=(select auth.uid()) and (select public.vasalopp_has_access()));

create function public.vasalopp_recovery_preferences_version_v1()
returns trigger language plpgsql security invoker set search_path='' as $$
declare previous jsonb:='{}'::jsonb;
begin
 if auth.uid() is distinct from new.user_id or public.vasalopp_has_access() is distinct from true then raise exception 'access denied' using errcode='42501';end if;
 if tg_op='INSERT' then
  if new.version<>1 then raise exception 'invalid initial version' using errcode='22023';end if;
 else
  if new.user_id is distinct from old.user_id or old.version>=2147483647 or new.version<>old.version+1 then raise exception 'invalid revision' using errcode='22023';end if;
  previous:=old.prefs->'edits';
 end if;
 if not public.vasalopp_recovery_preferences_valid_v1(new.prefs) then raise exception 'invalid preferences' using errcode='22023';end if;
 -- New/changed per-pass annotations must be attached to a completed result owned by this account.
 -- Retain existing unchanged annotations even if the source result is subsequently removed.
 if exists(select 1 from jsonb_each(new.prefs->'edits') e
  where e.value is distinct from previous->e.key and not exists(
   select 1 from public.vasalopp_results r where r.id=e.key::uuid and r.user_id=new.user_id and r.status in ('done','alt','extra')
  )) then raise exception 'invalid result ownership' using errcode='42501';end if;
 new.updated_at:=statement_timestamp();return new;
end $$;
revoke all on function public.vasalopp_recovery_preferences_version_v1() from public,anon,authenticated,service_role;
create trigger enforce_recovery_preferences_v1 before insert or update on public.vasalopp_recovery_preferences_v1 for each row execute function public.vasalopp_recovery_preferences_version_v1();

create function public.vasalopp_recovery_preferences_save_v1(p_owner uuid,p_expected_version integer,p_prefs jsonb)
returns jsonb language plpgsql volatile security invoker set search_path='' as $$
declare uid uuid:=auth.uid(); stored public.vasalopp_recovery_preferences_v1%rowtype;
begin
 if uid is null or p_owner is distinct from uid or public.vasalopp_has_access() is distinct from true then raise exception 'access denied' using errcode='42501';end if;
 if p_expected_version is null or p_expected_version<0 or p_expected_version>=2147483647 or not public.vasalopp_recovery_preferences_valid_v1(p_prefs) then raise exception 'invalid preferences' using errcode='22023';end if;
 if p_expected_version=0 then
  insert into public.vasalopp_recovery_preferences_v1(user_id,version,prefs) values(uid,1,p_prefs)
   on conflict(user_id) do nothing returning * into stored;
 else
  update public.vasalopp_recovery_preferences_v1 set version=p_expected_version+1,prefs=p_prefs
   where user_id=uid and version=p_expected_version returning * into stored;
 end if;
 if not found then return jsonb_build_object('status','conflict');end if;
 return jsonb_build_object('status','saved','row',jsonb_build_object('version',stored.version,'prefs',stored.prefs,'updated_at',stored.updated_at));
end $$;
revoke all on function public.vasalopp_recovery_preferences_save_v1(uuid,integer,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.vasalopp_recovery_preferences_save_v1(uuid,integer,jsonb) to authenticated;
commit;
