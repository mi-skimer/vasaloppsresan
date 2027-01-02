
const OWNER_ID = "__OWNER_UUID__";
const APP_ORIGIN = "https://mi-skimer.github.io";
const CORS = {
  "Access-Control-Allow-Origin": APP_ORIGIN,
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
  "Vary": "Origin"
};
function json(status, data) {
  return new Response(JSON.stringify(data), {status, headers: {...CORS, "Content-Type":"application/json; charset=utf-8"}});
}
const GARMIN_BASE='https://personal.connectapi.garmin.com';
const DAY=86400000;
let cached=null, pending=null, cooldownUntil=0;
function retrySeconds(rsp){const h=rsp.headers.get('Retry-After');const n=h===null?NaN:/^\d+$/.test(h)?Number(h):Math.ceil((Date.parse(h)-Date.now())/1000);return Number.isFinite(n)?Math.max(1,n):300;}
function pause(seconds){cooldownUntil=Math.max(cooldownUntil,Date.now()+seconds*1000);}
function limited(){return json(429,{error:'Garmin begränsar antalet anrop. Vänta innan du fortsätter.',retryAfter:Math.max(1,Math.ceil((cooldownUntil-Date.now())/1000))});}
async function obtainToken(key){
 if(cached?.key===key&&cached.until>Date.now())return cached.token;
 if(pending?.key===key)return pending.promise;
 const promise=(async()=>{
  const rsp=await fetch(GARMIN_BASE+'/personalapitoken-service/personal-api/personal-api-key/token',{method:'POST',headers:{Authorization:'ApiKey '+key,Accept:'text/plain, application/json'},redirect:'error',signal:AbortSignal.timeout(8000)});
  if(rsp.status===429){pause(retrySeconds(rsp));throw Error('rate_limited');}
  if(!rsp.ok)throw Error(rsp.status===401||rsp.status===403?'key_rejected':'token_error');
  const raw=(await rsp.text()).trim();let token=raw;try{const obj=JSON.parse(raw);token=typeof obj==='string'?obj:obj?.access_token||obj?.accessToken||'';}catch{}
  if(typeof token!=='string'||!/^[-A-Za-z0-9_]+\.[-A-Za-z0-9_]+\.[-A-Za-z0-9_]+$/.test(token)||token.length>16000)throw Error('token_error');
  // Cache only in worker memory. JWT expiration is used only to shorten reuse, never for authorization.
  let until=Date.now()+3600000;
  try{const b=token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/');const exp=JSON.parse(atob(b)).exp;if(Number.isFinite(exp))until=Math.min(until,exp*1000-60000);}catch{}
  cached={key,token,until};return token;
 })();
 pending={key,promise};try{return await promise;}finally{if(pending?.promise===promise)pending=null;}
}

function dateMs(s){if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return NaN;const n=Date.parse(s+'T00:00:00Z');return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===s?n:NaN;}
const num=(out,key,x,min,max)=>{if(typeof x==='number'&&Number.isFinite(x)&&x>=min&&x<=max)out[key]=x;};
function normalize(source,raw,from,to){
 const list=source==='hrv'?raw?.hrvSummaries:source==='summary'?raw?.data:raw;
 if(!Array.isArray(list)||list.length>112)throw Error('schema');
 const days=new Map(),conflicts=new Set(),issues=[];
 function issue(code,date){const entry={code};if(date&&date>=from&&date<=to&&Number.isFinite(dateMs(date)))entry.date=date;issues.push(entry);}
 function add(date,values){
  if(!Number.isFinite(dateMs(date))){issue('invalid_date');return;}
  if(date<from||date>to){issue('outside_period');return;}
  if(conflicts.has(date))return;
  const prev=days.get(date)||{date};
  if(Object.entries(values).some(([k,v])=>k in prev&&prev[k]!==v)){issue('conflicting_day',date);conflicts.add(date);days.delete(date);return;}
  days.set(date,{...prev,...values});
 }
 for(const item of list){
  if(!item||typeof item!=='object'||Array.isArray(item)){issue('invalid_row');continue;}
  const out={};
  if(source==='vo2'){
   let found=false;
   for(const [sport,key] of [['generic','vo2Run'],['cycling','vo2Bike'],['rowing','vo2Row']]){
    const v=item[sport];if(v==null)continue;found=true;const values={};num(values,key,v.vo2MaxPreciseValue??v.vo2MaxValue,1,100);add(v.calendarDate,values);
   }
   if(!found)issue('missing_vo2');continue;
  }
  if(source==='hrv'){
   num(out,'hrvNight',item.lastNightAvg,1,500);num(out,'hrvWeekly',item.weeklyAvg,1,500);num(out,'hrv5MinHigh',item.lastNight5MinHigh,1,1000);
   num(out,'hrvBaselineLow',item.baseline?.balancedLow,1,500);num(out,'hrvBaselineHigh',item.baseline?.balancedUpper,1,500);
   if(['BALANCED','UNBALANCED','LOW','POOR','NONE','UNKNOWN'].includes(item.status))out.hrvStatus=item.status;
  }else if(source==='sleep'){
   for(const [a,b] of [['sleepTimeSeconds','sleepSeconds'],['deepSleepSeconds','deepSeconds'],['lightSleepSeconds','lightSeconds'],['remSleepSeconds','remSeconds'],['awakeSleepSeconds','awakeSeconds'],['napTimeSeconds','napSeconds']])num(out,b,item[a],0,86400);
   num(out,'sleepScore',item.sleepScores?.overall?.value??item.sleepScore,0,100);num(out,'sleepHR',item.avgHeartRate,20,250);num(out,'sleepRespiration',item.averageRespirationValue,1,100);
  }else if(source==='summary'){
   const h=item.heartRate,b=item.bodyBattery,s=item.stress;
   num(out,'restingHR',h?.restingValue,20,250);num(out,'minHR',h?.minValue,20,250);num(out,'maxHR',h?.maxValue,20,250);
   num(out,'stressAvg',s?.avgLevel,0,100);num(out,'stressMax',s?.maxLevel,0,100);
   for(const [a,k,max] of [['chargedValue','batteryCharged',500],['drainedValue','batteryDrained',500],['endOfDayValue','batteryEnd',100],['maxValue','batteryMax',100],['minValue','batteryMin',100]])num(out,k,b?.[a],0,max);
   num(out,'respirationAvg',item.respiration?.avgValue,1,100);num(out,'spo2Avg',item.pulseOx?.avgValue,1,100);num(out,'spo2Min',item.pulseOx?.minValue,1,100);
  }
  add(item.calendarDate,out);
 }
 const rows=[...days.values()].sort((a,b)=>a.date.localeCompare(b.date));const missing=rows.filter(r=>Object.keys(r).length===1).length;
 return {status:issues.length?'partial':!rows.length?'empty':missing===rows.length?'no_values':'ok',rows,missing,issues};
}
async function readSource(source,path,token,from,to){
 try{
  const rsp=await fetch(GARMIN_BASE+path,{method:'GET',headers:{Authorization:'Bearer '+token,Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(12000)});
  if(rsp.status===204)return {status:'empty',rows:[],missing:0};
  if(!rsp.ok){if(rsp.status===429)pause(retrySeconds(rsp));if(rsp.status===401&&cached?.token===token)cached=null;return {status:rsp.status===429?'rate_limited':'error',reason:rsp.status===429?'rate_limited':[401,403].includes(rsp.status)?'garmin_auth':'http_error',http:rsp.status,rows:[],missing:0};}
  let raw;try{raw=await rsp.json();}catch{return {status:'schema_error',reason:'schema',rows:[],missing:0};}
  if(raw===null)return {status:'empty',rows:[],missing:0};
  try{return normalize(source,raw,from,to);}catch{return {status:'schema_error',rows:[],missing:0,issues:[{code:'unexpected_format'}]};}
 }catch(e){return {status:'error',reason:e?.name==='TimeoutError'||e?.name==='AbortError'?'timeout':'network',rows:[],missing:0};}
}
const sourceKeys=['hrv','sleep','summary','vo2'];
const sourceStates=new Set(['ok','empty','no_values','partial','rate_limited','schema_error','error','not_attempted']);
const failureReasons=new Set(['garmin_auth','http_error','network','timeout','invalid_rows','schema','rate_limited','token_error','cache_error','unexpected']);
function safeReason(e){return ({rate_limited:'rate_limited',key_rejected:'garmin_auth',token_error:'token_error',cache_error:'cache_error'})[e?.message]||'unexpected';}
function diagnostic(outcome,sources,reason=null){
 const result={v:1,at:new Date().toISOString(),outcome,sources:{}};
 if(failureReasons.has(reason))result.reason=reason;
 for(const k of sourceKeys){
  const r=sources?.[k],status=sourceStates.has(r?.status)?r.status:'not_attempted',s={status};
  const reason=r?.reason||(status==='partial'?'invalid_rows':status==='schema_error'?'schema':null);
  if(failureReasons.has(reason))s.reason=reason;
  if(Number.isInteger(r?.http)&&r.http>=400&&r.http<=599)s.http=r.http;
  result.sources[k]=s;
 }
 return result;
}
function report(d){console.info(JSON.stringify({event:'garmin_health_sync',outcome:d.outcome,reason:d.reason||null,sources:d.sources}));}

async function handle(req) {
  const origin=req.headers.get("origin");
  if(origin&&origin!==APP_ORIGIN)return json(403,{error:"Origin not allowed."});
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers:CORS});
  if(req.method!=="POST")return json(405,{error:"Method not allowed."});
  const auth=req.headers.get("authorization")||"";
  if(!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(auth))return json(401,{error:"Logga in i Vasaloppsresan."});
  let user;
  try {
    const base=Deno.env.get("SUPABASE_URL");
    let key="";try{key=JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS")||"{}").default||"";}catch{}
    key=key||Deno.env.get("SUPABASE_ANON_KEY")||"";
    if(!base||!key)return json(503,{error:"Serverns autentisering är inte konfigurerad."});
    const response=await fetch(base+"/auth/v1/user",{headers:{authorization:auth,apikey:key},redirect:"error",signal:AbortSignal.timeout(8000)});
    if(!response.ok)return json(401,{error:"Inloggningen kunde inte verifieras."});
    user=await response.json();
  } catch {return json(503,{error:"Kunde inte verifiera inloggningen."});}
  if(user?.id!==OWNER_ID)return json(403,{error:"Garmin är endast tillgängligt för huvudkontot."});

  // The sync endpoint never accepts a user id, dates or data from its caller.
  let opts;try{const raw=await req.text();if(raw.length>64)throw Error();opts=JSON.parse(raw||'{}');if(!opts||Array.isArray(opts)||typeof opts!=='object'||Object.keys(opts).length)throw Error();}catch{return json(400,{error:'Ogiltig synkroniseringsbegäran.'});}
  const base=Deno.env.get('SUPABASE_URL');
  const service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const key=Deno.env.get('GARMIN_PERSONAL_API_KEY')?.trim();
  if(!base||!service||!key)return json(503,{error:'Synkroniseringens serverinställningar saknas.'});
  const admin={apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json',Accept:'application/json'};
  const rest=async(path,init={})=>{const r=await fetch(base+'/rest/v1/'+path,{...init,headers:{...admin,...init.headers},redirect:'error',signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error('cache_error');const raw=await r.text();return raw?JSON.parse(raw):null;};
  const lease=crypto.randomUUID();
  let claimed=false,attemptSources=null;
  try{
   claimed=await rest('rpc/vasalopp_claim_health_sync',{method:'POST',body:JSON.stringify({p_user:OWNER_ID,p_lease:lease})});
   if(claimed!==true)return json(200,{status:'not_due'});
   const state=(await rest('vasalopp_private_health_sync?select=through_date&user_id=eq.'+OWNER_ID))[0];
   const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Stockholm',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
   const end=dateMs(today),through=dateMs(state?.through_date);
   const fromMs=Math.min(end-6*DAY,Number.isFinite(through)?through+DAY:end-6*DAY);
   const toMs=Math.min(end,fromMs+27*DAY),from=new Date(fromMs).toISOString().slice(0,10),to=new Date(toMs).toISOString().slice(0,10);
   if(Date.now()<cooldownUntil)throw Error('rate_limited');
   const token=await obtainToken(key),d=from+'/'+to,q='?startDate='+from+'&endDate='+to;
   const paths={hrv:'/hrv-service/hrv/daily/'+d,sleep:'/sleep-service/sleep/dailySleepSummariesByDate'+q,summary:'/usersummary-service/v2/dailysummaries'+q,vo2:'/metrics-service/metrics/maxmet/daily/'+d};
   const sources=Object.fromEntries(await Promise.all(Object.entries(paths).map(async ([name,path])=>[name,await readSource(name,path,token,from,to)])));
   attemptSources=sources;
   const rows=[];
   for(const [source,s] of Object.entries(sources)){
    if(!['ok','partial','no_values'].includes(s.status))continue;
    for(const row of s.rows){const {date,...payload}=row;if(Object.keys(payload).length)rows.push({source,measured_on:date,payload});}
   }
   if(rows.length)await rest('rpc/vasalopp_merge_health',{method:'POST',body:JSON.stringify({p_user:OWNER_ID,p_rows:rows})});
   const complete=Object.values(sources).every(s=>['ok','empty','no_values'].includes(s.status)),caughtUp=to===today;
   const next=Date.now()+(complete&&caughtUp?6*3600000:Math.max(900000,cooldownUntil-Date.now()));
   const successful=Object.values(sources).some(s=>['ok','empty','no_values','partial'].includes(s.status));
   const outcome=complete?(caughtUp?'synced':'catching_up'):successful?'partial':'failed';
   const last_attempt=diagnostic(outcome,sources);
   const update={lease_id:null,next_attempt_at:new Date(next).toISOString(),last_attempt,...(complete?{last_success_at:new Date().toISOString(),through_date:to}:{})};
   await rest('vasalopp_private_health_sync?user_id=eq.'+OWNER_ID+'&lease_id=eq.'+lease,{method:'PATCH',body:JSON.stringify(update)});
   report(last_attempt);
   return json(200,{status:complete?(caughtUp?'synced':'catching_up'):'partial',from,to,rows:rows.length});
  }catch(e){
   // Lease prevents repeated calls on errors; do not erase or log private values.
   if(claimed===true){
    const last_attempt=diagnostic('failed',attemptSources,safeReason(e));
    try{await rest('vasalopp_private_health_sync?user_id=eq.'+OWNER_ID+'&lease_id=eq.'+lease,{method:'PATCH',body:JSON.stringify({lease_id:null,next_attempt_at:new Date(Math.max(Date.now()+900000,cooldownUntil)).toISOString(),last_attempt})});}catch{}
    report(last_attempt);
   }
   return json(e?.message==='rate_limited'?429:502,{error:'Hämtningen pausades. Redan sparad historik finns kvar.'});
  }

}
Deno.serve(handle);
