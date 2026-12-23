const {test}=require('node:test');
const assert=require('node:assert/strict');
const pw=require('playwright');
const {readFileSync}=require('node:fs');
const {resolve}=require('node:path');
const html=readFileSync(resolve(__dirname,'../../vaderutvardering.html'),'utf8');
const URL='https://test.example/vaderutvardering.html';
const DATA='https://raw.githubusercontent.com/mi-skimer/vasaloppsresan/weather-eval-data/weather-eval-data.json';
const now=Date.now(),H=3600000;
const fixture={schema:1,id:'temperature-14d-2026-12',startedAt:now-24*H,endAt:now+13*24*H,finalizedAt:null,lastRun:now,issues:[],places:[{name:'Mora',station:{name:'Mora A',distanceKm:5.6,lat:60.96,lon:14.50}},{name:'Linköping',station:{name:'Linköping-Malmslätt',distanceKm:5.9,lat:58.4,lon:15.52}}],records:[{place:'Mora',horizon:6,target:now-2*H,forecastAt:now-8*H,best:1,metno:5,observed:2,quality:'G'},{place:'Linköping',horizon:12,target:now-3*H,forecastAt:now-15*H,best:6,metno:6,observed:7,quality:'G'},{place:'Mora',horizon:24,target:now+H,forecastAt:now-23*H,best:0,metno:0}]};
async function run(response,fn,width=390){
 const engine=process.env.BROWSER_ENGINE||'chromium';
 const browser=await pw[engine].launch({headless:true,...(process.env.LOCAL_CHROMIUM&&engine==='chromium'?{executablePath:process.env.LOCAL_CHROMIUM}: {})});
 try{
 const page=await browser.newPage({viewport:{width,height:844},isMobile:true,hasTouch:true});
 const requests=[],errors=[];
 page.on('pageerror',e=>errors.push(String(e)));
 await page.route('**/*',async r=>{const url=r.request().url();requests.push(url);if(url===URL)return r.fulfill({contentType:'text/html',body:html});if(url===DATA)return r.fulfill(response());return r.abort()});
 await page.goto(URL);await page.waitForFunction(()=>!document.getElementById('refresh').disabled);
 await fn(page,requests);assert.deepEqual(errors,[]);
 assert.ok(requests.every(x=>[URL,DATA].includes(x)));
 }finally{await browser.close()}
}
const ok=x=>({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(x)});
test('mobile layout, real paired statistics and station labels',async()=>run(()=>ok(fixture),async p=>{assert.equal(await p.locator('#pairs').textContent(),'3');assert.equal(await p.locator('#matched').textContent(),'2');assert.match(await p.locator('#maeBest').textContent(),/1,0/);assert.match(await p.locator('#maeMet').textContent(),/2,0/);assert.match(await p.locator('#same').textContent(),/2 av 3/);assert.match(await p.locator('#stations').textContent(),/Mora A/);assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);assert.equal(await p.locator('.grid').first().evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(' ').length),2)}));
test('location and horizon filter while totals remain overall',async()=>run(()=>ok(fixture),async p=>{await p.locator('#place').selectOption('Mora');assert.match(await p.locator('#maeMet').textContent(),/3,0/);await p.locator('#horizon').selectOption('24');assert.equal(await p.locator('#maeBest').textContent(),'–');assert.match(await p.locator('#comparison').textContent(),/Inväntar/);assert.equal(await p.locator('#pairs').textContent(),'3')}));
test('no measurements and no fake zeros',async()=>run(()=>ok({...fixture,records:[],startedAt:null,endAt:null}),async p=>{assert.equal(await p.locator('#maeBest').textContent(),'–');assert.match(await p.locator('#status').textContent(),/Inväntar första prognos/)}));
test('network failure shows error and refresh recovers',async()=>{let calls=0;await run(()=>++calls===1?{status:404,headers:{'access-control-allow-origin':'*'},body:'missing'}:ok(fixture),async p=>{assert.match(await p.locator('#status').textContent(),/inte tillgängliga/);await p.locator('#refresh').click();await p.waitForFunction(()=>document.getElementById('pairs').textContent==='3');assert.match(await p.locator('#status').textContent(),/Pågår/);})});
test('320px width and finalized status',async()=>run(()=>ok({...fixture,finalizedAt:now}),async p=>{assert.match(await p.locator('#status').textContent(),/Avslutad/);assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)},320));
