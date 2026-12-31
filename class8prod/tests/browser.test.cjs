const {test,before,after}=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),pw=require('playwright');
const root=path.resolve(__dirname,'..'),source=fs.readFileSync(root+'/aterhamtning.html','utf8'),analysis=fs.readFileSync(root+'/base-analysis.html','utf8'),mock=fs.readFileSync(__dirname+'/mock.js','utf8'),base='https://recovery.test/';
let b;const engine=process.env.BROWSER_ENGINE||'chromium';
before(async()=>{b=await pw[engine].launch({headless:true})});after(()=>b?.close());
async function setup(t,width=390,override='',which='coach'){
 const html=(which==='coach'?source:analysis).replace(/<script src="\.\/vendor\/supabase[^>]+><\/script>/,()=>'<script>'+mock+'\n'+override+'</script>');
 const ctx=await b.newContext({viewport:{width,height:844},isMobile:engine==='webkit',locale:'sv-SE',timezoneId:'Europe/Stockholm'});t.after(()=>ctx.close());
 const p=await ctx.newPage(),errors=[],unexpected=[];p.on('pageerror',e=>errors.push(String(e)));
 await p.route('**/*',r=>{if(r.request().url()===base)return r.fulfill({contentType:'text/html; charset=utf-8',body:html});if(r.request().url()===base+'favicon.ico')return r.fulfill({status:404});unexpected.push(r.request().url());return r.abort()});await p.goto(base);
 t.after(()=>{a.deepEqual(errors,[]);a.deepEqual(unexpected,[]);});return p;
}
const ready=p=>p.waitForFunction(()=>!!model8&&!loading&&!prefBusy8);
const unknown=p=>p.locator('#coachResponse tr').filter({hasText:'SkiErg ej klassificerad'});
const card=(p,name)=>p.locator('#review8List article').filter({hasText:name}).first();
const saved=p=>p.waitForFunction(()=>document.querySelector('#review8Status').textContent.includes('Klassificeringen sparad'));
async function save(p,name,type,rule=false){const c=card(p,name);await c.locator('select').selectOption(type);if(rule)await c.locator('input').check();await c.getByRole('button',{name:'Spara klassificering'}).click();await saved(p);}
test('mobile drilldown, correct dates, 3 days versus 4 passes, prior classifications and no implicit writes',async t=>{
 for(const width of [320,375,390,430]){
  const p=await setup(t,width);await ready(p);a.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
  a.equal(await unknown(p).locator('td').nth(1).innerText(),'3');a.equal(await p.evaluate(()=>decorated8.rows.find(x=>x.id===mockData.ids.manual).type),'Intervaller');a.match(await p.locator('#coachResponse').innerText(),/Rullskidor/);
  await unknown(p).getByRole('button').click();a.equal(await p.locator('#review8List article').count(),3);await p.locator('#review8All').click();a.equal(await p.locator('#review8List article').count(),4);
  a.equal(await p.evaluate(()=>mockCalls.filter(x=>x.includes('preferences_save')).length),0);a.equal(await p.evaluate(()=>mockCalls.filter(x=>x==='function:garmin-health-sync').length),1);
  a.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
 }
});
test('single and group save, persisted exact document and reload; no training writes',async t=>{
 const p=await setup(t);await ready(p);const before=await p.evaluate(()=>structuredClone(mockData));
 await p.locator('#review8All').click();await save(p,'Okänt upplägg B','Intervaller');a.equal(await unknown(p).locator('td').nth(1).innerText(),'2');
 await save(p,'Okänt upplägg A','Lugn distans',true);a.equal(await unknown(p).count(),0);
 const result=await p.evaluate(()=>({data:mockData,prefs:prefs8,ids:mockData.ids,calls:mockCalls,rows:decorated8.rows.map(p=>({id:p.id,type:p.type}))}));a.deepEqual(result.data.workouts,before.workouts);a.deepEqual(result.data.results,before.results);a.deepEqual(result.data.snapshot,before.snapshot);
 a.equal(result.data.pref.version,6);a.deepEqual(result.prefs,result.data.pref.prefs);a.equal(result.prefs.edits[result.ids.a].borg,12);a.equal(result.prefs.rules['SkiErg|okänt upplägg a'],'Lugn distans');a.deepEqual(result.prefs.edits[result.ids.manual],before.pref.prefs.edits[result.ids.manual]);a.deepEqual(result.prefs.edits[result.ids.roller],before.pref.prefs.edits[result.ids.roller]);a.deepEqual(result.prefs.bands,before.pref.prefs.bands);a.equal(result.rows.find(r=>r.id===result.ids.b).type,'Lugn distans');a.equal(result.calls.filter(x=>x.includes('preferences_save')).length,2);
 await p.locator('#review8Read').click();await p.waitForFunction(()=>!prefBusy8);a.equal(await unknown(p).count(),0);
 const fresh=await setup(t,390,'mockData.pref='+JSON.stringify(result.data.pref)+';');await ready(fresh);a.equal(await unknown(fresh).count(),0);
});
test('two-client conflict is refused; explicit re-read preserves changed remote values and draft',async t=>{
 const p=await setup(t);await ready(p);await p.locator('#review8All').click();
 const c=card(p,'Okänt upplägg B');await c.locator('select').selectOption('Intervaller');
 await p.evaluate(()=>{mockData.pref.version++;mockData.pref.prefs.edits[mockData.ids.manual].borg=17;});
 await c.getByRole('button',{name:'Spara klassificering'}).click();await p.waitForFunction(()=>prefConflict8&&!prefBusy8);a.match(await p.locator('#review8Status').innerText(),/Inget skrevs över/);a.equal(await c.getByRole('button').isDisabled(),true);a.equal(await p.evaluate(()=>mockData.pref.prefs.edits[mockData.ids.c]),undefined);
 await p.locator('#review8Read').click();await p.waitForFunction(()=>!prefConflict8&&!prefBusy8);a.equal(await c.locator('select').inputValue(),'Intervaller');await c.getByRole('button').click();await saved(p);
 a.equal(await p.evaluate(()=>mockData.pref.prefs.edits[mockData.ids.manual].borg),17);a.equal(await p.evaluate(()=>mockData.pref.prefs.edits[mockData.ids.c].type),'Intervaller');
});
test('unknown outcome after real persistence requires re-read, not retry; no duplicate save',async t=>{
 const p=await setup(t);await ready(p);await p.locator('#review8All').click();await p.evaluate(()=>mockFailureAfterSave=true);const c=card(p,'Okänt upplägg B');await c.locator('select').selectOption('Intervaller');await c.getByRole('button').click();
 await p.waitForFunction(()=>prefConflict8&&!prefBusy8);a.match(await p.locator('#review8Status').innerText(),/kunde inte verifieras/);await p.locator('#review8Read').click();await p.waitForFunction(()=>!prefBusy8&&!prefConflict8);
 a.equal(await c.count(),0);a.equal(await p.evaluate(()=>mockData.pref.version),5);a.equal(await p.evaluate(()=>mockCalls.filter(x=>x.includes('preferences_save')).length),1);
});
test('two exact clients read and update the same versioned preference document',async t=>{
 const p=await setup(t);await ready(p);await p.locator('#review8All').click();await save(p,'Okänt upplägg B','Intervaller');
 const initial=await p.evaluate(()=>structuredClone(mockData.pref));
 const q=await setup(t,390,'mockData.pref='+JSON.stringify(initial)+';','analysis');await q.waitForFunction(()=>model&&!loading&&prefReady);
 a.equal(await q.evaluate(()=>rows.find(x=>x.id===mockData.ids.c).type),'Intervaller');await q.locator('#search').fill('Okänt upplägg B');await q.locator('#passCards article button').first().click();await q.selectOption('#editType','Tempo / tröskel');await q.locator('#saveEdit').click();await q.locator('#savePrefs').click();
 await q.waitForFunction(()=>document.querySelector('#prefsStatus').textContent.includes('Sparning bekräftad'));const remote=await q.evaluate(()=>structuredClone(mockData.pref));
 a.equal(remote.version,6);a.equal(remote.prefs.edits[Object.keys(remote.prefs.edits).find(id=>remote.prefs.edits[id].type==='Tempo / tröskel')].type,'Tempo / tröskel');
 await p.evaluate(v=>{mockData.pref=v},remote);await p.locator('#review8Read').click();await p.waitForFunction(()=>!prefBusy8&&prefVersion8===6);a.match(await p.locator('#coachResponse').innerText(),/SkiErg tempo\/tröskel/);
 a.deepEqual(await p.evaluate(()=>prefs8),remote.prefs);
});
test('authentication, denial, logout during pending save and preference read failure',async t=>{
 const p=await setup(t);await ready(p);await p.locator('#review8All').click();const c=card(p,'Okänt upplägg B');await c.locator('select').selectOption('Intervaller');await p.evaluate(()=>mockDelay=true);await c.getByRole('button').click();await p.waitForFunction(()=>mockResolve!==null);
 await p.evaluate(()=>{mockUser=null;mockAuth('SIGNED_OUT',null);mockResolve();});await p.locator('#privateContent').waitFor({state:'hidden'});a.equal(await p.evaluate(()=>model8),null);a.equal(await p.locator('#review8List article').count(),0);a.equal(await p.evaluate(()=>mockData.pref.version),4);
 const denied=await setup(t,390,'mockAllowed=false;');await denied.waitForFunction(()=>document.querySelector('#msg').textContent.includes('saknar'));a.equal(await denied.locator('#privateContent').isVisible(),false);
 const failed=await setup(t,390,'mockBadPrefs=true;');await failed.waitForFunction(()=>!loading&&document.querySelector('#coachResponseNote').textContent.includes('kunde inte verifieras'));a.equal(await failed.locator('#coachResponse tr').count(),0);a.equal(await failed.locator('#review8All').isDisabled(),true);
});
test('regular Garmin refreshed snapshot path preserved, editing only after load',async t=>{
 const p=await setup(t,390,"mockSyncStatus='synced';");await ready(p);a.equal(await p.evaluate(()=>mockCalls.filter(x=>x==='rpc:vasalopp_recovery_snapshot').length),2);a.match(await p.locator('#msg').innerText(),/Garmin-hälsodata uppdaterade/);await p.locator('#review8All').click();a.equal(await card(p,'Okänt upplägg B').locator('select').isEnabled(),true);
});
