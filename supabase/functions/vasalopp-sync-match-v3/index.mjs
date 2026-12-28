import {day,iso,DAY,normalG,normalC,otherConcept,collectRecent,chooseMatchGroup,makeGroups,matchKey,validId} from './core.mjs';
const origin='https://mi-skimer.github.io';
const cors={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store','Vary':'Origin'};
const json=(status,body)=>new Response(JSON.stringify(body),{status,headers:{...cors,'Content-Type':'application/json'}});
const uuid=s=>typeof s==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
const sourceKey=s=>typeof s==='string'&&/^(garmin|concept2):\d{1,20}$/.test(s);
export function validateRequest(b,today){
 if(!b||typeof b!=='object'||Array.isArray(b)||Object.keys(b).sort().join(',')!=='date,expected,key,keys,mode,seconds,separate,target')throw Error('Ogiltiga fält');
 if(!['match','history','extra'].includes(b.mode)||!sourceKey(b.key)||!Array.isArray(b.keys)||b.keys.length<1||b.keys.length>2||!b.keys.every(sourceKey)||new Set(b.keys).size!==b.keys.length||!b.keys.includes(b.key)||day(b.date)===null||b.date>today||day(b.date)<day(today)-13*DAY||typeof b.seconds!=='number'||!Number.isFinite(b.seconds)||b.seconds<=0||b.seconds>86400)throw Error('Ogiltig matchning');
 if(b.mode==='extra'?(b.target!==null||b.expected!==null):(!uuid(b.target)||!b.expected||typeof b.expected!=='object'||Array.isArray(b.expected)))throw Error('Ogiltigt passval');
 if(b.separate!==null){const x=b.separate;if(!x||typeof x!=='object'||Array.isArray(x)||Object.keys(x).sort().join(',')!=='candidates,confirmed'||x.confirmed!==true||!Array.isArray(x.candidates)||x.candidates.length<1||x.candidates.length>100||b.keys.length!==1||!b.key.startsWith('garmin:'))throw Error('Ogiltig bekräftelse');
  if(new Set(x.candidates.map(c=>c?.result)).size!==x.candidates.length||!x.candidates.every(c=>c&&typeof c==='object'&&!Array.isArray(c)&&Object.keys(c).sort().join(',')==='date,minutes,name,result,sport,status,target'&&uuid(c.target)&&uuid(c.result)&&typeof c.name==='string'&&c.name.length>0&&c.name.length<=1000&&['Skidor klassiskt','Skidor stakning'].includes(c.sport)&&Number.isInteger(c.minutes)&&c.minutes>=0&&c.minutes<=1440&&c.date===b.date&&['done','alt','extra'].includes(c.status)))throw Error('Ogiltiga jämförelsepass');
 }
 return b;
}
export function verifiedGroup(b,G,C){
 const all=[...G.map(normalG),...C.map(x=>x.type==='skierg'?normalC(x):otherConcept(x))];
 if(new Set(all.map(matchKey)).size!==all.length)throw Error('Dubbla källrader');
 const g=chooseMatchGroup(b.key,all);
 if(g.date!==b.date||Math.abs(g.seconds-b.seconds)>.001||g.keys.join(',')!==[...b.keys].sort().join(',')||matchKey(g.primary)!==b.key)throw Error('Källan har ändrats');
 const group='manual:'+g.keys.join('+');
 const rows=g.rows.map(x=>({...x,group:group,status:x===g.primary?'new':'complement',addedSeconds:x===g.primary?x.seconds:0}));
 const packs=makeGroups({rows},G,C);if(packs.length!==1)throw Error('Ogiltig matchgrupp');
 return packs[0];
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
  let b;
  try{const raw=await req.text();if(raw.length>64000)return json(413,{error:'För stor begäran'});const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Stockholm',year:'numeric',month:'2-digit',day:'2-digit'}).format(now());b=validateRequest(JSON.parse(raw),today);
   const user=await get('/auth/v1/user',null,true);if(!uuid(user?.id))return json(401,{error:'Inloggningen kunde inte verifieras.'});
   const allowed=await get('/rest/v1/rpc/vasalopp_has_access',{});if(allowed!==true)return json(403,{error:'Åtkomst saknas'});
   // Existing owner-restricted bridges authenticate the same JWT. No source credentials duplicated.
   const lower=iso(day(b.date)-DAY);
   const [G,C]=await Promise.all([collectRecent(n=>get('/functions/v1/garmin-check',{start:n,limit:100}),'garmin',lower,today),collectRecent(n=>get('/functions/v1/concept2-history',{page:n,to:today}),'concept2',lower,today)]);
   const group=verifiedGroup(b,G,C);
   // No service role: the new invoker RPC runs as the actual authenticated account, subject to RLS.
   const out=await get('/rest/v1/rpc/vasalopp_reconcile_activity_v3',{p_mode:b.mode,p_target:b.target,p_expected:b.expected,p_group:group,p_separate:b.separate});
   if(out?.status!=='saved')return json(409,{error:'Sparandet kunde inte bekräftas.'});
   return json(200,{status:'saved'});
  }catch{return json(409,{error:'Matchningen kunde inte verifieras. Uppdatera avstämningen innan du försöker igen.'});}
 };
}
if(typeof Deno!=='undefined')Deno.serve(makeHandler());
