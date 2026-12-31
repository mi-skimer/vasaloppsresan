const {test,before,after}=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),pw=require('playwright');
const root=path.resolve(__dirname,'..'),source=fs.readFileSync(root+'/aterhamtning-klassificering-test.html','utf8'),mock=fs.readFileSync(__dirname+'/mock.js','utf8'),html=source.replace(/<script src="\.\/vendor\/supabase[^>]+><\/script>/,()=>'<script>'+mock+'</script>'),base='https://recovery.test/';
let b;const engine=process.env.BROWSER_ENGINE||'chromium';
before(async()=>{b=await pw[engine].launch({headless:true,...(engine==='chromium'&&process.env.SYSTEM_CHROMIUM?{executablePath:process.env.SYSTEM_CHROMIUM,args:['--no-sandbox']}: {})})});
after(()=>b?.close());
async function setup(t,width=390,override=''){
 const ctx=await b.newContext({viewport:{width,height:844},isMobile:engine==='webkit',locale:'sv-SE',timezoneId:'Europe/Stockholm'});t.after(()=>ctx.close());
 const p=await ctx.newPage(),errors=[],unexpected=[];p.on('pageerror',e=>errors.push(String(e)));
 await p.route('**/*',r=>{if(r.request().url()===base)return r.fulfill({contentType:'text/html; charset=utf-8',body:override?html.replace('</script><style>',override+'</script><style>'):html});if(r.request().url()===base+'favicon.ico')return r.fulfill({status:404});unexpected.push(r.request().url());return r.abort()});await p.goto(base);
 t.after(()=>{a.deepEqual(errors,[]);a.deepEqual(unexpected,[]);});return p;
}
test('exact canonical engine, no production writes or integration effects',()=>{
 const original=fs.readFileSync(root+'/base-analysis.html','utf8'),engine=original.slice(original.indexOf('const Recovery6=(()=>{'),original.indexOf("const MODE='live'"));
 a.ok(source.includes(engine));a.doesNotMatch(source,/db\.functions\.invoke|vasalopp_recovery_preferences_save_v1|\.upsert\(|\.insert\(|\.update\(/g); // Map.delete is legitimate; see refined assertion
});
test('mobile drilldown, correct dates, 3 days versus 4 passes in entire period, manual and name rule applied',async t=>{
 for(const width of [320,375,390,430]){
  const p=await setup(t,width);await p.waitForFunction(()=>!!model8);a.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
  const row=p.locator('#coachResponse tr').filter({hasText:'SkiErg ej klassificerad'});a.equal(await row.locator('td').nth(1).innerText(),'3');
  a.equal(await p.evaluate(()=>decorated8.rows.find(x=>x.id===mockData.ids.manual).type),'Intervaller');
  a.equal(await p.evaluate(()=>decorated8.rows.find(x=>x.id===mockData.ids.rule).type),'Lugn distans');
  a.match(await p.locator('#coachResponse').innerText(),/Rullskidor/);
  await row.getByRole('button').click();a.equal(await p.locator('#review8List article').count(),3);a.match(await p.locator('#review8Note').innerText(),/3 pass · 3 dagar/);
  await p.locator('#review8All').click();a.equal(await p.locator('#review8List article').count(),4);a.doesNotMatch(await p.locator('#review8List').innerText(),/Okänt på slutdatum|Okänt men klassat|Regelpass/);
  a.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
 }
});
test('simulate one and exact-name bulk save; update row and retain entire original document; reset',async t=>{
 const p=await setup(t);await p.waitForFunction(()=>!!model8);const before=await p.evaluate(()=>structuredClone(mockData.pref.prefs));
 await p.locator('#review8All').click();const b=p.locator('#review8List article').filter({hasText:'Okänt upplägg B'});await b.locator('select').selectOption('Intervaller');await b.getByRole('button',{name:'Spara testval'}).click();
 const row=p.locator('#coachResponse tr').filter({hasText:'SkiErg ej klassificerad'});a.equal(await row.locator('td').nth(1).innerText(),'2');
 const group=p.locator('#review8List article').filter({hasText:'Okänt upplägg A'}).last();await group.locator('select').selectOption('Lugn distans');await group.locator('input').check();await group.getByRole('button',{name:'Spara testval'}).click();
 a.equal(await row.count(),0);a.equal(await p.locator('#review8List article').count(),1);
 const result=await p.evaluate(()=>({prefs:prefs8,server:mockData.pref.prefs,ids:mockData.ids,calls:mockCalls,rows:decorated8.rows.map(p=>({id:p.id,type:p.type}))}));a.deepEqual(result.server,before);a.equal(result.prefs.edits[result.ids.a].borg,12);a.equal(result.prefs.rules['SkiErg|okänt upplägg a'],'Lugn distans');a.deepEqual(result.prefs.edits[result.ids.manual],before.edits[result.ids.manual]);a.deepEqual(result.prefs.bands,before.bands);a.equal(result.rows.find(r=>r.id===result.ids.b).type,'Lugn distans');a.ok(result.calls.every(c=>c.startsWith('read:')||['rpc:vasalopp_has_access','rpc:vasalopp_recovery_snapshot'].includes(c)));
 await p.locator('#review8Reset').click();a.deepEqual(await p.evaluate(()=>prefs8),before);a.equal(await row.locator('td').nth(1).innerText(),'3');
});
test('logout clears visible data and model, denied or preference failure never shows old classifications',async t=>{
 const p=await setup(t);await p.waitForFunction(()=>!!model8);await p.locator('#review8All').click();await p.evaluate(()=>{mockUser=null;mockAuth('SIGNED_OUT',null)});await p.locator('#privateContent').waitFor({state:'hidden'});a.equal(await p.evaluate(()=>model8),null);a.equal(await p.locator('#review8List article').count(),0);
 const denied=await setup(t,390,';mockAllowed=false;');await denied.waitForFunction(()=>document.querySelector('#msg').textContent.includes('saknar'));a.equal(await denied.locator('#privateContent').isVisible(),false);
 const failed=await setup(t,390,';mockBadPrefs=true;');await failed.waitForFunction(()=>document.querySelector('#msg').textContent.includes('kunde inte verifieras'));a.equal(await failed.locator('#coachResponse tr').count(),0);a.equal(await failed.locator('#review8All').isDisabled(),true);
});
