const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {chromium,webkit}=require('playwright');
const root=path.join(__dirname,'..','..'), candidate=fs.readFileSync(path.join(root,'index.html'),'utf8'),preview=fs.readFileSync(path.join(root,'vasaloppsresan-etapp1-test.html'),'utf8');
const fixture=fs.readFileSync(path.join(__dirname,'fixture.js'),'utf8');
const owner=candidate.match(/const activityOwner='([^']+)'/)[1];
const isolated=candidate.replace(/<script src="\.\/vendor\/supabase[^>]+><\/script>\s*<script>\s*const vasaloppDB = .*?<\/script>/s,()=>'<script>'+fixture.replaceAll('demo-owner',owner)+'</script>');
assert.notEqual(isolated,candidate);
let browser;
before(async()=>{const engine=process.env.BROWSER_ENGINE==='webkit'?webkit:chromium;browser=await engine.launch({headless:true,...(process.env.CHROMIUM_PATH&&engine===chromium?{executablePath:process.env.CHROMIUM_PATH}:{}),...(engine===chromium?{args:['--no-sandbox']}: {})});});
after(async()=>{await browser?.close()});
const options={timezoneId:'Europe/Stockholm',locale:'sv-SE',viewport:{width:1366,height:900}};
async function setup(t,{mobile=false,html=isolated,date='2026-12-22T12:00:00+01:00',signedOut=false}={}){
 const ctx=await browser.newContext({...options,...(mobile?{viewport:{width:375,height:812},isMobile:true,hasTouch:true,deviceScaleFactor:2}: {})});
 t.after(()=>ctx.close());
 const page=await ctx.newPage(),errors=[],unexpected=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.clock.install({time:new Date(date)});
 if(signedOut)html=html.replace('let demoUser=demoOwner','let demoUser=null');
 await page.route('**/*',async r=>{
  const u=new URL(r.request().url());if(u.origin!=='https://test.invalid'){unexpected.push(u.origin);return r.abort();}
  if(u.pathname==='/index.html')return r.fulfill({contentType:'text/html; charset=utf-8',body:html});
  if(u.pathname==='/skidmatch21.mjs')return r.fulfill({contentType:'text/javascript',body:'export async function embed(el,{owner,signal,access}){const token=await access();if(!token||signal.aborted)return;el.append(Object.assign(document.createElement("h2"),{textContent:"Mock Skidmatch"}));signal.addEventListener("abort",()=>{window.mockSkidAborted=true;el.replaceChildren()},{once:true});}'});
  if(u.pathname==='/aterhamtning.html')return r.fulfill({contentType:'text/html; charset=utf-8',body:'<h1>Mock återhämtning</h1>'});
  if(u.pathname==='/synk-test-v490.html')return r.fulfill({contentType:'text/html; charset=utf-8',body:'<h1>Mock matchningar</h1>'});
  if(u.pathname==='/favicon.ico')return r.fulfill({status:404});
  unexpected.push(u.pathname);return r.abort();
 });
 await page.goto('https://test.invalid/index.html');
 if(!signedOut){await page.locator('#trainingView').waitFor({state:'visible'});await page.waitForFunction(()=>syncReady&&!syncBusy&&document.querySelectorAll('#weeks .week').length>=1&&document.getElementById('profileSave').disabled===false);}
 t.after(()=>{assert.deepEqual(errors,[],'no uncaught page errors');assert.deepEqual(unexpected,[],'no requests outside the mock routes')});
 return page;
}
const text=async(p,id)=>p.locator(id).innerText();
const value=async(p,id)=>p.locator(id).inputValue();
async function closeDialog(p){await p.locator('#modal .pass-close').click();await p.locator('#modal').waitFor({state:'hidden'});}
async function clickMore(p,id){await p.locator('#moreNav>summary').click();await p.locator(id).click();}
async function autoStatus(p,data){
 await p.waitForFunction(()=>!syncBusy&&!activityBusy);
 await p.evaluate(async data=>{demoImport=data;await maybeAutoActivityImport(syncUser,syncEpoch,true)},data);
}
test('candidate and preview inline JS syntax; preview has no real auth or connectivity',()=>{
 for(const s of [candidate,preview])for(const m of s.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g))if(m[1].trim())new vm.Script(m[1]);
 assert.match(preview,/connect-src 'none'/);assert.doesNotMatch(preview,/window\.supabase\?\.createClient|import\("\.\/skidmatch21\.mjs"\)/);
 assert.match(preview,/const localStorage=\{/);assert.match(candidate,/storageKey: 'vasaloppsresan-auth'/);
});
test('date defaults for both new actions; ISO boundaries and date validation',async t=>{
 const p=await setup(t);
 for(const button of ['+ Planerat pass','+ Extra pass']){
  await p.getByRole('button',{name:button,exact:true}).click();
  assert.equal(await value(p,'#week'),'52');assert.equal(await value(p,'#date'),'2026-12-22');assert.equal(await p.locator('#week').getAttribute('readonly'),'');
  await p.locator('#date').fill('2026-12-28');assert.equal(await value(p,'#week'),'53');
  await p.locator('#date').fill('2027-01-03');assert.equal(await value(p,'#week'),'53');
  await p.locator('#date').fill('2027-01-04');assert.equal(await value(p,'#week'),'1');
  await p.locator('#date').fill('2027-07-05');assert.equal(await value(p,'#week'),'');assert.equal(await p.locator('#date').evaluate(e=>e.validity.valid),false);
  await closeDialog(p);
 }
 const rows=await p.evaluate(()=>['2026-12-27','2026-12-28','2027-01-01','2027-01-04','2026-02-31','2026-07-05','2027-07-04','2027-07-05'].map(d=>seasonWeekForDate(d)));
 assert.deepEqual(rows,[52,53,53,1,null,27,26,null]);
});
test('explicit future and past week buttons use matching dates; current week first',async t=>{
 const p=await setup(t);
 assert.equal(await p.locator('#weeks > .week').getAttribute('id'),'week-52');
 assert.equal(await p.locator('#pastWeeks').getAttribute('open'),null);
 assert.equal(await p.locator('#futureWeeks').getAttribute('open'),null);
 await p.locator('#futureWeeks > summary').click();await p.locator('#week-53 .week-toggle').click();
 await p.locator('#week-53').getByRole('button',{name:'+ Pass',exact:true}).click();assert.equal(await value(p,'#date'),'2026-12-28');assert.equal(await value(p,'#week'),'53');await closeDialog(p);
 await p.locator('#pastWeeks > summary').click();await p.locator('#week-48 .week-toggle').click();
 await p.locator('#week-48').getByRole('button',{name:'+ Pass',exact:true}).click();assert.equal(await value(p,'#date'),'2026-11-23');assert.equal(await value(p,'#week'),'48');await closeDialog(p);
 await p.evaluate(()=>render());assert.equal(await p.locator('#pastWeeks').evaluate(x=>x.open),true);
});
test('week metrics separate planned/extra and historical totals; existing moved pass remains in program week',async t=>{
 const p=await setup(t);
 assert.equal(await text(p,'#weekPlanned'),'3 h 15 min');assert.equal(await text(p,'#weekActual'),'1 h 15 min');assert.equal(await text(p,'#weekCompleted'),'1/3');
 assert.match(await text(p,'#weekExtra'),/30 min extra/);
 assert.equal(await p.locator('#weekProgressTrack').getAttribute('aria-valuenow'),'33');
 await p.locator('#week-52 .pass').filter({hasText:'Styrka'}).click();await p.locator('#date').fill('2026-12-28');assert.equal(await value(p,'#week'),'52');
 await p.locator('#modal button[type=submit]').click();await p.locator('#modal').waitFor({state:'hidden'});
 await p.waitForFunction(()=>!syncBusy);
 const row=await p.evaluate(()=>passes.find(x=>x.id==='demo-02'));
 assert.equal(Number(row.week),52);assert.equal(row.date,'2026-12-28');assert.equal(Number(row.actual),45);
 assert.equal(await p.evaluate(()=>passes.filter(x=>x.id==='demo-02').length),1);
});
test('save new extra in selected date week; only one synthetic workout/result inserted',async t=>{
 const p=await setup(t);
 await p.getByRole('button',{name:'+ Extra pass',exact:true}).click();await p.locator('#date').fill('2027-01-04');await p.locator('#actual').fill('25');await p.locator('#name').fill('Testpass ny vecka');
 await p.locator('#modal button[type=submit]').click();await p.locator('#modal').waitFor({state:'hidden'});
 await p.waitForFunction(()=>!syncBusy&&Object.keys(pending).length===0);
 const snapshot=await p.evaluate(()=>({p:passes.filter(x=>x.name==='Testpass ny vecka'),w:demoData(demoOwner).workouts.filter(x=>x.details.name==='Testpass ny vecka'),r:demoData(demoOwner).results.filter(x=>x.name==='Testpass ny vecka')}));
 assert.equal(snapshot.p.length,1);assert.equal(Number(snapshot.p[0].week),1);assert.equal(snapshot.w.length,1);assert.equal(snapshot.r.length,1);assert.equal(snapshot.r[0].actual_minutes,25);
 await p.evaluate(()=>syncNow());assert.equal(await p.evaluate(()=>demoData(demoOwner).results.filter(x=>x.name==='Testpass ny vecka').length),1);
});
test('no falsely dated next session; no-week and empty-state behavior',async t=>{
 const p=await setup(t);
 await p.evaluate(()=>{passes=passes.filter(x=>!x.date);render()});
 assert.match(await text(p,'#todayPass'),/Nästa ej avklarade/);assert.match(await text(p,'#todayPass'),/Ej daterat/);
 await p.evaluate(()=>{passes=[];render()});
 assert.match(await text(p,'#todayPass'),/Inga planerade pass/);assert.equal(await p.locator('#week-52').count(),1);
});
test('navigation all existing views, more menu, Skidmatch lifecycle and recovery permission',async t=>{
 const p=await setup(t);
 await p.locator('#recoveryShortcut').waitFor({state:'visible'});
 await p.locator('#skidmatchTab').click();await p.getByRole('heading',{name:'Mock Skidmatch'}).waitFor();
 assert.equal(await p.locator('#skidmatchTab').getAttribute('aria-current'),'page');
 await p.locator('#moreNav>summary').click();assert.equal(await p.getByRole('heading',{name:'Mock Skidmatch'}).isVisible(),true);
 await p.locator('#profileTab').click();await p.locator('#accountBox').waitFor({state:'visible'});assert.equal(await p.locator('#skidmatchView').isVisible(),false);assert.equal(await p.evaluate(()=>window.mockSkidAborted),true);
 assert.equal(await p.locator('#moreNav').evaluate(el=>el.open),false);
 await clickMore(p,'#friendsTab');await p.locator('#friendsView').waitFor({state:'visible'});
 await p.locator('#programTab').click();await p.locator('#programView').waitFor({state:'visible'});
 await p.locator('#devTab').click();await p.locator('#developmentView').waitFor({state:'visible'});
 await p.locator('#trainingTab').click();await p.locator('#trainingView').waitFor({state:'visible'});
 await p.waitForFunction(()=>syncReady&&!syncBusy&&recoveryMenuAuthorized&&syncUser===recoveryMenuUser&&Object.keys(pending).length===0);await Promise.all([p.waitForRequest(r=>r.isNavigationRequest()&&new URL(r.url()).pathname==='/aterhamtning.html',{timeout:10000}),p.waitForURL('**/aterhamtning.html',{timeout:10000}),p.locator('#recoveryShortcut').click()]);assert.equal(new URL(p.url()).pathname,'/aterhamtning.html');
});
test('signed-out/denied/switch/logout clear private views and integration',async t=>{
 const p=await setup(t,{signedOut:true});
 await p.locator('#loginForm').waitFor({state:'visible'});assert.equal(await p.locator('#skidmatchTab').isVisible(),false);assert.equal(await p.locator('#moreNav').isVisible(),false);assert.equal(await p.locator('#trainingView').isVisible(),false);
 await p.evaluate(()=>demoSwitch(demoOwner));await p.locator('#trainingView').waitFor({state:'visible'});await p.waitForFunction(()=>syncReady&&!syncBusy);
 await p.locator('#skidmatchTab').click();await p.getByRole('heading',{name:'Mock Skidmatch'}).waitFor();
 await p.evaluate(()=>demoSwitch(demoOther));await p.waitForFunction(()=>syncUser===demoOther&&!syncBusy);assert.equal(await p.locator('#skidmatchView').isVisible(),false);assert.equal(await p.locator('#recoveryTab').isVisible(),false);assert.equal(await p.locator('#activitySyncPanel').isVisible(),false);
 await p.locator('#trainingTab').click();assert.doesNotMatch(await text(p,'#todayPass'),/Styrka/);
 await p.locator('#logoutIcon').click();await p.locator('#loginForm').waitFor({state:'visible'});assert.equal(await p.locator('#skidmatchTab').isVisible(),false);
 await p.evaluate(()=>demoSwitch(demoOther,false));await p.waitForFunction(()=>demoUser===null);assert.equal(await p.locator('#trainingView').isVisible(),false);
});
test('import status not_due vs new/zero/review/error and disabled/manual guards',async t=>{
 const p=await setup(t);
 await p.locator('#activitySyncPanel').waitFor({state:'visible'});await p.locator('#activitySyncPanel > summary').click();
 await autoStatus(p,{status:'not_due',summary:{inserted:1,review:0}});
 assert.match(await text(p,'#activitySyncMessage'),/Föregående körning: 1 nytt pass/);assert.equal(await text(p,'#activitySyncBadge'),'Ingen ny kontroll');
 assert.match(await text(p,'#activitySyncTime'),/Senaste bekräftade svar/);
 await autoStatus(p,{status:'synced',summary:{inserted:0,review:0}});assert.match(await text(p,'#activitySyncMessage'),/Kontroll klar: inga nya pass/);
 await autoStatus(p,{status:'synced',summary:{inserted:2,review:1}});assert.equal(await text(p,'#activitySyncBadge'),'1 att granska');assert.equal(await p.locator('#activitySyncPanel').evaluate(x=>x.open),true);
 await p.evaluate(async()=>{demoImport=new Error('synthetic');await maybeAutoActivityImport(syncUser,syncEpoch,true)});assert.equal(await text(p,'#activitySyncBadge'),'Försök igen');
 const before=await p.evaluate(()=>demoImportCalls);
 await p.getByRole('button',{name:'+ Planerat pass',exact:true}).click();
 await p.evaluate(()=>maybeAutoActivityImport(syncUser,syncEpoch,true));assert.equal(await p.evaluate(()=>demoImportCalls),before);await closeDialog(p);
 await p.evaluate(async()=>{Object.defineProperty(navigator,'onLine',{configurable:true,value:false});await maybeAutoActivityImport(syncUser,syncEpoch,true)});assert.match(await text(p,'#activitySyncMessage'),/Offline/);assert.equal(await p.evaluate(()=>demoImportCalls),before);
});
test('new year loads week 53 and week 1 based on local calendar',async t=>{
 const a=await setup(t,{date:'2027-01-03T11:00:00+01:00'});assert.equal(await a.locator('#weeks > .week').getAttribute('id'),'week-53');await a.getByRole('button',{name:'+ Planerat pass',exact:true}).click();assert.equal(await value(a,'#week'),'53');
 const b=await setup(t,{date:'2027-01-04T00:01:00+01:00'});assert.equal(await b.locator('#weeks > .week').getAttribute('id'),'week-1');await b.getByRole('button',{name:'+ Extra pass',exact:true}).click();assert.equal(await value(b,'#week'),'1');
});
test('desktop and mobile layout: no horizontal overflow, current week near top, all navigation controls fit',async t=>{
 for(const mobile of [false,true]){
  const p=await setup(t,{mobile});
  const metrics=await p.evaluate(()=>({scroll:document.documentElement.scrollWidth,width:innerWidth,week:document.querySelector('#weeks > .week').getBoundingClientRect().top,nav:[...document.querySelectorAll('nav.app-nav>button:not([hidden]), #moreNav:not([hidden])>summary')].map(e=>({width:e.clientWidth,height:e.clientHeight,left:e.getBoundingClientRect().left,right:e.getBoundingClientRect().right}))}));
  assert.ok(metrics.scroll<=metrics.width+1,JSON.stringify(metrics));assert.ok(metrics.week<1100,JSON.stringify(metrics));
  for(const n of metrics.nav){assert.ok(n.height>=44&&n.left>=0&&n.right<=metrics.width+1,JSON.stringify(n))}
  if(mobile){await p.screenshot({path:path.join(root,'mobile.png'),fullPage:true});}
  else await p.screenshot({path:path.join(root,'desktop.png'),fullPage:false});
 }
});
test('shareable standalone preview boots securely, synthetic edits do not persist across reload',async t=>{
 const p=await setup(t,{html:preview});
 assert.match(await p.locator('main>section').first().innerText(),/Fiktiva data/);
 await p.getByRole('button',{name:'+ Planerat pass',exact:true}).click();await p.locator('#name').fill('Fiktivt testpass');await p.locator('#planned').fill('25');await p.locator('#modal button[type=submit]').click();
 await p.waitForFunction(()=>passes.some(x=>x.name==='Fiktivt testpass')&&!syncBusy);
 await p.reload();await p.waitForFunction(()=>syncReady&&!syncBusy&&passes.length>0);
 assert.equal(await p.evaluate(()=>passes.some(x=>x.name==='Fiktivt testpass')),false);
 assert.equal(await p.evaluate(()=>window.localStorage.length),0);
});
