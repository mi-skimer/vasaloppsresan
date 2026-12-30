const {test,before,after}=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),pw=require('playwright');
const root=path.resolve(__dirname,'../..'),load=n=>fs.readFileSync(path.join(root,n),'utf8'),pass=load('vasaloppsresan-form-test.html'),demo=load('aterhamtning-form-demo.html'),real=load('aterhamtning-form-lasprov.html');
const engine=process.env.BROWSER_ENGINE||'chromium',base='https://sport.test/';let b;
before(async()=>{b=await pw[engine].launch({headless:true})});after(()=>b?.close());
async function setup(t,html,width=390,main=false){
 const ctx=await b.newContext({viewport:{width,height:844},isMobile:engine==='webkit',locale:'sv-SE',timezoneId:'Europe/Stockholm'});t.after(()=>ctx.close());
 const p=await ctx.newPage(),errors=[],unexpected=[];
 p.on('pageerror',e=>errors.push(String(e)));p.on('dialog',d=>d.accept());
 await p.clock.install({time:new Date('2026-12-30T12:00:00+01:00')});
 await p.route('**/*',r=>{if(r.request().url()===base)return r.fulfill({contentType:'text/html; charset=utf-8',body:html});if(r.request().url()===base+'favicon.ico')return r.fulfill({status:404});unexpected.push(r.request().url());return r.abort()});
 await p.goto(base);
 if(main){await p.locator('#trainingView').waitFor({state:'visible'});await p.waitForFunction(()=>syncReady&&!syncBusy&&passes.length>0);}
 else await p.locator('#private').waitFor({state:'visible'});
 t.after(()=>{a.deepEqual(errors,[],'no page error');a.deepEqual(unexpected,[],'no real network')});return p;
}
async function overflow(p){a.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);}
test('mobile group review: explicit choices, preservation, individual date, independent filters',async t=>{
 for(const width of [320,375,390,430]){
  const p=await setup(t,demo,width);await overflow(p);
  const c=p.locator('#sportSuggestionList article'),count=await p.evaluate(()=>rows.filter(x=>x.proposal).length);a.ok(count>2);
  a.equal(await p.locator('#sportSuggestionList input:checked').count(),0);
  a.equal(await p.locator('#sportApply').isDisabled(),true);
  const before=await p.evaluate(()=>structuredClone(mockPrefs.prefs));
  const classic=c.filter({hasText:'klassisk stil'}).first();await classic.locator('summary').click();await classic.locator('details input').first().check();
  const selected=await p.evaluate(()=>[...sportSelected]);a.equal(selected.length,1);a.equal(await classic.locator('label input').first().evaluate(x=>x.indeterminate),true);
  await p.locator('#sportApply').click();a.equal(await p.evaluate(id=>rows.find(x=>x.id===id).sport,selected[0]),'Rullskidor');
  a.equal(await p.evaluate(id=>rows.find(x=>x.id===id).sourceSport,selected[0]),'Längdskidor');
  await p.locator('#savePrefs').click();await p.waitForFunction(()=>document.querySelector('#prefsStatus').textContent.includes('Sparad version 2'));
  const saved=await p.evaluate(()=>structuredClone(mockPrefs.prefs));
  a.deepEqual(saved.rules,before.rules);a.deepEqual(saved.bands,before.bands);
  for(const [id,e] of Object.entries(before.edits))for(const [k,v] of Object.entries(e))a.deepEqual(saved.edits[id][k],v);
  const skate=c.filter({hasText:'fristil'}).first();await skate.locator('label input').first().check();const keep=await p.evaluate(()=>[...sportSelected]);a.ok(keep.length>1);await p.locator('#sportKeep').click();
  a.equal(await p.evaluate(ids=>ids.every(id=>rows.find(x=>x.id===id).sport==='Längdskidor'&&!rows.find(x=>x.id===id).proposal),keep),true);
  await p.selectOption('#reviewSport','Rullskidor');await p.selectOption('#reviewTechnique','Klassisk');a.match(await p.locator('#passCards').innerText(),/Rullskidor/);
  await p.selectOption('#period','90');a.equal(await p.locator('#sportSuggestionList input:checked').count(),0);await overflow(p);
 }
});
test('pass registration changes only preferences, reload, Borg and category preserved, skate recognized',async t=>{
 const p=await setup(t,pass,390,true);
 const initial=await p.evaluate(()=>{const db=demoData(demoOwner);return {workouts:db.workouts,results:db.results,prefs:db.pref.prefs}});
 await p.getByRole('button',{name:'Testa klassiskt sommarpass'}).click();await p.waitForFunction(()=>passBorgState?.ready);
 a.equal(await p.locator('#passBorg').inputValue(),'12');a.match(await p.locator('#passSportHint').innerText(),/Klassisk/);
 await p.locator('#passUseSuggestion').click();await p.selectOption('#passTechnique','Klassisk');
 await p.locator('#modal button[type=submit]').click();await p.locator('#modal').waitFor({state:'hidden',timeout:12000});
 const after=await p.evaluate(()=>{const db=demoData(demoOwner);return {workouts:db.workouts,results:db.results,prefs:db.pref.prefs,ed:db.pref.prefs.edits[fixtureId(5)],writes:demoWrites}});
 a.deepEqual(after.workouts,initial.workouts);a.deepEqual(after.results,initial.results);a.deepEqual(after.ed,{type:'Lugn distans',borg:12,rpe:5,sport:'Rullskidor',technique:'Klassisk'});
 a.deepEqual(after.prefs.rules,initial.prefs.rules);a.equal(after.writes.filter(x=>x.action==='rpc').length,1);
 await p.getByRole('button',{name:'Testa klassiskt sommarpass'}).click();await p.waitForFunction(()=>passBorgState?.ready);a.equal(await p.locator('#passSportChoice').inputValue(),'Rullskidor');
 a.equal(await p.locator('#passTechnique').inputValue(),'Klassisk');await overflow(p);
 await p.evaluate(()=>document.querySelector('#modal').close());
 await p.getByRole('button',{name:'Testa sommarpass skate'}).click();await p.waitForFunction(()=>passBorgState?.ready);a.match(await p.locator('#passSportHint').innerText(),/Skate/);
 await p.evaluate(()=>demoSwitch(demoOther));await p.locator('#modal').waitFor({state:'hidden'});a.equal(await p.locator('#passSportChoice').inputValue(),'');
});
test('authenticated preview reads existing document and simulates save only, hides on logout',async t=>{
 const fake=demo.slice(demo.indexOf('function makeDemo6(){'),demo.indexOf("const MODE='demo'"));
 const transport=fake+`
 window.supabase={createClient(){const uid='10000000-0000-4000-8000-000000000001';let data=null,row=null,authCb;
 window.mockCalls=[];window.mockLogout=()=>authCb('SIGNED_OUT',null);
 function fixture(){if(!data){data=makeDemo6();const p=data.results.find(x=>/klassisk/.test(x.name));row={user_id:uid,version:4,prefs:{schema:1,edits:{[p.id]:{type:'Intervaller',borg:13,rpe:5}},rules:{'Längdskidor|fiktiv skidåkning – fristil':'Lugn distans'},bands:{}},updated_at:'2026-12-30T12:00:00Z'};}return data;}
 window.serverPrefs=()=>structuredClone(row);
 return {auth:{getSession:async()=>({data:{session:{user:{id:uid}}}}),getUser:async()=>({data:{user:{id:uid}}}),onAuthStateChange(cb){authCb=cb;}},rpc:async(name)=>{mockCalls.push(name);if(name==='vasalopp_has_access')return {data:true};if(name==='vasalopp_recovery_snapshot')return {data:fixture().snapshot};throw Error('unexpected RPC');},from(table){mockCalls.push(table);return {select(){return {eq(k,v){if(k!=='user_id'||v!==uid)throw Error('not owner');return {maybeSingle:async()=>{fixture();return {data:structuredClone(row)};},order(){return {range:async(start,end)=>({data:(table==='vasalopp_workouts'?fixture().workouts.map(w=>({id:w.id,source_id:w.source_id,training_category:w.details.trainingCategory,sources:w.details.externalSources})):fixture().results).slice(start,end+1)})}}}}}}}}}}};`;
 const html=real.replace(/<script src="\.\/vendor\/supabase[^>]+><\/script>/,()=>'<script>'+transport+'</script>');const p=await setup(t,html);
 const prior=await p.evaluate(()=>serverPrefs());await p.locator('#sportSuggestionList article label input').first().check();await p.locator('#sportApply').click();await p.locator('#savePrefs').click();await p.waitForFunction(()=>document.querySelector('#prefsStatus').textContent.includes('Sparad version 5'));
 a.deepEqual(await p.evaluate(()=>serverPrefs()),prior);a.equal(await p.evaluate(()=>mockCalls.some(x=>x.includes('save'))),false);
 await p.evaluate(()=>mockLogout());await p.locator('#private').waitFor({state:'hidden'});a.equal(await p.locator('#sportSuggestionList article').count(),0);
});
test('iPhone feedback: planned pass explains disabled fields, entering time activates selections before save',async t=>{
 for(const width of [320,390]){
  const p=await setup(t,pass,width,true);
  await p.locator('#weeks .pass').filter({hasText:'Distanspass'}).first().click();await p.waitForFunction(()=>passBorgState?.ready);
  a.equal(await p.locator('#status').inputValue(),'');
  a.match(await p.locator('#passAnalysisGate').innerText(),/Ange faktisk tid i minuter/);
  a.equal(await p.locator('#passAnalysisGate').isVisible(),true);
  for(const id of ['passSportChoice','passTechnique','passBorg'])a.equal(await p.locator('#'+id).isDisabled(),true);
  const oldWrites=await p.evaluate(()=>demoWrites.length);
  if(width===320){await p.selectOption('#status','done');a.equal(await p.locator('#passBorg').isDisabled(),true);}
  await p.locator('#actual').fill('60');
  a.equal(await p.locator('#status').inputValue(),'done');
  a.equal(await p.locator('#passAnalysisGate').isVisible(),false);
  for(const id of ['passSportChoice','passTechnique','passBorg'])a.equal(await p.locator('#'+id).isEnabled(),true);
  await p.selectOption('#passSportChoice','Rullskidor');await p.selectOption('#passTechnique','Skate');await p.selectOption('#passBorg','14');
  a.equal(await p.evaluate(()=>demoWrites.length),oldWrites);
  await p.locator('#modal button[type=submit]').click();await p.locator('#modal').waitFor({state:'hidden',timeout:12000});
  const out=await p.evaluate(()=>{const db=demoData(demoOwner),r=db.results.find(x=>x.id===fixtureId(1));return {pref:db.pref.prefs.edits[fixtureId(1)],minutes:r?.actual_minutes,sport:r?.sport}});
  a.deepEqual(out,{pref:{sport:'Rullskidor',technique:'Skate',borg:14},minutes:60,sport:'Skidor'});
  await overflow(p);
 }
});
test('two-client form and technique roundtrip using the exact analysis candidate and shared synthetic owner document',async t=>{
 const p=await setup(t,pass,390,true);
 await p.getByRole('button',{name:'Testa klassiskt sommarpass'}).click();await p.waitForFunction(()=>passBorgState?.ready);
 await p.locator('#passUseSuggestion').click();await p.selectOption('#passTechnique','Klassisk');
 await p.locator('#modal button[type=submit]').click();await p.locator('#modal').waitFor({state:'hidden',timeout:12000});
 const initial=await p.evaluate(()=>structuredClone(demoData(demoOwner).pref));const resultId=await p.evaluate(()=>fixtureId(5));
 const fake=demo.slice(demo.indexOf('function makeDemo6(){'),demo.indexOf("const MODE='demo'"));
 const transport=fake+`
 window.supabase={createClient(){const uid='10000000-0000-4000-8000-000000000001';let row=${JSON.stringify(initial)},data;
 window.serverPrefs=()=>structuredClone(row);function fixture(){if(!data){data=makeDemo6();const p=data.results.find(x=>/klassisk/.test(x.name));p.id='${resultId}';p.name='Fiktivt sommarpass – klassiskt';}return data;}
 return {auth:{getSession:async()=>({data:{session:{user:{id:uid}}}}),getUser:async()=>({data:{user:{id:uid}}}),onAuthStateChange(){}},rpc:async(name,q)=>{if(name==='vasalopp_has_access')return {data:true};if(name==='vasalopp_recovery_snapshot')return {data:fixture().snapshot};if(name==='vasalopp_recovery_preferences_save_v1'){if(q.p_owner!==uid||q.p_expected_version!==row.version)return {data:{status:'conflict'}};row={user_id:uid,version:row.version+1,prefs:q.p_prefs,updated_at:'2026-12-30T12:00:00Z'};return {data:{status:'saved',row}};}throw Error('unexpected RPC');},from(table){return {select(){return {eq(k,v){if(k!=='user_id'||v!==uid)throw Error('not owner');return {maybeSingle:async()=>({data:structuredClone(row)}),order(){return {range:async(start,end)=>({data:(table==='vasalopp_workouts'?fixture().workouts.map(w=>({id:w.id,source_id:w.source_id,training_category:w.details.trainingCategory,sources:w.details.externalSources})):fixture().results).slice(start,end+1)})}}}}}}}}}}};`;
 const analysis=load('aterhamtning-passanalys.html').replace(/<script src="\.\/vendor\/supabase[^>]+><\/script>/,()=>'<script>'+transport+'</script>');
 const q=await setup(t,analysis);await q.locator('#search').fill('Fiktivt sommarpass – klassiskt');
 await q.locator('#passCards article button').first().click();a.equal(await q.locator('#editSport').inputValue(),'Rullskidor');a.equal(await q.locator('#editTechnique').inputValue(),'Klassisk');a.equal(await q.locator('#editBorg').inputValue(),'12');
 await q.selectOption('#editTechnique','Skate');await q.locator('#saveEdit').click();await q.locator('#savePrefs').click();await q.waitForFunction(()=>document.querySelector('#prefsStatus').textContent.includes('Sparning bekräftad'));
 const remote=await q.evaluate(()=>serverPrefs());a.deepEqual(remote.prefs.edits[resultId],{...initial.prefs.edits[resultId],technique:'Skate'});
 a.deepEqual(remote.prefs.rules,initial.prefs.rules);a.deepEqual(remote.prefs.bands,initial.prefs.bands);for(const [id,v] of Object.entries(initial.prefs.edits))if(id!==resultId)a.deepEqual(remote.prefs.edits[id],v);
 await p.evaluate(row=>{demoData(demoOwner).pref=row},remote);await p.getByRole('button',{name:'Testa klassiskt sommarpass'}).click();await p.waitForFunction(()=>passBorgState?.ready);
 a.equal(await p.locator('#passSportChoice').inputValue(),'Rullskidor');a.equal(await p.locator('#passTechnique').inputValue(),'Skate');a.equal(await p.locator('#passBorg').inputValue(),'12');
});
