import {day,iso,DAY,normalG,normalC,otherConcept,collectRecent,matchKey} from './core.mjs';
import {chooseSession,sessionPacks} from './session.mjs';
const origin='https://mi-skimer.github.io';
const cors={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store','Vary':'Origin'};
const json=(status,body)=>new Response(JSON.stringify(body),{status,headers:{...cors,'Content-Type':'application/json'}});
const uuid=s=>typeof s==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
const sourceKey=s=>typeof s==='string'&&/^(garmin|concept2):\d{1,20}$/.test(s);
export function validateRequest(b,today){
 if(!b||typeof b!=='object'||Array.isArray(b)||Object.keys(b).sort().join(',')!=='date,key,keys,parts')throw Error('Ogiltiga fält');
 if(!sourceKey(b.key)||!Array.isArray(b.keys)||b.keys.length<3||b.keys.length>6||!b.keys.every(sourceKey)||new Set(b.keys).size!==b.keys.length||!b.keys.includes(b.key)||day(b.date)===null||b.date>today||day(b.date)<day(today)-13*DAY||!Array.isArray(b.parts)||b.parts.length!==b.keys.length-1||b.keys.filter(k=>k.startsWith('garmin:')).length!==1)throw Error('Ogiltig session');
 const seen=new Set(),targets=new Set();
 for(const p of b.parts){
  if(!p||Object.keys(p).sort().join(',')!=='expected,key,mode,seconds,target'||!sourceKey(p.key)||!p.key.startsWith('concept2:')||!b.keys.includes(p.key)||seen.has(p.key)||!['match','history','extra'].includes(p.mode)||typeof p.seconds!=='number'||!Number.isFinite(p.seconds)||p.seconds<=0||p.seconds>86400)throw Error('Ogiltig del');
  if(p.mode==='extra'?(p.target!==null||p.expected!==null):(!uuid(p.target)||!p.expected||typeof p.expected!=='object'||Array.isArray(p.expected)))throw Error('Ogiltigt passval');
  if(p.mode==='match'){if(targets.has(p.target))throw Error('Dubbelt mål');targets.add(p.target);}
  seen.add(p.key);
 }
 return b;
}
export function verifiedSession(b,G,C){
 const all=[...G.map(normalG),...C.map(x=>x.type==='skierg'?normalC(x):otherConcept(x))];
 if(new Set(all.map(matchKey)).size!==all.length)throw Error('Dubbla källrader');
 const s=chooseSession(b.key,all);
 if(!s||s.date!==b.date||s.keys.join(',')!==[...b.keys].sort().join(',')||s.parts.some(p=>!b.parts.some(q=>q.key===matchKey(p)&&Math.abs(q.seconds-p.seconds)<.001)))throw Error('Källan har ändrats');
 const packs=sessionPacks(s,G,C);
 return packs.map(p=>{const c=b.parts.find(q=>q.key===p.source_id.replace('concept2-','concept2:'));return {mode:c.mode,target:c.target,expected:c.expected,group:p};});
}
export function makeHandler({fetcher=fetch,env=key=>Deno.env.get(key),now=()=>new Date()}={}){
 return async req=>{
  if(req.headers.get('origin')&&req.headers.get('origin')!==origin)return json(403,{error:'Origin not allowed'});
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
  if(req.method!=='POST')return json(405,{error:'Method not allowed'});
  const auth=req.headers.get('authorization')||'';
  if(!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(auth))return json(401,{error:'Logga in först.'});
  const base=env('SUPABASE_URL');let key='';try{key=JSON.parse(env('SUPABASE_PUBLISHABLE_KEYS')||'{}').default||''}catch{}key=key||env('SUPABASE_ANON_KEY')||'';
  if(!base||!key)return json(503,{error:'Serverns anslutning saknas.'});
  const headers={authorization:auth,apikey:key,'content-type':'application/json',accept:'application/json'};
  const get=async(path,body,read=false)=>{const r=await fetcher(base+path,{method:read?'GET':'POST',headers,...(read?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(18000),redirect:'error'});if(!r.ok)throw Error('Källan kunde inte verifieras');return r.json();};
  try{
   const raw=await req.text();if(raw.length>64000)return json(413,{error:'För stor begäran'});
   const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Stockholm',year:'numeric',month:'2-digit',day:'2-digit'}).format(now()),b=validateRequest(JSON.parse(raw),today);
   const user=await get('/auth/v1/user',null,true);if(!uuid(user?.id))return json(401,{error:'Inloggningen kunde inte verifieras.'});
   if(await get('/rest/v1/rpc/vasalopp_has_access',{})!==true)return json(403,{error:'Åtkomst saknas'});
   const lower=iso(day(b.date)-DAY);
   const [G,C]=await Promise.all([collectRecent(n=>get('/functions/v1/garmin-check',{start:n,limit:100}),'garmin',lower,today),collectRecent(n=>get('/functions/v1/concept2-history',{page:n,to:today}),'concept2',lower,today)]);
   const parts=verifiedSession(b,G,C);
   const out=await get('/rest/v1/rpc/vasalopp_reconcile_skierg_session_v2',{p_parts:parts});
   if(out?.status!=='saved')return json(409,{error:'Sparandet kunde inte bekräftas.'});
   return json(200,{status:'saved'});
  }catch{return json(409,{error:'Matchningen kunde inte verifieras. Uppdatera avstämningen innan du försöker igen.'});}
 };
}
if(typeof Deno!=='undefined')Deno.serve(makeHandler());
