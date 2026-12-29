-- Additive, isolated week-draft storage. Never writes workouts, results, profile or health.
begin;
create function public.vasalopp_valid_week_draft_v1(p_week_start date,p_draft jsonb)
returns boolean language plpgsql immutable security invoker set search_path='' as $$
declare k text; v jsonb; rev jsonb; d date; n numeric; yr int; wk int; season text;
begin
 if p_week_start is null or p_week_start<date '2020-01-01' or p_week_start>date '2100-12-31'
  or extract(isodow from p_week_start)<>1 or p_draft is null
  or jsonb_typeof(p_draft)<>'object' or octet_length(p_draft::text)>65536 then return false; end if;
 if (select count(*) from jsonb_object_keys(p_draft))>80 then return false; end if;
 yr:=extract(isoyear from p_week_start); wk:=extract(week from p_week_start);
 if wk<27 then yr:=yr-1; end if; season:=yr::text||'/'||(yr+1)::text;
 for k,v in select key,value from jsonb_each(p_draft) loop
  if k !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' or jsonb_typeof(v)<>'object'
   or not (v ?& array['revision','date','sport','minutes']) or (select count(*) from jsonb_object_keys(v))<>4 then return false; end if;
  if jsonb_typeof(v->'sport')<>'string' or length(btrim(v->>'sport'))<1 or length(v->>'sport')>120
   or jsonb_typeof(v->'minutes')<>'number' or jsonb_typeof(v->'revision')<>'string' or length(v->>'revision')>512 then return false; end if;
  n:=(v->>'minutes')::numeric;if n<>trunc(n) or n<1 or n>1440 then return false;end if;
  if v->'date'<>'null'::jsonb then
   if jsonb_typeof(v->'date')<>'string' or (v->>'date') !~ '^\d{4}-\d{2}-\d{2}$' then return false;end if;
   d:=(v->>'date')::date;if d<p_week_start or d>p_week_start+6 or to_char(d,'YYYY-MM-DD')<>v->>'date' then return false;end if;
  end if;
  rev:=(v->>'revision')::jsonb;
  if jsonb_typeof(rev)<>'array' or jsonb_array_length(rev)<>10 or rev->0<>to_jsonb(season) or rev->1<>to_jsonb(wk)
   or jsonb_typeof(rev->2)<>'string' or length(rev->>2)>120
   or jsonb_typeof(rev->3)<>'number' or jsonb_typeof(rev->5)<>'string' or length(rev->>5)>120
   or jsonb_typeof(rev->6)<>'string' or length(rev->>6)>120 or jsonb_typeof(rev->7)<>'number'
   or rev->8<>'false'::jsonb or rev->9<>'false'::jsonb then return false;end if;
  n:=(rev->>3)::numeric;if n<>trunc(n) or n<0 or n>1440 then return false;end if;
  n:=(rev->>7)::numeric;if n<>trunc(n) or n<0 or n>2 then return false;end if;
  if rev->4<>'null'::jsonb then
   if jsonb_typeof(rev->4)<>'string' or (rev->>4) !~ '^\d{4}-\d{2}-\d{2}$' then return false;end if;
   d:=(rev->>4)::date;if to_char(d,'YYYY-MM-DD')<>rev->>4 then return false;end if;
  end if;
 end loop;
 return true;
 exception when others then return false;
end $$;
revoke all on function public.vasalopp_valid_week_draft_v1(date,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.vasalopp_valid_week_draft_v1(date,jsonb) to authenticated;

create table public.vasalopp_week_drafts_v1(
 user_id uuid not null references auth.users(id) on delete cascade,
 week_start date not null,
 version integer not null check(version>=1),
 draft jsonb not null,
 updated_at timestamptz not null default statement_timestamp(),
 primary key(user_id,week_start),
 constraint valid_week_draft_v1 check(public.vasalopp_valid_week_draft_v1(week_start,draft))
);
alter table public.vasalopp_week_drafts_v1 enable row level security;
revoke all on public.vasalopp_week_drafts_v1 from public,anon,authenticated,service_role;
grant select on public.vasalopp_week_drafts_v1 to authenticated;
grant insert(user_id,week_start,version,draft),update(version,draft) on public.vasalopp_week_drafts_v1 to authenticated;
create policy week_draft_select_v1 on public.vasalopp_week_drafts_v1 for select to authenticated
 using (user_id=(select auth.uid()) and (select public.vasalopp_has_access()));
create policy week_draft_insert_v1 on public.vasalopp_week_drafts_v1 for insert to authenticated
 with check (user_id=(select auth.uid()) and (select public.vasalopp_has_access()));
create policy week_draft_update_v1 on public.vasalopp_week_drafts_v1 for update to authenticated
 using (user_id=(select auth.uid()) and (select public.vasalopp_has_access()))
 with check (user_id=(select auth.uid()) and (select public.vasalopp_has_access()));
create function public.vasalopp_week_draft_version_v1()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='INSERT' then
  if new.version<>1 then raise exception 'invalid initial draft version' using errcode='22023';end if;
 else
  if new.user_id<>old.user_id or new.week_start<>old.week_start or old.version>=2147483647 or new.version<>old.version+1 then
   raise exception 'invalid draft revision' using errcode='22023';
  end if;
 end if;
 new.updated_at:=statement_timestamp();return new;
end $$;
revoke all on function public.vasalopp_week_draft_version_v1() from public,anon,authenticated,service_role;
create trigger enforce_week_draft_version_v1 before insert or update on public.vasalopp_week_drafts_v1 for each row execute function public.vasalopp_week_draft_version_v1();

create function public.vasalopp_save_week_draft_v1(p_owner uuid,p_week_start date,p_expected_version integer,p_draft jsonb)
returns jsonb language plpgsql volatile security invoker set search_path='' as $$
declare uid uuid:=auth.uid(); stored public.vasalopp_week_drafts_v1%rowtype;
begin
 if uid is null or p_owner is distinct from uid or public.vasalopp_has_access() is distinct from true then
  raise exception 'access denied' using errcode='42501';
 end if;
 if p_expected_version is null or p_expected_version<0 or p_expected_version>=2147483647
  or not public.vasalopp_valid_week_draft_v1(p_week_start,p_draft) then raise exception 'invalid draft' using errcode='22023';end if;
 if p_expected_version=0 then
  insert into public.vasalopp_week_drafts_v1(user_id,week_start,version,draft)
  values(uid,p_week_start,1,p_draft) on conflict(user_id,week_start) do nothing returning * into stored;
 else
  update public.vasalopp_week_drafts_v1
  set version=p_expected_version+1,draft=p_draft
  where user_id=uid and week_start=p_week_start and version=p_expected_version returning * into stored;
 end if;
 if not found then return jsonb_build_object('status','conflict');end if;
 return jsonb_build_object('status','saved','row',jsonb_build_object('week_start',stored.week_start,'version',stored.version,'draft',stored.draft,'updated_at',stored.updated_at));
end $$;
revoke all on function public.vasalopp_save_week_draft_v1(uuid,date,integer,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.vasalopp_save_week_draft_v1(uuid,date,integer,jsonb) to authenticated;
commit;
