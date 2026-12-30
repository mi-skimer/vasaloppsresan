const {test,before,after}=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),pw=require('playwright');
const root=path.resolve(__dirname,'../..'),load=n=>fs.readFileSync(path.join(root,n),'utf8'),index=load('index.html'),analysis=load('aterhamtning-passanalys.html'),demo=load('vasaloppsresan-borg-test.html'),ad=load('aterhamtning-borg-test.html'),fixture=load('tests/borg/fixture.js');
const engine=process.env.BROWSER_ENGINE||'chromium',base='https://borg.test/';
let b;
before(async()=>{b=await pw[engine].launch({headless:true,...(process.env.CHROMIUM_PATH&&engine==='chromium'?{executablePath:process.env.CHROMIUM_PATH}:{})})});after(()=>b?.close());
const isolated=index.replace(/<script src="\.\/vendor\/supabase[^>]+><\/script>\s*<script>\s*const vasaloppDB = .*?<\/script>/s,()=>'<script>'+fixture+'</script>');
async function setup(t,html=isolated,width=390,opts={}){
 const ctx=await b.newContext({viewport:{width,height:844},isMobile:engine==='webkit',locale:'sv-SE',timezoneId:'Europe/Stockholm'});t.after(()=>ctx.close());
 const p=await ctx.newPage(),errors=[],unexpected=[];
 p.on('pageerror',e=>errors.push(String(e)));p.on('dialog',d=>d.accept());
 await p.clock.install({time:new Date('2026-12-30T12:00:00+01:00')});
 await p.route('**/*',r=>{if(r.request().url()===base)return r.fulfill({contentType:'text/html; charset=utf-8',body:html});if(r.request().url()===base+'favicon.ico')return r.fulfill({status:404});unexpected.push(r.request().url());return r.abort()});
 await p.goto(base);
 if(opts.recovery)await p.locator('#private').waitFor({state:'visible'});else{await p.locator('#trainingView').waitFor({state:'visible'});await p.waitForFunction(()=>syncReady&&!syncBusy&&passes.length>0);}
 t.after(()=>{a.deepEqual(errors,[],'no page error');a.deepEqual(unexpected,[],'no real network')});return p;
}
async function open(p,name){await p.locator('#weeks .pass').filter({hasText:name}).first().click();await p.locator('#modal').waitFor({state:'visible'});await p.waitForFunction(()=>passBorgState?.ready||passBorgState?.reload);}
const status=p=>p.locator('#passBorgMessage').innerText();
const current=p=>p.locator('#passBorg').inputValue();
async function save(p){await p.locator('#modal button[type=submit]').click();await p.locator('#modal').waitFor({state:'hidden',timeout:12000});}
const rpcCount=p=>p.evaluate(()=>demoWrites.filter(x=>x.action==='rpc').length);
test('pass dialog mobile 320/375/390/430: optional Borg, stored values, no overflow and save/reopen',async t=>{
 for(const width of [320,375,390,430]){
  const p=await setup(t,demo,width);await open(p,'Trappintervaller');
  a.equal(await current(p),'');a.equal(await p.locator('#passBorg option').count(),16);
  a.equal(await p.locator('#passBorg').isEnabled(),true);
  a.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
  a.equal(await p.locator('#modal').evaluate(e=>e.scrollWidth<=e.clientWidth+1),true);
  await p.selectOption('#passBorg','16');await save(p);a.equal(await rpcCount(p),1);
  await open(p,'Trappintervaller');a.equal(await current(p),'16');await save(p);a.equal(await rpcCount(p),1);
 }
});
test('existing assessment, legacy and category intact; plan status cannot write; clearing only Borg',async t=>{
 const p=await setup(t);await open(p,'Standardstyrka');a.equal(await current(p),'13');a.match(await p.locator('#passBorgLegacy').innerText(),/5\/10/);
 await p.selectOption('#passBorg','15');await save(p);
 a.deepEqual(await p.evaluate(()=>demoData(demoOwner).pref.prefs.edits[fixtureId(2)]),{rpe:5,type:'Styrka / teknik',borg:15});
 await open(p,'Standardstyrka');await p.selectOption('#passBorg','');await save(p);
 a.deepEqual(await p.evaluate(()=>demoData(demoOwner).pref.prefs.edits[fixtureId(2)]),{rpe:5,type:'Styrka / teknik'});
 await open(p,'Distanspass');a.equal(await p.locator('#passBorg').isDisabled(),true);await save(p);a.equal(await rpcCount(p),2);
});
test('new extra training: existing sync creates distinct result id before Borg save; no duplicate on reopen',async t=>{
 const p=await setup(t);await p.getByRole('button',{name:'+ Extra pass',exact:true}).click();await p.locator('#name').fill('Nytt fiktivt pass');await p.locator('#actual').fill('35');await p.waitForFunction(()=>passBorgState?.ready);await p.selectOption('#passBorg','12');await save(p);
 const r=await p.evaluate(()=>{const db=demoData(demoOwner),w=db.workouts.find(x=>x.details.name==='Nytt fiktivt pass');return {distinct:w.source_id!==w.id,borg:db.pref.prefs.edits[w.id].borg,result:db.results.filter(x=>x.id===w.id).length,payloadHasBorg:Object.hasOwn(w.details,'borg')}});
 a.deepEqual(r,{distinct:true,borg:12,result:1,payloadHasBorg:false});await open(p,'Nytt fiktivt pass');a.equal(await current(p),'12');
});
test('same-field conflict never overwrites; retry after explicit read; unrelated preference changes merged',async t=>{
 const p=await setup(t);await open(p,'Standardstyrka');await p.selectOption('#passBorg','17');
 await p.evaluate(()=>{const db=demoData(demoOwner);db.pref.prefs.edits[fixtureId(2)].borg=18;db.pref.version++});
 await p.locator('#modal button[type=submit]').click();await p.waitForFunction(()=>document.querySelector('#passBorgMessage').textContent.includes('Inget värde skrevs över'));
 a.equal(await rpcCount(p),0);a.equal(await current(p),'17');await p.locator('#passBorgReload').click();await p.waitForFunction(()=>passBorgState?.ready);a.equal(await current(p),'18');
 await p.evaluate(()=>{const db=demoData(demoOwner);db.pref.prefs.edits[fixtureId(3)]={borg:9};db.pref.version++});
 await p.selectOption('#passBorg','16');await save(p);a.equal(await p.evaluate(()=>demoData(demoOwner).pref.prefs.edits[fixtureId(3)].borg),9);
});
test('RPC error, pass sync failure, account switch; no preference data in local storage',async t=>{
 const p=await setup(t);await open(p,'Trappintervaller');await p.selectOption('#passBorg','15');await p.evaluate(()=>demoRpcFailure=true);await p.locator('#modal button[type=submit]').click();await p.waitForFunction(()=>document.querySelector('#passBorgMessage').textContent.includes('kunde inte bekräftas'));a.equal(await p.locator('#modal').isVisible(),true);a.equal(await current(p),'15');a.equal(await p.evaluate(()=>[...testStore.values()].some(s=>s.includes('"borg"'))),false);
 await p.evaluate(()=>demoSwitch(demoOther));await p.locator('#modal').waitFor({state:'hidden'});a.equal(await current(p),'');a.equal(await p.locator('#passBorgLegacy').textContent(),'');
 const q=await setup(t);await open(q,'Trappintervaller');await q.selectOption('#passBorg','15');await q.locator('#actual').fill('42');await q.evaluate(()=>demoSyncFailure=true);await q.locator('#modal button[type=submit]').click();await q.waitForFunction(()=>document.querySelector('#passBorgMessage').textContent.includes('kunde inte bekräftas'));a.equal(await rpcCount(q),0);a.equal(await current(q),'15');
});
test('analysis demo classic scale, save/read and intensity grouping',async t=>{
 const p=await setup(t,ad,390,{recovery:true});await p.locator('#passCards article button').first().click();a.equal(await p.locator('#editBorg option').count(),16);await p.selectOption('#editBorg','14');await p.locator('#saveEdit').click();await p.locator('#savePrefs').click();await p.waitForFunction(()=>document.querySelector('#prefsStatus').textContent.includes('Sparad version 1'));a.match(await p.locator('#passCards article').first().innerText(),/Borg 14/);a.match(await p.locator('#passCards article').first().innerText(),/Hög/);
});
test('saved pass Borg is the same owner document read and updated by the live analysis candidate',async t=>{
 const p=await setup(t);await open(p,'Trappintervaller');await p.selectOption('#passBorg','16');await save(p);
 const initial=await p.evaluate(()=>structuredClone(demoData(demoOwner).pref));const resultId=await p.evaluate(()=>fixtureId(3));
 const fake=ad.slice(ad.indexOf('function makeDemo6(){'),ad.indexOf("'use strict';",ad.indexOf('function makeDemo6(){')));
 const transport=fake+`
 window.supabase={createClient(){const uid='10000000-0000-4000-8000-000000000001';let row=${JSON.stringify(initial)},data=null;
 window.readMockPrefs=()=>structuredClone(row);function fixture(){if(!data){data=makeDemo6();const p=data.results.at(-1);p.id='${resultId}';p.name='Trappintervaller – SkiErg';}return data;}
 return {auth:{getSession:async()=>({data:{session:{user:{id:uid}}}}),getUser:async()=>({data:{user:{id:uid}}}),onAuthStateChange(){}},rpc:async(name,q)=>{if(name==='vasalopp_has_access')return {data:true};if(name==='vasalopp_recovery_snapshot')return {data:fixture().snapshot};if(name==='vasalopp_recovery_preferences_save_v1'){if(q.p_owner!==uid||q.p_expected_version!==row.version)return {data:{status:'conflict'}};row={user_id:uid,version:row.version+1,prefs:q.p_prefs,updated_at:'2026-12-30T12:00:00Z'};return {data:{status:'saved',row}};}throw Error('unexpected RPC');},from(table){return {select(){return {eq(k,v){if(k!=='user_id'||v!==uid)throw Error('not owner');return {maybeSingle:async()=>({data:row}),order(){return {range:async(start,end)=>({data:(table==='vasalopp_workouts'?fixture().workouts.map(w=>({id:w.id,source_id:w.source_id,training_category:w.details.trainingCategory,sources:w.details.externalSources})):fixture().results).slice(start,end+1)})}}}}}}}}}}};`;
 const live=analysis.replace(/<script src="\.\/vendor\/supabase[^>]+><\/script>/,()=>'<script>'+transport+'</script>');
 const q=await setup(t,live,390,{recovery:true});await q.fill('#search','Trappintervaller');await q.locator('#passCards article button').first().click();a.equal(await q.locator('#editBorg').inputValue(),'16');await q.selectOption('#editBorg','12');await q.locator('#saveEdit').click();await q.locator('#savePrefs').click();await q.waitForFunction(()=>document.querySelector('#prefsStatus').textContent.includes('Sparning bekräftad'));
 const remote=await q.evaluate(()=>readMockPrefs());a.equal(remote.prefs.edits[resultId].borg,12);
 await p.evaluate(row=>{demoData(demoOwner).pref=row},remote);await open(p,'Trappintervaller');a.equal(await current(p),'12');
});
