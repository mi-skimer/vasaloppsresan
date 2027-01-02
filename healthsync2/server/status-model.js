const HealthSyncStatus=(()=>{
 const sources={hrv:'Nattlig HRV',sleep:'Sömn',summary:'Dagliga hälsodata',vo2:'VO₂max'};
 const labels={ok:'Hämtad',empty:'Inga mätningar returnerades',no_values:'Inga användbara värden',partial:'Delvis hämtad',rate_limited:'Garmin begränsar anrop',schema_error:'Oväntat dataformat',error:'Hämtningen misslyckades',not_attempted:'Inte hämtad'};
 const reasons={garmin_auth:'Garmin avvisade autentiseringen',http_error:'Garmin svarade med fel',network:'Anslutningen till Garmin misslyckades',timeout:'Garmin svarade inte i tid',invalid_rows:'Vissa rader kunde inte verifieras',schema:'Garmins dataformat kunde inte verifieras',rate_limited:'Tillfällig anropsgräns',token_error:'Garmin-inloggningen kunde inte hämtas',cache_error:'Sparningen kunde inte verifieras',unexpected:'Hämtningen kunde inte verifieras'};
 const outcomes={synced:'Lyckad hämtning',catching_up:'Delperiod hämtad',partial:'Delvis lyckad hämtning',failed:'Misslyckad hämtning'};
 function time(x){const t=typeof x==='string'?Date.parse(x):NaN;return Number.isFinite(t)?t:null;}
 function date(x){if(typeof x!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(x))return null;const t=Date.parse(x+'T00:00:00Z');return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===x?x:null;}
 function stamp(t){return new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Stockholm',dateStyle:'short',timeStyle:'short'}).format(new Date(t));}
 function validate(input){
  if(!input||input.v!==1||time(input.at)===null||!Object.hasOwn(outcomes,input.outcome)||!input.sources||typeof input.sources!=='object')return null;
  const clean={at:time(input.at),outcome:input.outcome,reason:Object.hasOwn(reasons,input.reason)?input.reason:null,sources:{}};
  for(const k of Object.keys(sources)){const row=input.sources[k];if(!row||!Object.hasOwn(labels,row.status))return null;clean.sources[k]={status:row.status,reason:Object.hasOwn(reasons,row.reason)?row.reason:null,http:Number.isInteger(row.http)&&row.http>=400&&row.http<=599?row.http:null};}
  return clean;
 }
 function latest(health){
  const out={};for(const k of Object.keys(sources)){const rows=health?.sources?.[k];let d=null;if(rows instanceof Map)for(const [key,row] of rows){const fields={hrv:['hrvNight'],sleep:['sleepSeconds'],summary:['restingHR','stressAvg','batteryMax','batteryMin'],vo2:['vo2Run']}[k];const has=fields.some(f=>typeof row?.[f]==='number'&&Number.isFinite(row[f]));if(has&&date(key)&&(!d||key>d))d=key;}out[k]=d;}return out;
 }
 function model(row,latestDates={},now=Date.now(),state=''){
  const last=validate(row?.last_attempt),next=time(row?.next_attempt_at),waiting=next!==null&&next>now,working=waiting&&!!row?.lease_id;
  let headline=last?outcomes[last.outcome]:'Ingen detaljerad hämtstatus ännu';
  if(state==='checking')headline='Kontrollerar Garmin…';
  else if(state==='error')headline='Uppdateringen kunde inte verifieras';
  const timing=working?'En Garmin-hämtning pågår eller väntar på att låset löper ut. Tidigast nästa försök: '+stamp(next)+'.':waiting?'Nästa hämtning tidigast '+stamp(next)+'.':next!==null?'Ny hämtning kan begäras nu.':'Tid för nästa hämtning är ännu inte verifierad.';
  const detail=last?'Senaste försök: '+stamp(last.at)+' · '+outcomes[last.outcome]+(last.reason?' · '+reasons[last.reason]:''):'Ingen detaljerad rapport sparad ännu; äldre historik visas.';
  const cards=Object.keys(sources).map(k=>{const r=last?.sources[k];return {key:k,title:sources[k],status:r?labels[r.status]:'Status ej verifierad',tone:!r||r.status==='not_attempted'||r.status==='empty'||r.status==='no_values'?'neutral':r.status==='ok'?'ok':'warn',reason:r?.reason?reasons[r.reason]+(r.http?' (HTTP '+r.http+')':''):null,date:date(latestDates[k])};});
  const message=state==='checking'?'Historiken är hämtad. Kontrollerar Garmin…':state==='error'?'Garmin-uppdateringen kunde inte verifieras. Sparad historik visas.':state==='not_due'?(working?'En annan hämtning kan pågå. Sparad historik visas.':waiting?'Väntar på nästa tillåtna Garmin-hämtning. Sparad historik visas.':'Servern avstod från ny hämtning. Kontrollera statusen och försök igen.'):last?.outcome==='partial'?'Vissa Garmin-källor kunde inte hämtas fullständigt. Tidigare sparade värden finns kvar.':last?.outcome==='failed'?'Garmin-hämtningen misslyckades. Sparad historik finns kvar.':last?.outcome==='catching_up'?'En äldre delperiod har hämtats.':last?.outcome==='synced'?'Garmin-hämtningen är slutförd. Senaste sparade datum visas per källa.':'Sparad historik visas.';
  return {headline,detail,timing,cards,message};
 }
 function render(el,m){
  el.replaceChildren();
  const make=(tag,cls,value)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(value!==undefined)a.textContent=value;return a;};
  el.append(make('h3','health-sync-title',m.headline),make('p','health-sync-timing',m.timing),make('p','muted',m.detail));
  const grid=make('div','health-sync-grid');
  for(const c of m.cards){const card=make('article','health-sync-card');card.append(make('h4','',c.title),make('span','health-sync-badge '+c.tone,c.status),make('p','health-sync-date',c.date?'Senaste värde: '+c.date:'Inget sparat värde'));if(c.reason)card.append(make('p','health-sync-reason',c.reason));grid.append(card);}
  el.append(grid,make('p','muted','Hämtstatus och senast sparat värde är olika saker. Garmin kan svara utan nya mätningar; VO₂max uppdateras inte nödvändigtvis varje dag.'));
 }
 return {validate,latest,model,render};
})();
