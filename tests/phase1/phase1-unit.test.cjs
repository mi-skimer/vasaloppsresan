const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.join(__dirname,'..','..');
const candidate=fs.readFileSync(path.join(root,'index.html'),'utf8');
const sandbox={};
const functions=candidate.slice(candidate.indexOf('const dayMs=86400000;'),candidate.indexOf('function renderHome('));
const run=expr=>vm.runInNewContext(functions+'\n'+expr,{});
test('all scripts parse',()=>{let n=0;for(const m of candidate.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g))if(m[1].trim()){new vm.Script(m[1]);n++;}assert.ok(n>10);});
test('ISO week 52, 53, 1, local year and DST boundaries',()=>{
 const cases={'2026-12-22':52,'2026-12-27':52,'2026-12-28':53,'2027-01-03':53,'2027-01-04':1,'2026-07-01':27,'2027-07-04':26,'2026-10-25':43,'2027-03-28':12};
 for(const [date,w] of Object.entries(cases))assert.equal(run('seasonWeekForDate('+JSON.stringify(date)+')'),w);
});
test('reject invalid and out-of-season dates',()=>{for(const d of ['','2026-02-31','2026-06-28','2027-07-05','2027-13-01','2026-12-2',null])assert.equal(run('seasonWeekForDate('+JSON.stringify(d)+')'),null);});
test('all 53 program weeks map to correct Monday, week 53 is real',()=>{for(let w=1;w<=53;w++){assert.equal(run('validSeasonWeek('+w+')'),true);assert.equal(run('seasonWeekForDate(seasonMonday('+w+').toISOString().slice(0,10))'),w);}assert.equal(run('seasonMonday(53).toISOString().slice(0,10)'),'2026-12-28');assert.equal(run('seasonMonday(1).toISOString().slice(0,10)'),'2027-01-04');});
test('duration formatting minutes, hours, exact hours, invalid',()=>{for(const [v,x] of [[0,'0 min'],[45,'45 min'],[60,'1 h'],[125,'2 h 5 min'],['10','10 min']])assert.equal(run('timeLabel('+JSON.stringify(v)+')'),x);});
test('date field synchronization for new pass vs edited record',()=>{
 const elems={date:{value:'2027-01-04',setCustomValidity(v){this.error=v}},week:{value:'52'},weekHint:{textContent:''}};
 const context={...sandbox,elems};
 const body=candidate.slice(candidate.indexOf('function syncNewPassWeek(){'),candidate.indexOf("$('date').addEventListener('input',syncNewPassWeek);"));
 vm.runInNewContext(functions+body+"\nlet editing=null;const $=id=>elems[id];syncNewPassWeek();",context);
 assert.equal(elems.week.value,1);assert.equal(elems.date.error,'');
 elems.week.value='52';vm.runInNewContext(functions+body+"\nlet editing='existing';const $=id=>elems[id];syncNewPassWeek();",{elems});assert.equal(elems.week.value,'52');
});
test('preview has no live auth, network, persistent browser storage or real skidmatch module',()=>{
 const p=fs.readFileSync(path.join(root,'vasaloppsresan-etapp1-test.html'),'utf8');
 assert.match(p,/connect-src 'none'/);assert.match(p,/const localStorage=\{/);assert.doesNotMatch(p,/window\.supabase\?\.createClient|import\("\.\/skidmatch21\.mjs"\)/);assert.match(p,/Fiktiva data/);
 for(const m of p.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g))if(m[1].trim())new vm.Script(m[1]);
});
