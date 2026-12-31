from pathlib import Path
p=Path(__file__).parent
base=(p/'base-recovery.html').read_text()
s=(p/'accepted-test.html').read_text()
def replace(a,b):
 global s
 assert s.count(a)==1,(a[:120],s.count(a))
 s=s.replace(a,b)
def between(a,b,replacement):
 global s
 i=s.index(a);j=s.index(b,i)
 s=s[:i]+replacement+s[j:]
replace('Vasaloppsresan · Klassificeringsprov','Vasaloppsresan · Version 4.10.0')
replace('Testversion – sparade val läses, testsparning sker bara i denna vy.','Veckoförslag, återhämtning över tre dygn och SkiErg-prestation.')
replace('Ingen ny Garmin- eller Concept2-hämtning görs i testvyn. Träningspass och sparade klassificeringar ändras inte.','Garmin uppdateras automatiskt när du öppnar sidan, tidigast efter serverns väntetid. Träningspass ändras inte.')
replace('>Ordinarie Återhämtning per träningspass</a>','>Återhämtning per träningspass</a>')
replace('Version 4.9.0 · Träningspass','Version 4.10.0 · Träningspass')
replace('<button type="button" id="review8Reset" hidden>Återställ testval</button>','<button type="button" id="review8Read" disabled>Läs sparade val</button>')
# Keep the owner-reviewed interface; restore sync and introduce explicit, atomic saving.
between('let model8=null,original8=null,prefs8=null,decorated8=null,review8Mode=null;','async function readOwn8(','''let model8=null,prefs8=null,decorated8=null,review8Mode=null,prefVersion8=0,prefBusy8=false,prefConflict8=false;
let review8Draft=new Map();
function resetReview8(){
 model8=null;prefs8=null;decorated8=null;review8Mode=null;prefVersion8=0;prefBusy8=false;prefConflict8=false;review8Draft.clear();$('review8Panel').hidden=true;$('review8Read').disabled=true;$('review8All').disabled=true;$('review8List').replaceChildren();$('review8Note').textContent='';$('review8Status').textContent='';
}
function refreshClass8(){
 decorated8=CoachClassification8.decorate(model8,prefs8);coachDetailed=decorated8.byDate;
 const remaining=new Set(decorated8.rows.filter(p=>p.sport==='SkiErg'&&p.type==='Ej klassificerad').map(p=>p.id));for(const id of review8Draft.keys())if(!remaining.has(id))review8Draft.delete(id);
 renderCoach();
}
function review8Range(){const end=$('anchor').value,start=$('coachResponseSpan').value==='all'?training.from:[training.from,coachShift(end,-364)].sort().at(-1);return {start,end};}
function openReview8(mode){if(!model8||!decorated8)return;review8Mode=mode;renderReview8();$('review8Title').focus();$('review8Panel').scrollIntoView({block:'start'});}
function review8Writable(){return !!(model8&&activeUser&&!loading&&!prefBusy8&&!prefConflict8);}
function lockReview8(){
 $('review8Read').disabled=!model8||loading||prefBusy8;
 $('refreshPrivate').disabled=loading||prefBusy8;
 for(const box of $('review8List').querySelectorAll('article')){
  const select=box.querySelector('select'),check=box.querySelector('input'),save=box.querySelector('button');
  select.disabled=check.disabled=!review8Writable();save.disabled=!review8Writable()||!select.value;
 }
}
function renderReview8(){
 if(!model8||!decorated8)return;
 const {start,end}=review8Range(),items=CoachClassification8.unknown(model8,decorated8,start,end,false);
 $('review8All').disabled=false;$('review8All').textContent='Visa oklassificerade SkiErg-pass ('+items.length+')';lockReview8();
 if(!review8Mode)return;
 $('review8Panel').hidden=false;
 const found=review8Mode==='group'?CoachClassification8.unknown(model8,decorated8,start,end,true):items;
 $('review8Title').textContent=review8Mode==='group'?'Pass bakom tabellraden':'Oklassificerade SkiErg-pass';
 $('review8Note').textContent=found.length+' pass · '+new Set(found.map(p=>p.date)).size+' dagar · '+start+' – '+coachShift(end,-1)+'. Spara passtyp per pass. Dina val synkroniseras med Återhämtning per träningspass.';
 const list=$('review8List');list.replaceChildren();
 if(!found.length){list.append(el('p','Inga oklassificerade pass återstår i detta urval.','muted'));return;}
 for(const p of found){
  const box=el('article',undefined,'review8-card');box.append(el('h4',p.name),el('p',p.date+' · '+p.minutes+' min · '+p.intensity),el('p',p.typeReason,'muted'));
  if(p.ambiguous)box.append(el('p','Osäkert källunderlag – dagen används inte i jämförelsen.','muted'));
  const lab=el('label','Passtyp'),select=el('select');select.setAttribute('aria-label','Passtyp för '+p.name+' '+p.date);
  const placeholder=el('option','Välj passtyp');placeholder.value='';select.append(placeholder);
  for(const type of Recovery6.types.filter(t=>t!=='Ej klassificerad')){const opt=el('option',type);opt.value=type;select.append(opt);}lab.append(select);
  const rule=el('label',undefined,'rule'),check=el('input');check.type='checkbox';rule.append(check,el('span','Använd även för exakt samma passnamn och ursprungliga träningsform'));
  const save=el('button','Spara klassificering','primary');save.type='button';
  const draft=review8Draft.get(p.id);select.value=draft?.type||'';check.checked=draft?.rule===true;
  const changed=()=>{if(select.value||check.checked)review8Draft.set(p.id,{type:select.value,rule:check.checked});else review8Draft.delete(p.id);lockReview8();};
  select.onchange=check.onchange=changed;
  save.onclick=()=>saveReview8(p.id,select.value,check.checked);
  box.append(lab,rule,save);list.append(box);
 }
 lockReview8();
}
async function owner8(uid,active){
 const {data:s,error:se}=await db.auth.getSession();if(!active())return false;
 if(se||s?.session?.user?.id!==uid){clearPrivate('Kontot har ändrats.');return false;}
 const {data:u,error:ue}=await db.auth.getUser();if(!active())return false;
 if(ue||u?.user?.id!==uid){clearPrivate('Kontot kunde inte verifieras.');return false;}
 return true;
}
async function saveReview8(id,type,rule){
 if(!review8Writable())return;
 let sent;try{sent=CoachClassification8.change(model8,prefs8,id,type,rule);}catch(e){$('review8Status').textContent='Valet kunde inte tillämpas. Kontrollera passtypen eller använd ett enskilt passval.';return;}
 const uid=activeUser,token=requestEpoch,version=prefVersion8,active=()=>token===requestEpoch&&activeUser===uid;
 prefBusy8=true;$('review8Status').textContent='Sparar klassificering…';lockReview8();
 try{
  if(!await owner8(uid,active))return;
  const res=await db.rpc('vasalopp_recovery_preferences_save_v1',{p_owner:uid,p_expected_version:version,p_prefs:sent});
  if(!active()||!await owner8(uid,active))return;
  if(res.error)throw Error('Sparningen kunde inte verifieras');
  const stored=RecoveryPrefs.outcome(res.data,version,sent);
  if(!stored){prefConflict8=true;$('review8Status').textContent='Valen har ändrats på en annan enhet. Inget skrevs över. Tryck Läs sparade val och granska igen.';return;}
  prefs8=stored.prefs;prefVersion8=stored.version;review8Draft.delete(id);
  $('review8Status').textContent='Klassificeringen sparad. Återhämtningsanalysen är uppdaterad.';refreshClass8();
 }catch(e){if(active()){prefConflict8=true;$('review8Status').textContent='Sparningen kunde inte verifieras. Tryck Läs sparade val för att kontrollera innan du försöker igen.';}}
 finally{if(active()){prefBusy8=false;lockReview8();}}
}
async function reloadReview8(){
 if(!model8||loading||prefBusy8)return;
 const uid=activeUser,token=requestEpoch,active=()=>token===requestEpoch&&activeUser===uid;
 prefBusy8=true;lockReview8();$('review8Status').textContent='Läser sparade val…';
 try{
  if(!await owner8(uid,active))return;
  const p=await db.from('vasalopp_recovery_preferences_v1').select('user_id,version,prefs,updated_at').eq('user_id',uid).maybeSingle();
  if(!active()||!await owner8(uid,active))return;
  if(p.error||p.data!==null&&p.data?.user_id!==uid)throw Error('Val kunde inte läsas');
  const row=RecoveryPrefs.readRow(p.data);prefs8=row.prefs;prefVersion8=row.version;prefConflict8=false;
  $('review8Status').textContent='Sparade val inlästa. Kontrollera dina val innan du sparar.';refreshClass8();
 }catch(e){if(active()){$('review8Status').textContent='Sparade val kunde inte läsas. Försök igen.';prefConflict8=true;}}
 finally{if(active()){prefBusy8=false;lockReview8();}}
}
$('review8All').onclick=()=>openReview8('all');$('review8Close').onclick=()=>{review8Mode=null;$('review8Panel').hidden=true;$('review8List').replaceChildren();$('review8Note').textContent='';$('review8All').focus();};
$('review8Read').onclick=reloadReview8;
''')
replace("const model=Recovery6.buildModel(w.map(a=>({id:a.id,source_id:a.source_id,details:{trainingCategory:a.training_category,externalSources:a.sources}})),r,input),prefs=RecoveryPrefs.readRow(p.data).prefs;","const model=Recovery6.buildModel(w.map(a=>({id:a.id,source_id:a.source_id,details:{trainingCategory:a.training_category,externalSources:a.sources}})),r,input),stored=RecoveryPrefs.readRow(p.data);")
replace("if(!active())return;model8=model;original8=structuredClone(prefs);prefs8=structuredClone(prefs);refreshClass8();","if(!active())return;model8=model;prefs8=stored.prefs;prefVersion8=stored.version;prefConflict8=false;refreshClass8();")
# Restore integrations exactly from the production original (except review gate).
ref=base[base.index('async function loadReferenceDetails('):base.index('async function loadCoachSnapshot(')]
replace('// Isolated test: no outside Garmin/Concept2 calls.\n',ref)
replace("refImportMessage='Externa referensintervall hämtas inte i detta skrivskyddade prov.';renderReference();","await loadReferenceDetails(currentRequest);if(!currentRequest())return;")
orig_sync=base[base.index("snapshotShown=true;$('msg').textContent='Historiken är hämtad. Kontrollerar Garmin…';"):base.index(" }catch(e){if(currentRequest()){if(!snapshotShown)")]
between("snapshotShown=true;$('msg').textContent=model8?"," }catch(e){if(currentRequest()){if(!snapshotShown)",orig_sync)
replace("if(loading)return;\n const token=++requestEpoch;loading=true;","if(loading||prefBusy8)return;\n const token=++requestEpoch;loading=true;")
replace("lastAttempt=Date.now();$('refreshPrivate').disabled=true;","lastAttempt=Date.now();$('refreshPrivate').disabled=true;lockReview8();")
replace("finally{if(currentRequest()){loading=false;$('refreshPrivate').disabled=false;}}","finally{if(currentRequest()){loading=false;lockReview8();}}")
replace("$('refreshPrivate').onclick=()=>{if(model8&&JSON.stringify(prefs8)!==JSON.stringify(original8)&&!confirm('Läs in på nytt och återställ tillfälliga testval?'))return;loadPrivate();};","$('refreshPrivate').onclick=()=>{if(review8Draft.size&&!confirm('Läs in historiken igen? Osparade klassificeringsval i formuläret försvinner.'))return;loadPrivate();};")
replace("if(!activeUser&&!loading)setTimeout(loadPrivate,0);\n });\n \n window.addEventListener","if(!activeUser&&!loading)setTimeout(loadPrivate,0);\n });\n document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!loading&&!prefBusy8&&!review8Draft.size&&Date.now()-lastAttempt>=15*60*1000)loadPrivate();});\n window.addEventListener")
assert 'Spara testval' not in s and 'original8' not in s and 'review8Reset' not in s
assert s.count("db.rpc('vasalopp_recovery_preferences_save_v1'")==1
(p/'aterhamtning.html').write_text(s)
