const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {createHash}=require('node:crypto');
const root=path.join(__dirname,'..','..');
const app=fs.readFileSync(path.join(root,'index.html'),'utf8'),recovery=fs.readFileSync(path.join(root,'aterhamtning.html'),'utf8');
const inline=s=>[...s.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(x=>x[1]);
const helper=app.slice(app.indexOf('function devProgramComparison('),app.indexOf('function devComparisonChart('));
function run(weeks,current){return JSON.parse(JSON.stringify(vm.runInNewContext(helper+'\ndevProgramComparison(weeks,current)',{weeks,current})))}
test('all scripts parse, recovery calculation/auth/sync script unchanged',()=>{for(const page of [app,recovery])for(const src of inline(page))if(src.trim())new vm.Script(src);assert.equal(createHash('sha256').update(inline(recovery).join('\n')).digest('hex'),'ccc0c90948452ebe04a6944b0b7b030c3f7150066488b31c52bc383a8fa07075');});
test('paired bars share scale, preserve extras and distinguish not registered vs zero',()=>{const out=run([{t:1,week:52,year:2026,program:{plan:195,actual:75,extra:30}},{t:2,week:53,year:2026,program:null},{t:3,week:1,year:2027,program:{plan:0,actual:220,extra:220}}],3);assert.equal(out.max,220);assert.equal(out.rows[0].extra,30);assert.equal(out.rows[1].plan,null);assert.equal(out.rows[2].plan,0);assert.equal(out.rows[2].actual,220);assert.equal(out.rows[2].current,true);assert.equal(out.rows[2].year,2027);});
test('empty period and only zero values stay finite',()=>{assert.equal(run([],0).hasProgram,false);assert.equal(run([],0).max,1);const out=run([{t:1,week:1,year:2027,program:{plan:0,actual:0,extra:0}}],1);assert.equal(out.hasProgram,true);assert.equal(out.max,1);});
test('all private recovery regions are after access-controlled container and all original IDs unique',()=>{const p=recovery.indexOf('<div id="privateContent" hidden>'),a=recovery.indexOf('id="recDaily"'),b=recovery.indexOf('id="recTrends"'),c=recovery.indexOf('id="recDeep"');assert.ok(p<a&&a<b&&b<c);for(const id of ['coachStatus','kpis','quality','healthChart','trainingChart','monthChart','refChart','testChart','skiChart','daily','coachBack','coachResponse','recovery72Body','performanceRecoveryBody','upcomingWeekBody'])assert.equal((recovery.match(new RegExp('id="'+id+'"','g'))||[]).length,1);});
