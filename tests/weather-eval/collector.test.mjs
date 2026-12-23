import test from 'node:test';
import assert from 'node:assert/strict';
import {H,DAY,SMHI,candidates,forecastURL,observations,pairedForecast,collect,summarize} from '../../weather-eval/collector.mjs';
const T=Date.UTC(2026,11,23,12,17);
const cfg={id:'fixture',durationDays:14,graceHours:48,maxStationKm:25,locations:[{name:'Mora',lat:61.007,lon:14.543}]};
const station={id:'104580',name:'Mora A',lat:60.9601,lon:14.5041,elevation:195,distanceKm:5.6};
const raw={key:'104580',name:'Mora A',latitude:60.9601,longitude:14.5041,active:true,height:195};
const place={...cfg.locations[0],station};
const f=(at=T,off=0)=>{const base=Math.floor(at/H)*H;return {utc_offset_seconds:0,elevation:195,hourly_units:{time:'unixtime',temperature_2m_best_match:'°C',temperature_2m_metno_seamless:'°C'},hourly:{time:Array.from({length:72},(_,i)=>(base+i*H)/1000),temperature_2m_best_match:Array(72).fill(1+off),temperature_2m_metno_seamless:Array(72).fill(3+off)}}};
const o=(values)=>({station:{key:'104580'},parameter:{key:'1',unit:'celsius'},value:values});
const v=(date,value='2',quality='G')=>({date,value,quality});
function mock(at=T,opts={}){
 return async url=>{
  if(url===SMHI+'.json')return {key:'1',station:[raw]};
  if(url.includes('open-meteo')){if(opts.failForecast)throw Error('offline');return f(at);}
  if(url.includes('latest-months'))return o(opts.archive||[]);
  return o([v(at-H),...(opts.values||[])]);
 };
}
test('nearest active station only, strict distance and stable station id',()=>{assert.equal(candidates(place,[{...raw,active:false},{...raw,key:'2',latitude:67},raw],25)[0].id,'104580');assert.equal(candidates(place,[raw],1).length,0)});
test('forecast request: fixed coordinates, both models, UTC and Celsius',()=>{const p=new URL(forecastURL(station)).searchParams;assert.equal(p.get('latitude'),'60.96');assert.equal(p.get('longitude'),'14.50');assert.equal(p.get('models'),'best_match,metno_seamless');assert.equal(p.get('timezone'),'UTC');assert.equal(p.get('temperature_unit'),'celsius')});
test('paired horizon and actual acquisition before target',()=>{const pairs=pairedForecast(f(),T,T+DAY,place,0);assert.deepEqual(pairs.map(r=>r.horizon),[6,12,24]);assert.ok(pairs.every(r=>r.target>r.forecastAt&&r.target<=T+DAY));assert.equal(pairs[0].target,Date.UTC(2026,11,23,18))});
test('missing forecast pair excluded, no null substitution and strict end',()=>{const data=f();data.hourly.temperature_2m_metno_seamless[6]=null;assert.deepEqual(pairedForecast(data,T,T+13*H,place,0).map(r=>r.horizon),[12]);assert.throws(()=>pairedForecast({...f(),utc_offset_seconds:3600},T,T+DAY,place,0))});
test('observations exact station, unit and time; quality, duplicates and null',()=>{const values=[v(T-H,'2'),v(T-2*H,'3','Y'),v(T+H),v(T-3*H,''),v(T-4*H,'1'),v(T-4*H,'2')];assert.deepEqual([...observations(o(values),'104580',T)],[[T-H,2]]);assert.throws(()=>observations(o(values),'999',T))});
test('first capture creates 14 days; repeat in same slot does not overwrite',async()=>{const d=await collect(cfg,null,{get:mock(),clock:()=>T});assert.equal(d.endAt-d.startedAt,14*DAY);assert.equal(d.graceEndAt-d.endAt,48*H);assert.equal(d.records.length,3);const next=await collect(cfg,d,{get:mock(T+H),clock:()=>T+H});assert.deepEqual(next.records,d.records);assert.deepEqual(next.places,d.places)});
test('forecast failure never starts or fabricates a study',async()=>{const d=await collect(cfg,null,{get:mock(T,{failForecast:true}),clock:()=>T});assert.equal(d.startedAt,null);assert.equal(d.records.length,0);assert.equal(d.issues[0].phase,'prognos')});
test('later run matches only exact passed UTC timestamps and retains snapshot',async()=>{const d=await collect(cfg,null,{get:mock(),clock:()=>T}),target=d.records[0].target;const now=T+6*H;const next=await collect(cfg,d,{get:mock(now,{values:[v(target,'2'),v(d.records[1].target,'2')]}),clock:()=>now});assert.equal(next.records.length,6);assert.equal(next.records[0].observed,2);assert.equal(next.records[1].observed,undefined);assert.equal(next.records[0].best,1);assert.equal(next.records[0].quality,'G');assert.equal(summarize(next.records).n,1)});
test('archive fallback resolves previously missing observation',async()=>{const d=await collect(cfg,null,{get:mock(),clock:()=>T}),target=d.records[0].target,now=T+40*H;const next=await collect(cfg,d,{get:mock(now,{archive:[v(target,'-0.8')]}),clock:()=>now});assert.equal(next.records[0].observed,-.8)});
test('no new forecast after end; finalize at cutoff; no API calls after finalization',async()=>{const d=await collect(cfg,null,{get:mock(),clock:()=>T});const next=await collect(cfg,d,{get:mock(d.endAt),clock:()=>d.endAt});assert.equal(next.records.length,3);const fin=await collect(cfg,next,{get:()=>{throw Error('unexpected network')},clock:()=>d.graceEndAt});assert.equal(fin.finalizedAt,d.graceEndAt);assert.deepEqual(await collect(cfg,fin,{get:()=>{throw Error('unexpected network')},clock:()=>d.graceEndAt+H}),fin)});
test('mismatched configuration refuses change',async()=>{const d=await collect(cfg,null,{get:mock(),clock:()=>T});await assert.rejects(collect({...cfg,id:'other'},d,{get:mock(),clock:()=>T}),/identity mismatch/)});
test('metrics use identical observation set and report null when no data',()=>{assert.equal(summarize([]).bestMAE,null);const x=summarize([{best:1,metno:4,observed:2,quality:'G'},{best:99,metno:99},{best:9,metno:9,observed:0,quality:'Y'}]);assert.equal(x.n,1);assert.equal(x.bestMAE,1);assert.equal(x.metnoMAE,2);assert.equal(x.bestBias,-1);assert.equal(x.identical,2)});
