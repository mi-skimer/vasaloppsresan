const {test,before,after}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium,webkit}=require('playwright');
const root=path.join(__dirname,'..','..'),app=fs.readFileSync(path.join(root,'index.html'),'utf8'),recovery=fs.readFileSync(path.join(root,'aterhamtning.html'),'utf8');
const fixture=fs.readFileSync(path.join(root,'tests/phase1/fixture.js'),'utf8'),owner=app.match(/const activityOwner='([^']+)'/)[1];
const isolated=app.replace(/<script src="\.\/vendor\/supabase[^>]+><\/script>\s*<script>\s*const vasaloppDB = .*?<\/script>/s,()=>'<script>'+fixture.replaceAll('demo-owner',owner)+'</script>');
assert.notEqual(isolated,app);
let browser;
before(async()=>{const e=process.env.BROWSER_ENGINE==='webkit'?webkit:chromium;browser=await e.launch({headless:true,...(e===chromium?{args:['--no-sandbox']}: {})});});
after(async()=>await browser?.close());
async function pageFor(t,html,mobile){
 const ctx=await browser.newContext({locale:'sv-SE',timezoneId:'Europe/Stockholm',viewport:{width:mobile?375:1366,height:812}});
 t.after(()=>ctx.close());const p=await ctx.newPage(),unexpected=[],errors=[];p.on('pageerror',e=>errors.push(e.message));await p.clock.install({time:new Date('2026-12-22T12:00:00+01:00')});
 await p.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin!=='https://test.invalid'){unexpected.push(u.origin);return route.abort();}if(u.pathname==='/index.html'||u.pathname==='/aterhamtning.html')return route.fulfill({contentType:'text/html; charset=utf-8',body:html});if(u.pathname.includes('/vendor/supabase'))return route.fulfill({contentType:'application/javascript',body:'/* intentionally no real backend */'});if(u.pathname==='/favicon.ico')return route.fulfill({status:404});unexpected.push(u.pathname);return route.abort()});
 await p.goto('https://test.invalid/'+(html===recovery?'aterhamtning.html':'index.html'));t.after(()=>{assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[])});return p;
}
test('development shows exact paired values, distinct extras, usable mobile and no UI writes',async t=>{
 const p=await pageFor(t,isolated,true);
 await p.locator('#trainingView').waitFor({state:'visible'});await p.waitForFunction(()=>syncReady&&!syncBusy&&passes.length>0);
 await p.locator('#devTab').click();await p.locator('.dev-comparison').waitFor();
 const cur=p.locator('.dev-pair-current');assert.match(await cur.innerText(),/3 h 15 min/);assert.match(await cur.innerText(),/1 h 15 min/);assert.match(await cur.innerText(),/0 h 30 min/);
 assert.equal(await cur.locator('.dev-pair-plan').evaluate(e=>e.style.width),'100%');assert.ok(await cur.locator('.dev-pair-actual').evaluate(e=>parseFloat(e.style.width))<100);
 await p.getByText('Visa exakta veckovärden',{exact:true}).click();assert.ok(await p.locator('.dev-pair-details table').isVisible());
 assert.ok(await p.getByText('Träningsdagar',{exact:true}).isVisible());assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 assert.equal(await p.evaluate(()=>demoWrites.length),0);
 await p.locator('#trainingTab').click();assert.equal(await p.locator('#developmentView').isVisible(),false);
});
function snapshot(){
 const dates=Array.from({length:60},(_,i)=>new Date(Date.UTC(2026,9,24+i)).toISOString().slice(0,10));const from=dates[0],to=dates.at(-1),rows=f=>({rows:dates.map((date,i)=>({date,...f(i)}))});
 return {schema:'vasaloppsresan-recovery-combined-v2',health:{schema:'vasaloppsresan-garmin-health-v1',from,to,sources:{hrv:rows(()=>({hrvNight:50,hrvWeekly:50,hrvBaselineLow:45,hrvBaselineHigh:60,hrvStatus:'BALANCED'})),sleep:rows(()=>({sleepSeconds:27000,sleepScore:80})),summary:rows(()=>({restingHR:50,stressAvg:25,batteryMax:85,batteryMin:30})),vo2:rows(()=>({vo2Run:45}))}},training:{schema:'vasaloppsresan-recovery-training-v1',from,to,days:dates.map((date,i)=>({date,minutes:i%2?40:0,sessions:i%2?1:0}))},ski:{schema:'vasaloppsresan-recovery-ski-v1',parts:[]}};
}
test('private recovery layout hidden without authorization; synthetic display preserves charts, date and clear',async t=>{
 const p=await pageFor(t,recovery,true);assert.equal(await p.locator('#privateContent').isVisible(),false);
 // Call the snapshot renderer only in this isolated browser with entirely invented values.
 await p.evaluate(data=>showSnapshot(data),snapshot());await p.locator('#recDaily').waitFor();
 for(const id of ['recDaily','recTrends','recDeep','coachStatus','kpis','healthChart','trainingChart','monthChart','refChart','testChart','skiChart'])assert.ok(await p.locator('#'+id).isVisible(),id);
 assert.equal(await p.locator('#kpis .metric').count(),9);assert.match(await p.locator('#coachDate').innerText(),/2026-12-22/);
 await p.getByRole('link',{name:'Period & trender',exact:true}).click();assert.match(p.url(),/#recTrends$/);assert.ok(await p.locator('#healthChart').evaluate(c=>c.width>100&&c.height>100));
 await p.getByRole('button',{name:'7 dagar',exact:true}).click();assert.match(await p.locator('#range').innerText(),/2026-12-16.*2026-12-22/);
 const overflow=await p.evaluate(()=>({width:document.documentElement.scrollWidth,viewport:innerWidth,offenders:[...document.querySelectorAll('body *')].filter(e=>{const box=e.getBoundingClientRect();return box.right>innerWidth+1&&box.width>0&&!e.closest('.scroll')}).slice(0,8).map(e=>({tag:e.tagName,id:e.id,width:Math.round(e.getBoundingClientRect().width)}))}));assert.ok(overflow.width<=overflow.viewport+1,JSON.stringify(overflow));
 await p.evaluate(()=>clearPrivate('Testkontot är utloggat.'));assert.equal(await p.locator('#privateContent').isVisible(),false);assert.equal(await p.locator('#kpis .metric').count(),0);
});

test('shareable demos use only fictional data and no outside network',async t=>{
 const appDemo=fs.readFileSync(path.join(root,'vasaloppsresan-etapp3-test.html'),'utf8'),recDemo=fs.readFileSync(path.join(root,'vasaloppsresan-etapp3-aterhamtning-test.html'),'utf8');
 for(const html of [appDemo,recDemo]){assert.match(html,/connect-src 'none'/);assert.doesNotMatch(html,/window\.supabase\?\.createClient|import\("\.\/skidmatch21\.mjs"\)/);}
 const p=await pageFor(t,appDemo,true);await p.locator('#trainingView').waitFor({state:'visible'});await p.waitForFunction(()=>syncReady&&!syncBusy&&passes.length>0);await p.locator('#devTab').click();await p.locator('.dev-comparison').waitFor();assert.match(await p.locator('main').innerText(),/Fiktiva data/);
 const rec=await pageFor(t,recDemo,true);await rec.locator('#recDaily').waitFor({state:'visible'});assert.match(await rec.locator('#dataset').innerText(),/Fiktiv/);assert.equal(await rec.locator('#kpis .metric').count(),9);assert.ok(await rec.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
});

async function checkCompactMetrics(p){
 for(const width of [320,375,390,430,1366]){
  await p.setViewportSize({width,height:812});
  const result=await p.evaluate(()=>{
   const grids=[...document.querySelectorAll('.rec-group .trend-grid,.rec-group .kpis')].map(grid=>{
    const cards=[...grid.querySelectorAll(':scope > .metric')],rects=cards.map(card=>card.getBoundingClientRect());
    return {id:grid.id,count:rects.length,visible:grid.getBoundingClientRect().width>0&&rects.some(r=>r.height>0),
     cols:getComputedStyle(grid).gridTemplateColumns.split(' ').length,
     adjacent:rects.length>1&&Math.abs(rects[0].top-rects[1].top)<2&&rects[1].left>=rects[0].right,
     fit:cards.every(card=>card.scrollWidth<=card.clientWidth+1),
     wrapThird:rects.length<3||(rects[2].top>rects[0].top&&Math.abs(rects[2].left-rects[0].left)<2)};
   });
   return {viewport:innerWidth,scrollWidth:document.documentElement.scrollWidth,grids};
  });
  assert.ok(result.scrollWidth<=width+1,JSON.stringify(result));
  for(const id of ['weekReview','kpis'])assert.ok(result.grids.some(g=>g.id===id&&g.visible&&g.count>=2),id);
  for(const g of result.grids.filter(g=>g.visible&&g.count>=2)){
   const message=JSON.stringify({width,...g});
   assert.ok(g.fit,message);
   if(width<=720){assert.equal(g.cols,2,message);assert.ok(g.adjacent,message);assert.ok(g.wrapThird,message);}
   else{assert.ok(g.cols>=2,message);assert.ok(g.adjacent,message);if(g.id==='weekReview')assert.ok(g.cols>=3,message);}
  }
 }
}
test('recovery metric cards fit two mobile columns and retain desktop grid in both versions',async t=>{
 const p=await pageFor(t,recovery,true);await p.evaluate(data=>showSnapshot(data),snapshot());await p.locator('#weekReview .metric').first().waitFor();await checkCompactMetrics(p);
 const demo=fs.readFileSync(path.join(root,'vasaloppsresan-etapp3-aterhamtning-test.html'),'utf8');
 const d=await pageFor(t,demo,true);await d.locator('#weekReview .metric').first().waitFor();await checkCompactMetrics(d);
});
