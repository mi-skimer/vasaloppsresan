from pathlib import Path
p=Path(__file__).parent
def replace(s,a,b):
 assert s.count(a)==1,(a[:120],s.count(a))
 return s.replace(a,b)
edge=(p/'base/edge.template.ts').read_text()
edge=replace(edge,"return {status:rsp.status===429?'rate_limited':'error',http:rsp.status,rows:[],missing:0};","return {status:rsp.status===429?'rate_limited':'error',reason:rsp.status===429?'rate_limited':[401,403].includes(rsp.status)?'garmin_auth':'http_error',http:rsp.status,rows:[],missing:0};")
edge=replace(edge,"  const raw=await rsp.json();","  let raw;try{raw=await rsp.json();}catch{return {status:'schema_error',reason:'schema',rows:[],missing:0};}")
edge=replace(edge," }catch{return {status:'error',rows:[],missing:0};}"," }catch(e){return {status:'error',reason:e?.name==='TimeoutError'||e?.name==='AbortError'?'timeout':'network',rows:[],missing:0};}")
helper="""const sourceKeys=['hrv','sleep','summary','vo2'];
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
"""
edge=replace(edge,"async function handle(req) {",helper+"\nasync function handle(req) {")
edge=replace(edge,"  let claimed=false;","  let claimed=false,attemptSources=null;")
edge=replace(edge,"   const rows=[];\n   for(const [source,s] of Object.entries(sources)){","   attemptSources=sources;\n   const rows=[];\n   for(const [source,s] of Object.entries(sources)){")
edge=replace(edge,"   const update={lease_id:null,next_attempt_at:new Date(next).toISOString(),...(complete?{last_success_at:new Date().toISOString(),through_date:to}:{})};\n   await rest('vasalopp_private_health_sync?user_id=eq.'+OWNER_ID+'&lease_id=eq.'+lease,{method:'PATCH',body:JSON.stringify(update)});\n   return json(200,{status:complete?(caughtUp?'synced':'catching_up'):'partial',from,to,rows:rows.length});","""   const successful=Object.values(sources).some(s=>['ok','empty','no_values','partial'].includes(s.status));
   const outcome=complete?(caughtUp?'synced':'catching_up'):successful?'partial':'failed';
   const last_attempt=diagnostic(outcome,sources);
   const update={lease_id:null,next_attempt_at:new Date(next).toISOString(),last_attempt,...(complete?{last_success_at:new Date().toISOString(),through_date:to}:{})};
   await rest('vasalopp_private_health_sync?user_id=eq.'+OWNER_ID+'&lease_id=eq.'+lease,{method:'PATCH',body:JSON.stringify(update)});
   report(last_attempt);
   return json(200,{status:complete?(caughtUp?'synced':'catching_up'):'partial',from,to,rows:rows.length});""")
edge=replace(edge,"   if(claimed===true)try{await rest('vasalopp_private_health_sync?user_id=eq.'+OWNER_ID+'&lease_id=eq.'+lease,{method:'PATCH',body:JSON.stringify({lease_id:null,next_attempt_at:new Date(Math.max(Date.now()+900000,cooldownUntil)).toISOString()})});}catch{}","""   if(claimed===true){
    const last_attempt=diagnostic('failed',attemptSources,safeReason(e));
    try{await rest('vasalopp_private_health_sync?user_id=eq.'+OWNER_ID+'&lease_id=eq.'+lease,{method:'PATCH',body:JSON.stringify({lease_id:null,next_attempt_at:new Date(Math.max(Date.now()+900000,cooldownUntil)).toISOString(),last_attempt})});}catch{}
    report(last_attempt);
   }""")
(p/'server/index.template.ts').write_text(edge)
css=(p/'server/status.css').read_text();model=(p/'server/status-model.js').read_text()
h=(p/'base/aterhamtning.html').read_text()
h=h.replace('Version 4.10.0','Version 4.10.1')
h=replace(h,'</style></head>','\n'+css+'</style></head>')
h=replace(h,'<p id="lastSync" class="muted"></p><small>','<p id="lastSync" class="muted"></p><section id="healthSyncPanel" class="health-sync-panel" aria-label="Garmin-synkronisering" hidden></section><small>')
h=replace(h,"let activeUser=null,loading=false,lastAttempt=0,requestEpoch=0;",model+"""
let healthSyncRow=null,healthSyncVerified=false;
function clearHealthSync(){healthSyncRow=null;healthSyncVerified=false;$('healthSyncPanel').hidden=true;$('healthSyncPanel').replaceChildren();}
function updateHealthSync(state=''){
 const m=HealthSyncStatus.model(healthSyncRow,HealthSyncStatus.latest(health),Date.now(),state);
 HealthSyncStatus.render($('healthSyncPanel'),m);$('healthSyncPanel').hidden=false;
 if(state)$('msg').textContent=m.message;
 return m;
}
async function readHealthSync(uid,active){
 healthSyncVerified=false;
 try{
  let res=await db.from('vasalopp_private_health_sync').select('user_id,last_success_at,next_attempt_at,lease_id,last_attempt').eq('user_id',uid).maybeSingle();
  if(!active())return false;
  if(res.error?.code==='42703'||res.error?.code==='PGRST204'){
   res=await db.from('vasalopp_private_health_sync').select('user_id,last_success_at,next_attempt_at,lease_id').eq('user_id',uid).maybeSingle();
  }
  if(!active())return false;
  if(res.error||res.data!==null&&res.data?.user_id!==uid){healthSyncRow=null;return false;}
  if(!await owner8(uid,active))return false;
  healthSyncRow=res.data;healthSyncVerified=true;return true;
 }catch{if(active())healthSyncRow=null;return false;}
}
let activeUser=null,loading=false,lastAttempt=0,requestEpoch=0;""")
h=replace(h," ++requestEpoch;resetReview8();"," ++requestEpoch;clearHealthSync();resetReview8();")
h=replace(h,"  snapshotShown=true;$('msg').textContent='Historiken är hämtad. Kontrollerar Garmin…';\n  const sync=await db.functions.invoke('garmin-health-sync',{body:{}});\n  if(!currentRequest())return;\n  if(sync.error){$('msg').textContent='Garmin kunde inte uppdateras just nu. Sparad historik visas fortfarande.';return;}\n  const state=sync.data?.status;\n  if(state==='not_due'){$('msg').textContent='Sparad historik visas. Ingen ny Garmin-hämtning behövs just nu; en annan uppdatering kan också pågå.';return;}", """  snapshotShown=true;
  const syncActive=()=>currentRequest()&&activeUser===uid;
  if(!await readHealthSync(uid,syncActive)&&!syncActive())return;
  if(!syncActive())return;updateHealthSync('checking');
  const sync=await db.functions.invoke('garmin-health-sync',{body:{}});
  if(!syncActive())return;
  await readHealthSync(uid,syncActive);if(!syncActive())return;
  if(sync.error){updateHealthSync('error');return;}
  const state=sync.data?.status;
  if(state==='not_due'){updateHealthSync('not_due');return;}""")
h=replace(h,"  if(!['synced','partial','catching_up'].includes(state)){$('msg').textContent='Oväntat synksvar. Sparad historik visas fortfarande.';return;}","  if(!['synced','partial','catching_up'].includes(state)){updateHealthSync('error');return;}")
h=replace(h,"  if(refreshed.error||!refreshed.data){$('msg').textContent='Garmin har svarat, men den nya historiken kunde inte visas. Försök igen.';return;}","  if(refreshed.error||!refreshed.data){updateHealthSync('error');$('msg').textContent='Garmin har svarat, men den nya historiken kunde inte visas. Försök igen.';return;}")
h=replace(h,"  $('msg').textContent=state==='synced'?'Garmin-hälsodata uppdaterade.':state==='catching_up'?'En äldre delperiod har uppdaterats. Nästa del hämtas när serverns väntetid löpt ut.':'Vissa Garmin-källor kunde inte hämtas. Tidigare sparade värden finns kvar.';","  const status=updateHealthSync(state);\n  $('msg').textContent=healthSyncVerified&&HealthSyncStatus.validate(healthSyncRow?.last_attempt)?status.message:state==='synced'?'Garmin-hämtningen är slutförd. Detaljerad källstatus kunde inte verifieras.':state==='catching_up'?'En äldre delperiod har hämtats.':'Vissa Garmin-källor kunde inte hämtas. Sparad historik finns kvar.';")
h=replace(h,"else $('msg').textContent='Uppdateringen avbröts. Tidigare hämtad historik visas.';","else updateHealthSync('error');")
(p/'aterhamtning.html').write_text(h)
