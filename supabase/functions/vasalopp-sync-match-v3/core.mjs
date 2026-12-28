const DAY=86400000;
function iso(t){return new Date(t).toISOString().slice(0,10)}
function day(s){if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return null;const t=Date.parse(s+'T00:00:00Z');return Number.isFinite(t)&&iso(t)===s?t:null}
function clock(s){if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}$/.test(s)||day(s.slice(0,10))===null)return null;const normalized=s.replace(' ','T'),t=Date.parse(normalized+'Z');return Number.isFinite(t)&&new Date(t).toISOString().slice(0,19)===normalized?t/1000:null}
const validId=s=>typeof s==='string'&&/^\d{1,20}$/.test(s),num=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
function title(s){const line=String(s||'').split(/\r?\n|https?:\/\//i)[0].trim().replace(/\s*[-–—]\s*Wickström Coaching\s*$/i,'').replace(/\s*\((?:per 500 m(?: och watt)?|både per 500 m och watt(?: pga inga riktvärden)?)\)\s*$/i,'').trim();return line.slice(0,160)||'SkiErg'}
function sportG(g){const n=g.name.toLowerCase(),t=g.type;
 if(/ski\s*erg|stakmaskin|stakmadskin/.test(n))return 'Stakmaskin';
 if(/rullskid/.test(n))return 'Rullskidor';
 if(/innebandy/.test(n)||t==='field_hockey')return 'Innebandy';
 if(t==='elliptical'||t==='indoor_cycling')return 'Cykel';
 return ({cross_country_skiing_ws:'Skidor klassiskt',skate_skiing_ws:'Skidor skejt',running:'Löpning',trail_running:'Löpning',treadmill_running:'Löpning',strength_training:'Styrka',cycling:'Cykel',mountain_biking:'Cykel',indoor_rowing:'Roddmaskin',walking:'Promenad',hiking:'Vandring',swimming:'Simning',lap_swimming:'Simning',open_water_swimming:'Simning',ice_skating:'Skridsko',resort_skiing:'Utförsåkning'})[t]||'Övrigt'}
function normalG(g){const start=clock(g?.startLocal),seconds=g?.duration,elapsed=g?.elapsed??seconds;
 if(!validId(g?.id)||day(g?.date)===null||start===null||g.startLocal.slice(0,10)!==g.date||!num(seconds,0.001,604800)||!num(elapsed,0,604800)||typeof g.name!=='string'||typeof g.type!=='string')throw Error('Ogiltigt Garmin-resultat.');
 return {source:'garmin',id:g.id,date:g.date,name:g.name.slice(0,160),type:g.type,sport:sportG(g),seconds,start,end:start+Math.max(seconds,elapsed),meters:num(g.meters,0,1e7)?g.meters:null}}
function normalC(c){const end=clock(String(c?.date||'').slice(0,19)),seconds=c?.time/10,rest=(c?.rest_time??0)/10;
 if(!validId(c?.id)||c.type!=='skierg'||end===null||!num(c.time,0,864000)||!num(seconds,0,86400)||!num(rest,0,86400)||!num(c.distance,1,1e7))throw Error('Ogiltigt Concept2-resultat.');
 const total=seconds+rest;if(total<=0)throw Error("Ogiltig tidslängd.");return {source:'concept2',id:c.id,date:c.date.slice(0,10),name:title(c.comments),type:c.workout_type||'',sport:'Stakmaskin',seconds:total,start:end-total,end,meters:c.distance,work:seconds,rest}}
function overlap(a,b){return Math.max(0,Math.min(a.end,b.end)-Math.max(a.start,b.start))}
function gap(a,b){return Math.max(0,Math.max(a.start,b.start)-Math.min(a.end,b.end))}
function dayDiff(a,b){return Math.abs(day(a)-day(b))/DAY}
function sourceIds(meta){if(!meta||typeof meta!=='object')return [];return [...new Set([meta.id,meta.activityId,...(Array.isArray(meta.ids)?meta.ids:[]),...(Array.isArray(meta.parts)?meta.parts.map(x=>x?.id):[]),...(Array.isArray(meta.activities)?meta.activities.flatMap(x=>[x?.id,x?.activityId,...(Array.isArray(x?.ids)?x.ids:[])]):[])].filter(x=>x!==null&&x!==undefined&&validId(String(x))).map(String))]}

async function collectRecent(fetchPage,source,lower,to,active=()=>true){
 const all=[],seen=new Set();let first=null,pages=0,offset=0,last=null;
 const read=async n=>{
  if(!active())throw Error('Avbruten.');
  const p=await fetchPage(n);if(!active())throw Error('Avbruten.');
  const rows=source==='garmin'?p?.activities:p?.results;
  if(!p?.connected||p.invalid!==0||!Array.isArray(rows)||p.rawCount!==rows.length||(source==='garmin'?(p.start!==n||p.limit!==100||rows.length>100):(p.page!==n||p.to!==to||!Number.isInteger(p.totalPages)||p.totalPages<0||p.totalPages>2000||!Number.isInteger(p.total)||p.total<0||p.total<p.rawCount||rows.length>500)))throw Error('Ofullständig '+source+'-historik.');
  if(rows.some(r=>!validId(r?.id)||day(String(r?.date||'').slice(0,10))===null))throw Error('Ogiltigt källresultat.');
  return {p,rows}
 };
 for(;pages<5;pages++){
  const n=source==='garmin'?offset:pages+1,{p,rows}=await read(n);
  if(!first)first={p,rows};
  else if(source==='concept2'&&(p.total!==first.p.total||p.totalPages!==first.p.totalPages))throw Error('Concept2-historiken ändrades under hämtningen.');
  for(const x of rows){const date=x.date.slice(0,10);if(last!==null&&date>last)throw Error('Källan levererade osorterad historik.');last=date;if(seen.has(x.id))throw Error('Dubbelt ID mellan källsidor.');seen.add(x.id);if(date>=lower&&date<=to)all.push(x);}
  const finished=source==='garmin'?rows.length<100:pages+1>=Math.max(1,p.totalPages);
  const boundary=last!==null&&last<lower;
  if(finished||boundary){
   if(source==='concept2'&&finished&&seen.size!==p.total)throw Error('Concept2-historiken är ofullständig.');
   if(pages>0){const again=await read(source==='garmin'?0:1);if(JSON.stringify(again.rows)!==JSON.stringify(first.rows))throw Error('Historiken ändrades under hämtningen.');}
   return all;
  }
  if(!rows.length)throw Error('Tom sida innan källan blev komplett.');
  offset+=rows.length;
 }
 throw Error('Historikgränsen nåddes. Inga importförslag visas.');
}


const category=n=>/uppvärmning/i.test(n)?'Uppvärmning':/nedvarvning/i.test(n)?'Nedvarvning / återhämtning':/ultra/i.test(n)?'Långpass / ultra':/motståndsvariationen|fem av varje|tre korta klassiker|intervall/i.test(n)?'Intervaller':/med ryck/i.test(n)?'Uthållighet med fartvariation':/lugn|planlösa/i.test(n)?'Lugn distans':'Ej klassificerat';
function makeGroups(plan,rawG,rawC){
 const gm=new Map(rawG.map(x=>[x.id,x])),cm=new Map(rawC.map(x=>[x.id,x])),groups=new Map();
 for(const x of plan.rows.filter(x=>['new','complement'].includes(x.status))){
  const key=x.group?'concept2:'+x.group:x.source+':'+x.id;
  if(!groups.has(key))groups.set(key,[]);groups.get(key).push(x);
 }
 return [...groups.values()].map(items=>{
  const primary=items.filter(x=>x.status==='new'),c=primary.filter(x=>x.source==='concept2'),g=items.filter(x=>x.source==='garmin');
  const main=primary.filter(x=>!/uppvärmning|nedvarvning/i.test(x.name)).sort((a,b)=>b.seconds-a.seconds)[0]||primary[0];
  const seconds=primary.reduce((n,x)=>n+x.addedSeconds,0),meta={};
  if(!main||seconds<=0)throw Error('Ogiltigt importförslag.');
  if(c.length){
   const parts=c.sort((a,b)=>a.start-b.start).map(x=>{
    const raw=cm.get(x.id),hr=raw.heart_rate?.average;
    return {id:x.id,date:x.date,time:raw.date.slice(11,19),name:x.name,workSeconds:x.work,restSeconds:x.rest,meters:x.meters,restMeters:raw.rest_distance||0,watts:x.work>0?Math.round(2.8/(x.work/x.meters)**3):null,hr:num(hr,60,250)?hr:null,category:category(x.name),benchmarkEligible:x.work>=60&&x.meters>=100,raw};
   });
   const work=parts.reduce((n,x)=>n+x.workSeconds,0),meters=parts.reduce((n,x)=>n+x.meters,0),allHR=parts.every(x=>x.hr!==null);
   meta.concept2={id:main.id,ids:parts.map(x=>x.id),source:'concept2',type:'skierg',date:main.date,name:main.name,category:category(main.name),exactSeconds:seconds,workSeconds:work,restSeconds:seconds-work,meters,restMeters:parts.reduce((n,x)=>n+x.restMeters,0),paceSeconds500:500*work/meters,watts:Math.round(2.8/(work/meters)**3),averageHeartRate:allHR?Math.round(parts.reduce((n,x)=>n+x.hr*x.workSeconds,0)/work):null,heartRateFlag:!allHR,parts,batch:'owner-confirmed-match-5.1.0'};
  }
  if(g.length){
   const activities=g.map(x=>{const a=gm.get(x.id);return {id:x.id,source:'garmin',role:x.status==='complement'?'complement':'primary',date:x.date,startLocal:a.startLocal,activityType:a.type,activityName:a.name,exactSeconds:x.seconds,recordedSeconds:x.seconds,elapsedSeconds:x.end-x.start,meters:a.meters??null,averageHeartRate:a.hr??null,maxHeartRate:a.maxHr??null,watts:a.watts??null}});
   meta.garmin={...activities[0],ids:activities.map(x=>x.id),activities,batch:'owner-confirmed-match-5.1.0'};
  }
  const m=meta.concept2||meta.garmin;
  return {date:main.date,seconds,source_id:main.source+'-'+main.id,name:main.name,sport:main.sport,details:{externalSources:meta,metrics:{hr:m.averageHeartRate??null,distance:m.meters>0?m.meters/1000:null},category:category(main.name)}};
 });
}

function otherConcept(c){
 const date=String(c?.date||'').slice(0,10),end=clock(String(c?.date||'').slice(0,19));
 const sec=c?.time/10,rest=(c?.rest_time??0)/10;
 if(day(date)===null||end===null||!validId(c?.id)||!num(sec,0,86400)||!num(rest,0,86400)||sec+rest<=0)throw Error('Ogiltig Concept2-tid.');
 return {source:'concept2',id:c.id,date,name:title(c.comments||c.type),type:c.type,sport:({rower:'Roddmaskin',bike:'Cykel',bikeerg:'Cykel'})[c.type]||'Concept2 övrigt',seconds:sec+rest,start:end-sec-rest,end,meters:num(c.distance,0,1e7)?c.distance:null,status:'outside',reason:'Den här Concept2-typen ingår inte i automatisk SkiErg-import.',addedSeconds:0};
}

// Shared matching rules for display and server: exact source IDs, strong paired timing.
function matchKey(x){return x.source+':'+x.id}
function isMachine(x){return x.sport==='Stakmaskin'||x.sport==='Roddmaskin'||['indoor_rowing','fitness_equipment','elliptical'].includes(x.type);}
function strongPair(a,b){
 if(a.source===b.source||a.date!==b.date||!isMachine(a)||!isMachine(b))return false;
 const c=a.source==='concept2'?a:b;if(c.sport!=='Stakmaskin')return false;
 const o=overlap(a,b),short=Math.min(a.end-a.start,b.end-b.start);
 const time=Math.abs(a.seconds-b.seconds)<=Math.max(60,Math.max(a.seconds,b.seconds)*.08);
 const dist=!a.meters||!b.meters||Math.abs(a.meters-b.meters)<=Math.max(50,Math.max(a.meters,b.meters)*.05);
 return short>0&&o/short>=.9&&time&&dist;
}
function chooseMatchGroup(key,all){
 const a=all.find(x=>matchKey(x)===key);if(!a||a.status==='outside'||a.source==='concept2'&&a.sport!=='Stakmaskin')throw Error('Källtypen stöds inte för sparande.');
 const others=all.filter(x=>matchKey(x)!==key),pairs=others.filter(x=>strongPair(a,x));
 if(pairs.length>1)throw Error('Flera möjliga överlappningar. Ingen säker matchning.');
 const rows=[a,...pairs],keys=new Set(rows.map(matchKey));
 if(rows.some(x=>x.status==='outside'||x.status==='conflict'||x.status==='already'))throw Error('En källaktivitet är redan kopplad eller har en konflikt.');
 if(all.some(x=>!keys.has(matchKey(x))&&rows.some(r=>overlap(r,x)>2)))throw Error('Ytterligare överlappande aktivitet måste utredas först.');
 // A pair always counts Concept2 time only, even when selected from a Garmin card.
 const primary=rows.find(x=>x.source==='concept2')||a;
 return {primary,rows,keys:[...keys].sort(),seconds:primary.seconds,date:primary.date,sport:primary.sport};
}
function weekOf(date){const t=day(date);if(t===null)throw Error('Ogiltigt datum.');const th=t+((4-(new Date(t).getUTCDay()||7))*DAY),year=new Date(th).getUTCFullYear(),wk=Math.ceil(((th-Date.UTC(year,0,1))/DAY+1)/7),start=wk<27?year-1:year;return {week:wk,season:start+'/'+(start+1)}}
function targetRevision(w,r){return {details:w.details,name:w.name,sport:w.sport,week:w.week,season:w.season,planned_minutes:w.planned_minutes,result:r?{id:r.id,workout_id:r.workout_id,name:r.name,sport:r.sport,actual_minutes:r.actual_minutes,workout_date:r.workout_date,status:r.status}:null}}
function matchChoices(g,workouts,results){
 const {week,season}=weekOf(g.date),by=new Map();for(const r of results){const a=by.get(r.workout_id)||[];a.push(r);by.set(r.workout_id,a);}
 const weekly=[],history=[],seen=new Set();
 for(const w of workouts){const rs=by.get(w.id)||[];if(rs.length>1||!w.details||typeof w.name!=='string')continue;const r=rs[0],linked=Object.keys(w.details.externalSources||{}).length>0||/^(garmin|concept2)-\d+$/.test(w.source_id||'');
  if(w.season===season&&Number(w.week)===week&&!linked&&(!r||r.workout_date===g.date)&&(!w.details.status&&!r||r&&['done','alt','extra'].includes(r.status))&&(!r||r.sport===g.sport))weekly.push({w,r,revision:targetRevision(w,r),same:(r?.sport||w.sport)===g.sport});
  if(r&&r.workout_date<g.date&&r.sport===g.sport)history.push({w,r,revision:targetRevision(w,r),same:true});
 }
 weekly.sort((a,b)=>Number(b.same)-Number(a.same)||Number(!!b.r)-Number(!!a.r)||a.w.name.localeCompare(b.w.name,'sv'));
 history.sort((a,b)=>b.r.workout_date.localeCompare(a.r.workout_date)||a.w.name.localeCompare(b.w.name,'sv'));
 return {weekly,history:history.filter(x=>{const key=x.w.name+'|'+x.r.sport;if(seen.has(key))return false;seen.add(key);return true}).slice(0,100)};
}
// A narrow outdoor-classic family; never conflate outdoor skis, skate or indoor SkiErg.
const outdoorClassic=s=>['Skidor klassiskt','Skidor stakning'].includes(s);
const compatible53=(a,b)=>a===b||(outdoorClassic(a)&&outdoorClassic(b));
const skiGroup53=g=>g.primary?.source==='garmin'&&outdoorClassic(g.sport);
const hasSource53=w=>Object.keys(w.details?.externalSources||{}).length>0||/^(garmin|concept2)-\d+$/.test(w.source_id||'');
const close53=(seconds,mins)=>Number.isFinite(mins)&&Math.abs(seconds/60-mins)<=Math.max(3,Math.max(seconds/60,mins)*.08);
function matchChoices53(g,workouts,results){
 const old=matchChoices(g,workouts,results),week=old.weekly.map(x=>({...x,compatible:x.same||skiGroup53(g)&&compatible53(x.r?.sport||x.w.sport,g.sport)}));
 if(!skiGroup53(g))return {...old,weekly:week,guarded:[]};
 const by=new Map(workouts.map(w=>[w.id,w])),counts=new Map();for(const r of results)counts.set(r.workout_id,(counts.get(r.workout_id)||0)+1);
 const ids=new Set(week.map(x=>x.w.id)),guarded=[];
 for(const r of results){const w=by.get(r.workout_id);if(!w||!w.details||hasSource53(w)||r.workout_date!==g.date||!compatible53(r.sport,g.sport)||!['done','alt','extra'].includes(r.status))continue;
  if(close53(g.seconds,r.actual_minutes))guarded.push(w.id);
  if(counts.get(w.id)!==1||ids.has(w.id))continue;
  week.push({w,r,revision:targetRevision(w,r),same:r.sport===g.sport,compatible:true});ids.add(w.id);
 }
 const score=x=>x.r&&x.compatible? (close53(g.seconds,x.r.actual_minutes)?3:2):x.compatible?1:0;
 week.sort((a,b)=>score(b)-score(a)||Math.abs((a.r?.actual_minutes??a.w.planned_minutes??0)-g.seconds/60)-Math.abs((b.r?.actual_minutes??b.w.planned_minutes??0)-g.seconds/60)||Number(b.same)-Number(a.same)||a.w.name.localeCompare(b.w.name,'sv'));
 return {weekly:week,history:old.history,guarded:[...new Set(guarded)]};
}
function permitted53(items,mode,target){return !items.guarded.length||mode==='match'&&items.guarded.includes(target);}

// 5.3.1: Keep likely matches first, but bind an explicit separate-activity confirmation to the exact visible candidates.
function matchChoices531(g,workouts,results){
 const items=matchChoices53(g,workouts,results),by=new Map(workouts.map(w=>[w.id,w])),guard=new Set(items.guarded);
 const candidates=results.filter(r=>guard.has(r.workout_id)&&r.workout_date===g.date&&compatible53(r.sport,g.sport)&&['done','alt','extra'].includes(r.status)&&close53(g.seconds,r.actual_minutes)).map(r=>({target:r.workout_id,result:r.id,name:by.get(r.workout_id).name,sport:r.sport,minutes:r.actual_minutes,date:r.workout_date,status:r.status})).sort((a,b)=>a.target<b.target?-1:a.target>b.target?1:a.result<b.result?-1:a.result>b.result?1:0);
 return {...items,candidates};
}
function requiresSeparate531(items,mode,target){return !permitted53(items,mode,target);}
function separateRequest531(items,mode,target,confirmed){
 if(!requiresSeparate531(items,mode,target))return null;
 if(confirmed!==true||!items.candidates.length)throw Error('Bekräfta att aktiviteten är separat.');
 return {confirmed:true,candidates:items.candidates};
}

export {matchChoices531,requiresSeparate531,separateRequest531,matchChoices53,compatible53,permitted53,targetRevision,day,iso,DAY,normalG,normalC,otherConcept,collectRecent,chooseMatchGroup,makeGroups,weekOf,matchChoices,matchKey,validId};
