-- Synthetic isolated regression only; do not run on production.
begin;
insert into public.vasalopp_results(id,user_id,name,sport,actual_minutes,status)
values ('10000000-0000-4000-8000-000000000004','00000000-0000-4000-8000-000000000501','Fixture extra SkiErg','Stakmaskin',60,'done');
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000501';
set local fixture.allowed='true';
do $$declare old jsonb; seeded jsonb; sent jsonb; response jsonb; v integer; key text:='10000000-0000-4000-8000-000000000004';begin
 select version,prefs into v,old from public.vasalopp_recovery_preferences_v1;
 seeded:=jsonb_set(old,array['edits',key],'{"borg":13}'::jsonb);
 if public.vasalopp_recovery_preferences_save_v1(auth.uid(),v,seeded)->>'status'<>'saved' then raise exception 'seed';end if;
 sent:=jsonb_set(jsonb_set(seeded,array['edits',key,'type'],'"Intervaller"'::jsonb),array['rules','SkiErg|fixture extra skierg'],'"Intervaller"'::jsonb);
 response:=public.vasalopp_recovery_preferences_save_v1(auth.uid(),v+1,sent);
 if response->>'status'<>'saved' or response#>'{row,prefs}'<>sent or (response#>>'{row,version}')::int<>v+2 then raise exception 'save outcome';end if;
 if (select prefs from public.vasalopp_recovery_preferences_v1)<>sent or sent#>array['edits',key,'borg']<>'13'::jsonb then raise exception 'reload or Borg';end if;
 if (sent->'edits')-key<>(old->'edits') or (sent->'rules')-'SkiErg|fixture extra skierg'<>(old->'rules') or (sent->'bands')<>(old->'bands') then raise exception 'previous choices changed';end if;
 if public.vasalopp_recovery_preferences_save_v1(auth.uid(),v+1,seeded)->>'status'<>'conflict' then raise exception 'stale version accepted';end if;
 if (select prefs from public.vasalopp_recovery_preferences_v1)<>sent then raise exception 'conflict overwrote';end if;
end $$;
rollback;
\echo 'PASS: existing preference save, exact name rule, previous classifications/Borg, optimistic conflict and rollback'
