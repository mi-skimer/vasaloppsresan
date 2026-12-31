/* Coach presentation of the canonical Recovery6 categories. No independent pass classifier. */
const CoachClassification8=(()=>{
 const R=Recovery6,P=RecoveryPrefs;
 function label(p){
  if(R.aux(p))return 'aux';
  if(p.sport!=='SkiErg')return p.sport;
  const labels={'Lugn distans':'lugn distans','Distans med fartvariation':'distans med ryck','Långpass':'långpass','Intervaller':'intervaller','Tempo / tröskel':'tempo/tröskel','Styrka / teknik':'styrka/teknik','Referenspass':'referenspass','Test / tävling':'test/tävling','Ej klassificerad':'ej klassificerad'};
  // Preserve the familiar display subgroups only within their canonical category.
  if(p.type==='Lugn distans'&&/planlösa timme/.test(R.norm(p.name)))return 'SkiErg planlösa timme';
  if(p.type==='Långpass'&&/backyard|ultra/.test(R.norm(p.name)))return 'SkiErg ultra';
  return 'SkiErg '+(labels[p.type]||'ej klassificerad');
 }
 function dayLabel(rs){if(!rs.length)return 'Ingen registrerad träning';const cats=[...new Set(rs.map(label).filter(x=>x!=='aux'))];return !cats.length?'Upp-/nedvarvning':cats.length===1?cats[0]:'Blandad träningsdag';}
 function decorate(model,prefs){
  const v=P.normalize(prefs),rows=R.decorate(model,new Map(Object.entries(v.edits)),new Map(Object.entries(v.rules)),new Map(Object.entries(v.bands))),byDate=new Map();
  for(const p of rows){const a=byDate.get(p.date)||[];a.push({...p,actual_minutes:p.minutes});byDate.set(p.date,a);}
  return {rows,byDate};
 }
 function eligible(model,d){const a=model.days.get(d);return !!a&&!a.ambiguous&&model.days.has(R.shift(d,1));}
 function unknown(model,decorated,start,end,groupOnly){
  return decorated.rows.filter(p=>p.date>=start&&p.date<end&&p.sport==='SkiErg'&&p.type==='Ej klassificerad'&&(!groupOnly||eligible(model,p.date)&&dayLabel(decorated.byDate.get(p.date)||[])==='SkiErg ej klassificerad'));
 }
 function change(model,prefs,id,type,applyRule){
  const p=model.rows.find(x=>x.id===id);
  if(!p||!R.types.includes(type)||type==='Ej klassificerad')throw Error('Ogiltigt val');
  const current=decorate(model,prefs).rows.find(x=>x.id===id);
  if(current.sport!=='SkiErg'||current.type!=='Ej klassificerad')throw Error('Passet är inte längre oklassificerat');
  const next=structuredClone(P.normalize(prefs));
  next.edits[id]={...next.edits[id],type};
  if(applyRule){
   const key=R.nameKey(current);if(!R.norm(current.name)||Object.hasOwn(next.rules,key)&&next.rules[key]!==type)throw Error('Befintlig namnregel behöver granskas separat');
   next.rules[key]=type;
  }
  return P.normalize(next);
 }
 return {label,dayLabel,decorate,eligible,unknown,change};
})();
