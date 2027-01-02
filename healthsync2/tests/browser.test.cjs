const {test,before,after}=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),pw=require('playwright');
const root=path.resolve(__dirname,'..'),source=fs.readFileSync(root+'/aterhamtning.html','utf8'),demo=fs.readFileSync(root+'/aterhamtning-synkstatus-test.html','utf8'),mock=fs.readFileSync(__dirname+'/mock.js','utf8'),base='https://recovery.test/';
let b;const engine=process.env.BROWSER_ENGINE||'chromium';
before(async()=>{b=await pw[engine].launch({headless:true})});after(()=>b?.close());
async function setup(t,width=390,override='',which='app'){
 const html=which==='demo'?demo:source.replace(/<script src="\.\/vendor\/supabase[^>]+><\/script>/,()=>'<script>'+mock+'\n'+override+'</script>');
 const ctx=await b.newContext({viewport:{width,height:844},isMobile:engine==='webkit',locale:'sv-SE',timezoneId:'Europe/Stockholm'});t.after(()=>ctx.close());
 const p=await ctx.newPage(),errors=[],unexpected=[];p.on('pageerror',e=>errors.push(String(e)));
 await p.route('**/*',r=>{if(r.request().url()===base)return r.fulfill({contentType:'text/html; charset=utf-8',body:html});if(r.request().url()===base+'favicon.ico')return r.fulfill({status:404});unexpected.push(r.request().url());return r.abort()});await p.goto(base);
 t.after(()=>{a.deepEqual(errors,[]);a.deepEqual(unexpected,[]);});return p;
}
const ready=p=>p.waitForFunction(()=>!!model8&&!loading&&!prefBusy8);
const panel=p=>p.locator('#healthSyncPanel');
const text=p=>panel(p).innerText();
test('all seven demo scenarios, two-column cards, mobile widths and no external traffic',async t=>{
 for(const width of [320,375,390,430,1024]){
 const p=await setup(t,width,'','demo');
 for(const [key,expected] of [['partial','Delvis lyckad'],['success','Lyckad hämtning'],['empty','Inga mätningar'],['failed','Misslyckad hämtning'],['working','pågår eller väntar'],['ready','begäras nu'],['old','Ingen detaljerad']]){
 await p.selectOption('#scenario',key);await p.locator('#refresh').click();a.match(await text(p),new RegExp(expected));a.equal(await panel(p).locator('article').count(),4);a.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);a.equal(await p.locator('.health-sync-grid').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),2);
 }}
});
test('exact candidate owner data, older HRV date, partial outcome and preserved manual classification',async t=>{
 const p=await setup(t);await ready(p);a.match(await text(p),/Delvis lyckad/);a.match(await text(p),/HTTP 503/);a.match(await text(p),/Senaste värde: 2026-12-31/);a.match(await text(p),/Nästa hämtning tidigast/);
 a.equal(await p.evaluate(()=>mockCalls.filter(x=>x==='function:garmin-health-sync').length),1);a.equal(await p.evaluate(()=>mockCalls.filter(x=>x.includes('preferences_save')).length),0);a.equal(await p.evaluate(()=>decorated8.rows.find(x=>x.id===mockData.ids.manual).type),'Intervaller');a.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
 await p.locator('#refreshPrivate').click();await ready(p);a.equal(await p.evaluate(()=>mockCalls.filter(x=>x==='function:garmin-health-sync').length),2);
});
test('old schema, missing state and other owner: conservative fallback; no personal metadata leak',async t=>{
 for(const override of ['mockOldSchema=true;','mockNoSyncRow=true;','mockForeignRow=true;']){
 const p=await setup(t,390,override);await ready(p);a.match(await text(p),/Status ej verifierad/);a.doesNotMatch(await text(p),/HTTP 503/);a.equal(await p.evaluate(()=>mockCalls.filter(x=>x==='function:garmin-health-sync').length),1);
 }
});
test('authenticated error, fresh synced snapshot, logout and denied access',async t=>{
 const p=await setup(t,390,"mockSyncError=true;mockDiagnostic.outcome='failed';");await ready(p);a.match(await text(p),/Misslyckad hämtning/);a.match(await p.locator('#msg').innerText(),/kunde inte verifieras/);
 const q=await setup(t,390,"mockSyncStatus='synced';mockDiagnostic.outcome='synced';for(const s of Object.keys(mockDiagnostic.sources))mockDiagnostic.sources[s]={status:'ok'};");await ready(q);a.match(await text(q),/Lyckad hämtning/);a.equal(await q.evaluate(()=>mockCalls.filter(x=>x==='rpc:vasalopp_recovery_snapshot').length),2);
 await q.evaluate(()=>{mockUser=null;mockAuth('SIGNED_OUT',null)});await panel(q).waitFor({state:'hidden'});a.equal(await panel(q).locator('article').count(),0);
 const d=await setup(t,390,'mockAllowed=false;');await d.waitForFunction(()=>!loading);a.equal(await panel(d).isVisible(),false);a.equal(await d.evaluate(()=>mockCalls.filter(x=>x==='function:garmin-health-sync').length),0);
});
