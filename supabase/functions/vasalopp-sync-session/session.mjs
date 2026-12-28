import {matchKey,matchChoices,targetRevision,makeGroups} from './core.mjs';
function overlap(a,b){return Math.max(0,Math.min(a.end,b.end)-Math.max(a.start,b.start))}
// Shared by the isolated test UI and the server. No source identities from the client are trusted.
const skiSport=s=>/^(skierg|stakmaskin|stakmadskin)$/.test(String(s??'').trim().toLowerCase().replace(/\s+/g,''));
const closeMinutes=(a,b)=>Math.abs(a-b)<=Math.max(3,Math.max(a,b)*.08);
const sessionMachine=g=>g.source==='garmin'&&(skiSport(g.sport)||g.sport==='Roddmaskin'||['indoor_rowing','fitness_equipment','elliptical'].includes(g.type));
function chooseSession(key,all){
 const selected=all.find(x=>matchKey(x)===key);if(!selected)return null;
 const gs=selected.source==='garmin'?(sessionMachine(selected)?[selected]:[]):selected.source==='concept2'&&selected.sport==='Stakmaskin'?all.filter(x=>sessionMachine(x)&&overlap(x,selected)>2):[];
 if(gs.length!==1)return null;
 const g=gs[0],parts=all.filter(x=>x.source==='concept2'&&x.sport==='Stakmaskin'&&overlap(g,x)>2).sort((a,b)=>a.start-b.start||a.id.localeCompare(b.id));
 if(parts.length<2)return null;
 const rows=[g,...parts],keys=rows.map(matchKey).sort(),set=new Set(keys);
 const fail=()=>{throw Error('Flerdelad SkiErg-matchning är osäker. Kontrollera tider, distans och redan kopplade aktiviteter.');};
 if(parts.length>5||!set.has(key)||set.size!==rows.length||rows.some(x=>x.date!==g.date||x.status&&x.status!=='new')||
  parts.some((p,i)=>p.end<=p.start||overlap(g,p)/(p.end-p.start)<.9||parts.slice(i+1).some(q=>overlap(p,q)>0))||
  all.some(x=>!set.has(matchKey(x))&&rows.some(r=>overlap(r,x)>2)))fail();
 const seconds=parts.reduce((s,p)=>s+p.seconds,0),meters=parts.reduce((s,p)=>s+p.meters,0);
 if(!Number.isFinite(seconds)||seconds<=0||Math.abs(seconds-g.seconds)>Math.max(60,.08*Math.max(seconds,g.seconds))||
  seconds/(g.end-g.start)<.85||
  (g.meters>0&&Math.abs(g.meters-meters)>Math.max(50,.05*Math.max(g.meters,meters))))fail();
 // Anchor Garmin exactly once, on the longest non-warmup/cooldown part. Its pulse describes the whole session.
 const anchor=parts.filter(p=>!/uppvärmning|nedvarvning/i.test(p.name)).sort((a,b)=>b.seconds-a.seconds||a.start-b.start)[0]||parts.reduce((a,b)=>b.seconds>a.seconds?b:a);
 return {g,parts,rows,keys,anchor,seconds,date:g.date};
}
function sessionChoices(part,workouts,results){
 const normalizedW=workouts.map(w=>({...w,sport:skiSport(w.sport)?'Stakmaskin':w.sport}));
 const normalizedR=results.map(r=>({...r,sport:skiSport(r.sport)?'Stakmaskin':r.sport}));
 const list=matchChoices(part,normalizedW,normalizedR),restore=x=>{
  const w=workouts.find(w=>w.id===x.w.id),r=x.r?results.find(r=>r.id===x.r.id):null;
  return {w,r,revision:targetRevision(w,r),same:skiSport(r?.sport||w.sport)};
 };
 return {weekly:list.weekly.map(restore).filter(x=>x.same&&(!x.r||closeMinutes(x.r.actual_minutes,part.seconds/60))).sort((a,b)=>Number(!!b.r)-Number(!!a.r)||Math.abs((a.r?.actual_minutes||a.w.planned_minutes||0)-part.seconds/60)-Math.abs((b.r?.actual_minutes||b.w.planned_minutes||0)-part.seconds/60)),
 history:list.history.map(restore)};
}
function missingManualPart(session,selections,workouts,results){
 const selected=new Set(selections.filter(x=>x.mode==='match').map(x=>x.target));
 return session.parts.some(p=>sessionChoices(p,workouts,results).weekly.some(x=>x.r&&!selected.has(x.w.id)));
}
function sessionPacks(session,rawG,rawC){
 return session.parts.map((part,i)=>{
  const group='session:'+part.id;
  const rows=[{...part,group,status:'new',addedSeconds:part.seconds}];
  if(part===session.anchor)rows.push({...session.g,group,status:'complement',addedSeconds:0});
  const p=makeGroups({rows},rawG,rawC)[0],m=p.details.externalSources.garmin;
  p.details.externalSources.concept2.batch='owner-confirmed-session-5.2.0';
  if(m){m.batch='owner-confirmed-session-5.2.0';m.scope='whole-session';for(const activity of m.activities)activity.scope='whole-session';}
  p.details.sessionMatch={version:'5.2.0',garminActivityId:session.g.id,partIndex:i+1,partCount:session.parts.length,scope:'whole-session',totalConceptSeconds:session.seconds};
  return p;
 });
}

export {chooseSession,sessionChoices,missingManualPart,sessionPacks,skiSport,closeMinutes};
