-- Extend only existing validator: separate sport and technique preferences. No data migration.
begin;
create or replace function public.vasalopp_recovery_preferences_valid_v1(p jsonb)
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
  if (select count(*) from jsonb_object_keys(v)) not between 1 and 6 or (v-array['type','intensity','rpe','borg','sport','technique'])<>'{}'::jsonb then return false;end if;
  if v?'type' and (jsonb_typeof(v->'type') is distinct from 'string' or not(v->>'type'=any(types))) then return false;end if;
  if v?'intensity' and (jsonb_typeof(v->'intensity') is distinct from 'string' or not(v->>'intensity'=any(levels))) then return false;end if;
  if v?'rpe' then
   if jsonb_typeof(v->'rpe') is distinct from 'number' then return false;end if;
   n:=(v->>'rpe')::numeric;if n<>trunc(n) or n<0 or n>10 then return false;end if;
  end if;
  if v?'sport' and (jsonb_typeof(v->'sport') is distinct from 'string' or not(v->>'sport'=any(sports))) then return false;end if;
  if v?'technique' and (jsonb_typeof(v->'technique') is distinct from 'string' or not(v->>'technique'=any(array['Klassisk','Skate','Stakning','Ej angiven'])) or v?'sport' and not(v->>'sport'=any(array['Längdskidor','Rullskidor']))) then return false;end if;
  if v?'borg' then
   if jsonb_typeof(v->'borg') is distinct from 'number' then return false;end if;
   n:=(v->>'borg')::numeric;if n<>trunc(n) or n<6 or n>20 then return false;end if;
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
commit;
