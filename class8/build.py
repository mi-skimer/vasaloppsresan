from pathlib import Path
p=Path(__file__).parent
base=(p/'base-recovery.html').read_text()
analysis=(p/'base-analysis.html').read_text()
pure=analysis[analysis.index('const Recovery6=(()=>{'):analysis.index("const MODE='live'")]
extra=(p/'review8.js').read_text()
s=base
def replace(a,b):
 global s
 assert s.count(a)==1,(a[:150],s.count(a))
 s=s.replace(a,b)
def between(a,b,replacement):
 global s
 i=s.index(a);j=s.index(b,i)
 s=s[:i]+replacement+s[j:]
replace('Vasaloppsresan · Version 4.9.0','Vasaloppsresan · Klassificeringsprov')
replace('Veckoförslag, återhämtning över tre dygn och SkiErg-prestation.','Testversion – sparade val läses, testsparning sker bara i denna vy.')
replace('Garmin uppdateras automatiskt när du öppnar sidan, tidigast efter serverns väntetid. Träningspass ändras inte.','Ingen ny Garmin- eller Concept2-hämtning görs i testvyn. Träningspass och sparade klassificeringar ändras inte.')
replace('>Återhämtning per träningspass</a>','>Ordinarie Återhämtning per träningspass</a>')
replace('<section class="panel chart-panel"><div class="chart-head"><h2>Hur reagerar du på olika pass?</h2>','<section id="coachResponsePanel" class="panel chart-panel"><div class="chart-head"><h2>Hur reagerar du på olika pass?</h2>')
replace('Passnamn används för försiktig SkiErg-klassning, ej bekräftad intensitet.','Samma passtyp, namnregler och träningsform som i Återhämtning per träningspass används. Namnförslag är inte bekräftad intensitet. Dagar med osäkra registreringar utesluts.')
# Insert review directly below the table (before explanatory text).
replace('id="coachResponse"></tbody></table></div>','''id="coachResponse"></tbody></table></div>
<div class="review8-actions"><button type="button" id="review8All">Visa oklassificerade SkiErg-pass</button><button type="button" id="review8Reset" hidden>Återställ testval</button></div>
<p id="review8Status" role="status" aria-live="polite" class="muted"></p>
<section id="review8Panel" hidden aria-labelledby="review8Title"><div class="review8-head"><h3 id="review8Title" tabindex="-1">Klassificera SkiErg-pass</h3><button type="button" id="review8Close">Stäng</button></div><p id="review8Note" class="muted"></p><div id="review8List"></div></section>''')
replace('</style></head>', '''.review8-actions,.review8-head{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:12px}.review8-head{justify-content:space-between}.review8-actions button,.review8-head button,.review8-card button,.review8-link{min-height:44px}.review8-link{font:inherit;text-align:left;color:#146477;text-decoration:underline;background:none;border:0;padding:4px 0;cursor:pointer;white-space:normal}.review8-link:focus-visible{outline:2px solid #177d91}.review8-card{padding:12px;border:1px solid #d1dfe2;border-radius:12px;margin:10px 0;background:#f5f9fa;overflow-wrap:anywhere}.review8-card select,.review8-card button{width:100%;margin:6px 0}.review8-card select{min-height:44px;font:inherit}.review8-card label{display:block;font-weight:600}.review8-card .rule{font-size:.9rem;font-weight:400;display:flex;gap:8px;align-items:flex-start}.review8-card .rule input{flex:none;width:20px;height:20px}.review8-card button:disabled{opacity:.55}.review8-card p{margin:5px 0}
</style></head>''')
# Embed exact audited module + result label adapter, before coach functions.
replace('function coachClass(r){',pure+'\n'+extra+'\nfunction coachClass(r){')
between('function coachClass(r){','function coachRead(','''function coachClass(r){
 if(r.type&&r.minutes!==undefined)return CoachClassification8.label(r);
 // Planned program suggestions have no result preference; use the same name classifier.
 const p={name:r.name,sport:Recovery6.sport(r.sport),savedCategory:null,c2Category:null};
 return CoachClassification8.label({...p,type:Recovery6.categoryFor(p,null,new Map()).type});
}
function coachDayClass(rs){return CoachClassification8.dayLabel(rs);}
''')
replace("['SkiErg intervaller','SkiErg test/tävling','SkiErg ultra']","['SkiErg intervaller','SkiErg tempo/tröskel','SkiErg test/tävling','SkiErg ultra']")
replace("if((mins>0&&!rs.length)||rs.reduce((s,r)=>s+r.actual_minutes,0)!==mins)continue;","if((mins>0&&!rs.length)||rs.some(r=>r.ambiguous||!r.minutes)||rs.reduce((s,r)=>s+r.actual_minutes,0)!==mins)continue;")
replace("return Number.isFinite(mins)&&rs.reduce((sum,r)=>sum+r.actual_minutes,0)===mins;","return Number.isFinite(mins)&&!rs.some(r=>r.ambiguous||!r.minutes)&&rs.reduce((sum,r)=>sum+r.actual_minutes,0)===mins;")
replace('<option>SkiErg planlösa timme</option><option>Blandad träningsdag</option>','<option>SkiErg planlösa timme</option><option>SkiErg distans med ryck</option><option>SkiErg tempo/tröskel</option><option>SkiErg långpass</option><option>SkiErg ultra</option><option>SkiErg test/tävling</option><option>SkiErg referenspass</option><option>SkiErg styrka/teknik</option><option>SkiErg ej klassificerad</option><option>Rullskidor</option><option>Roddmaskin</option><option>Upp-/nedvarvning</option><option>Blandad träningsdag</option>')
# Update the table and review whenever the current period or simulated preferences change.
old="for(const g of coachResponses(h,t,coachDetailed,from,d)){const tr=el('tr');for(const v of [g.name,String(g.days),fmt(g.minutes,1),coachFormatDelta(g.hrv,1,1),coachFormatDelta(g.sleep,60),coachFormatDelta(g.rest,1,1)])tr.append(el('td',v));table.append(tr);}"
replace(old,'''for(const g of coachResponses(h,t,coachDetailed,from,d)){
  const tr=el('tr'),cell=el('td');
  if(g.name==='SkiErg ej klassificerad'){const b=el('button',g.name,'review8-link');b.type='button';b.setAttribute('aria-label','Klassificera SkiErg-pass från '+g.days+' dagar');b.onclick=()=>openReview8('group');cell.append(b);}else cell.textContent=g.name;
  tr.append(cell);for(const v of [String(g.days),fmt(g.minutes,1),coachFormatDelta(g.hrv,1,1),coachFormatDelta(g.sleep,60),coachFormatDelta(g.rest,1,1)])tr.append(el('td',v));table.append(tr);
 }
 renderReview8();''')
between('async function loadCoachResults(uid,validRequest){',"for(const id of ['coachFeeling'",'''let model8=null,original8=null,prefs8=null,decorated8=null,review8Mode=null;
function resetReview8(){
 model8=null;original8=null;prefs8=null;decorated8=null;review8Mode=null;$('review8Panel').hidden=true;$('review8Reset').hidden=true;$('review8All').disabled=true;$('review8List').replaceChildren();$('review8Note').textContent='';$('review8Status').textContent='';
}
function refreshClass8(){
 decorated8=CoachClassification8.decorate(model8,prefs8);coachDetailed=decorated8.byDate;
 $('review8Reset').hidden=JSON.stringify(prefs8)===JSON.stringify(original8);renderCoach();
}
function review8Range(){const end=$('anchor').value,start=$('coachResponseSpan').value==='all'?training.from:[training.from,coachShift(end,-364)].sort().at(-1);return {start,end};}
function openReview8(mode){if(!model8||!decorated8)return;review8Mode=mode;renderReview8();$('review8Title').focus();$('review8Panel').scrollIntoView({block:'start'});}
function renderReview8(){
 if(!model8||!decorated8)return;
 const {start,end}=review8Range(),items=CoachClassification8.unknown(model8,decorated8,start,end,false);
 $('review8All').disabled=false;$('review8All').textContent='Visa oklassificerade SkiErg-pass ('+items.length+')';
 if(!review8Mode)return;
 $('review8Panel').hidden=false;
 const found=review8Mode==='group'?CoachClassification8.unknown(model8,decorated8,start,end,true):items;
 $('review8Title').textContent=review8Mode==='group'?'Pass bakom tabellraden':'Oklassificerade SkiErg-pass';
 $('review8Note').textContent=found.length+' pass · '+new Set(found.map(p=>p.date)).size+' dagar · '+start+' – '+coachShift(end,-1)+'. Testspara val per pass. Inga ändringar lagras på servern.';
 const list=$('review8List');list.replaceChildren();
 if(!found.length){list.append(el('p','Inga oklassificerade pass återstår i detta urval.','muted'));return;}
 for(const p of found){
  const box=el('article',undefined,'review8-card');box.append(el('h4',p.name),el('p',p.date+' · '+p.minutes+' min · '+p.intensity),el('p',p.typeReason,'muted'));
  if(p.ambiguous)box.append(el('p','Osäkert källunderlag – dagen används inte i jämförelsen.','muted'));
  const lab=el('label','Passtyp'),select=el('select');select.setAttribute('aria-label','Passtyp för '+p.name+' '+p.date);
  const placeholder=el('option','Välj passtyp');placeholder.value='';select.append(placeholder);
  for(const type of Recovery6.types.filter(t=>t!=='Ej klassificerad')){const opt=el('option',type);opt.value=type;select.append(opt);}lab.append(select);
  const rule=el('label',undefined,'rule'),check=el('input');check.type='checkbox';rule.append(check,el('span','Använd även för exakt samma passnamn och ursprungliga träningsform'));
  const save=el('button','Spara testval','primary');save.type='button';save.disabled=true;select.onchange=()=>save.disabled=!select.value;
  save.onclick=()=>{try{prefs8=CoachClassification8.change(model8,prefs8,p.id,select.value,check.checked);$('review8Status').textContent='Testval sparat i vyn. Analysen har uppdaterats; dina riktiga val är oförändrade.';refreshClass8();}catch(e){$('review8Status').textContent='Valet kunde inte tillämpas. Kontrollera passtypen eller använd ett enskilt passval.';}};
  box.append(lab,rule,save);list.append(box);
 }
}
$('review8All').onclick=()=>openReview8('all');$('review8Close').onclick=()=>{review8Mode=null;$('review8Panel').hidden=true;$('review8List').replaceChildren();$('review8Note').textContent='';$('review8All').focus();};
$('review8Reset').onclick=()=>{if(!model8||!original8)return;prefs8=structuredClone(original8);$('review8Status').textContent='Alla tillfälliga testval har återställts. Dina sparade val visas.';refreshClass8();};
async function readOwn8(table,cols,uid,active){
 const all=[],ids=new Set();for(let i=0;i<30000;i+=500){if(!active())throw Error('Avbruten');const r=await db.from(table).select(cols).eq('user_id',uid).order('id',{ascending:true}).range(i,i+499);
 if(!active()||r.error||!Array.isArray(r.data)||r.data.length>500)throw Error('Ofullständig hämtning');for(const p of r.data){if(typeof p?.id!=='string'||ids.has(p.id))throw Error('Dubblett');ids.add(p.id);all.push(p);}if(r.data.length<500)return all;}throw Error('För stort underlag');
}
async function loadCoachResults(input,uid,active){
 const access=await db.rpc('vasalopp_has_access');if(!active()||access.error||access.data!==true)throw Error('Åtkomst saknas');
 const [w,r,p]=await Promise.all([readOwn8('vasalopp_workouts','id,source_id,training_category:details->>trainingCategory,sources:details->externalSources',uid,active),readOwn8('vasalopp_results','id,workout_id,workout_date,name,sport,actual_minutes,status',uid,active),db.from('vasalopp_recovery_preferences_v1').select('user_id,version,prefs,updated_at').eq('user_id',uid).maybeSingle()]);
 if(!active())return;if(p.error||p.data!==null&&p.data?.user_id!==uid)throw Error('Val kunde inte läsas');
 const final=await db.auth.getUser();if(!active())return;if(final.error||final.data?.user?.id!==uid){clearPrivate('Kontot har ändrats.');return;}
 const model=Recovery6.buildModel(w.map(a=>({id:a.id,source_id:a.source_id,details:{trainingCategory:a.training_category,externalSources:a.sources}})),r,input),prefs=RecoveryPrefs.readRow(p.data).prefs;
 if(!active())return;model8=model;original8=structuredClone(prefs);prefs8=structuredClone(prefs);refreshClass8();if(location.hash==='#coachResponsePanel')requestAnimationFrame(()=>$('coachResponsePanel').scrollIntoView({block:'start'}));
}
''')
replace("++requestEpoch;coachWeekProgram=null;","++requestEpoch;resetReview8();coachWeekProgram=null;")
replace("coachWeekProgram=null;coachWeekMessage='Hämtar kommande veckas program…';coachDetailed=null;coachDetailMessage='Hämtar egna genomförda pass…';\n showSnapshot(input);","resetReview8();coachWeekProgram=null;coachWeekMessage='Hämtar kommande veckas program…';coachDetailed=null;coachDetailMessage='Hämtar egna genomförda pass…';\n showSnapshot(input);")
between('async function loadReferenceDetails(currentRequest){','async function loadCoachSnapshot(','''// Isolated test: no outside Garmin/Concept2 calls.
''')
replace("await loadReferenceDetails(currentRequest);if(!currentRequest())return;","refImportMessage='Externa referensintervall hämtas inte i detta skrivskyddade prov.';renderReference();")
replace("await loadCoachResults(uid,currentRequest);","await loadCoachResults(input,uid,currentRequest);")
between("snapshotShown=true;$('msg').textContent='Historiken är hämtad. Kontrollerar Garmin…';"," }catch(e){if(currentRequest()){if(!snapshotShown)",'''snapshotShown=true;$('msg').textContent=model8?'Sparad historik och egna klassificeringar inlästa. Testval lagras bara i sidans minne.':'Sparad historik inläst, men klassificeringarna kunde inte verifieras.';
''')
# Do not auto refresh, which would discard unsaved test choices; explicitly refresh with confirmation.
replace("$('refreshPrivate').onclick=loadPrivate;","$('refreshPrivate').onclick=()=>{if(model8&&JSON.stringify(prefs8)!==JSON.stringify(original8)&&!confirm('Läs in på nytt och återställ tillfälliga testval?'))return;loadPrivate();};")
replace("document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!loading&&Date.now()-lastAttempt>=15*60*1000)loadPrivate();});","")
# Block unauthenticated/private failure and never fall back to old classifier.
replace("if(activeUser&&activeUser!==uid){clearPrivate('Kontot har ändrats.');return;}activeUser=uid;","if(activeUser&&activeUser!==uid){clearPrivate('Kontot har ändrats.');return;}activeUser=uid;\n  const access=await db.rpc('vasalopp_has_access');if(!currentRequest())return;if(access.error||access.data!==true){clearPrivate('Kontot saknar verifierad åtkomst.');return;}")
# On type/period changes review recalculates. No secret/client tokens or source data embedded.
assert 'db.functions.invoke(' not in s
assert 'vasalopp_recovery_preferences_save_v1' not in s
(p/'aterhamtning-klassificering-test.html').write_text(s)
