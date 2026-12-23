import {readFile, writeFile, rename} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
export const H=3600000, DAY=24*H;
export const SMHI='https://opendata-download-metobs.smhi.se/api/version/latest/parameter/1';
export const OPEN='https://api.open-meteo.com/v1/forecast';
export const MODELS=['best_match','metno_seamless'];
export const HORIZONS=[6,12,24];
const round=(v,n=2)=>Number(v.toFixed(n));
const finite=v=>typeof v==='number'&&Number.isFinite(v);
const iso=t=>new Date(t).toISOString();
const rad=x=>x*Math.PI/180;
function distance(a,b) {
 const x=Math.sin(rad(b.latitude-a.lat)/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.latitude))*Math.sin(rad(b.longitude-a.lon)/2)**2;
 return 6371*2*Math.asin(Math.sqrt(Math.min(1,x)));
}
export function candidates(place,stations,maxKm) {
 return stations.filter(s=>s.active===true&&finite(s.latitude)&&finite(s.longitude)&&typeof s.name==='string'&&/^\d+$/.test(String(s.key)))
 .map(s=>({id:String(s.key),name:s.name,lat:s.latitude,lon:s.longitude,elevation:finite(s.height)?s.height:null,distanceKm:round(distance(place,s),3)}))
 .filter(s=>s.distanceKm<=maxKm).sort((a,b)=>a.distanceKm-b.distanceKm||a.id.localeCompare(b.id));
}
export function forecastURL(station) {
 return OPEN+'?'+new URLSearchParams({latitude:station.lat.toFixed(2),longitude:station.lon.toFixed(2),hourly:'temperature_2m',forecast_days:'3',timezone:'UTC',models:MODELS.join(','),temperature_unit:'celsius',timeformat:'unixtime'});
}
export function observationURL(station,period='latest-day') {
 if(!/^\d+$/.test(station.id)||!['latest-day','latest-months'].includes(period))throw Error('Invalid station or period');
 return SMHI+'/station/'+station.id+'/period/'+period+'/data.json';
}
export function observations(data,id,now) {
 if(String(data?.station?.key)!==id||String(data?.parameter?.key)!=='1'||data?.parameter?.unit!=='celsius'||!Array.isArray(data.value))throw Error('Unexpected SMHI response');
 const map=new Map(), conflict=new Set();
 for(const x of data.value) {
  const value=typeof x.value==='string'&&x.value.trim()!==''?Number(x.value):x.value;
  if(!finite(x.date)||x.date>now||x.quality!=='G'||!finite(value)||value< -90||value>60)continue;
  if(map.has(x.date)&&map.get(x.date)!==value)conflict.add(x.date);
  map.set(x.date,value);
 }
 for(const t of conflict)map.delete(t);
 return map;
}
export function pairedForecast(data,capturedAt,endAt,place,slot) {
 const h=data?.hourly,u=data?.hourly_units;
 if(data?.utc_offset_seconds!==0||u?.time!=='unixtime'||!h||!Array.isArray(h.time)||MODELS.some(m=>u['temperature_2m_'+m]!=='°C'||!Array.isArray(h['temperature_2m_'+m])||h['temperature_2m_'+m].length!==h.time.length))throw Error('Unexpected forecast response');
 const t0=Math.floor(capturedAt/H)*H, results=[];
 for(const horizon of HORIZONS) {
  const target=t0+horizon*H;
  if(target<=capturedAt||target>endAt)continue;
  const index=h.time.indexOf(target/1000);
  if(index<0||h.time.lastIndexOf(target/1000)!==index)continue;
  const [best,metno]=MODELS.map(m=>h['temperature_2m_'+m][index]);
  if(![best,metno].every(v=>finite(v)&&v>=-90&&v<=60))continue;
  results.push({place:place.name,station:place.station.id,slot,forecastAt:capturedAt,target,horizon,best,metno,gridElevation:finite(data.elevation)?data.elevation:null});
 }
 return results;
}
export async function fetchJSON(url) {
 const r=await fetch(url,{headers:{accept:'application/json','user-agent':'Vasaloppsresan-public-weather-evaluation/1.0'},signal:AbortSignal.timeout(25000)});
 if(!r.ok)throw Error('HTTP '+r.status);
 return r.json();
}
export function summarize(records) {
 const matched=records.filter(r=>finite(r.observed)&&r.quality==='G');
 const n=matched.length;
 return {n,total:records.length,identical:records.filter(r=>r.best===r.metno).length,bestMAE:n?matched.reduce((s,r)=>s+Math.abs(r.best-r.observed),0)/n:null,metnoMAE:n?matched.reduce((s,r)=>s+Math.abs(r.metno-r.observed),0)/n:null,bestBias:n?matched.reduce((s,r)=>s+r.best-r.observed,0)/n:null,metnoBias:n?matched.reduce((s,r)=>s+r.metno-r.observed,0)/n:null};
}
export function newData(config){
 return {schema:1,id:config.id,startedAt:null,endAt:null,graceEndAt:null,places:config.locations.map(p=>({...p,station:null})),records:[],lastRun:null,issues:[],finalizedAt:null};
}
export async function collect(config,previous,{get=fetchJSON,clock=Date.now}={}) {
 if(config.durationDays!==14||config.graceHours!==48||config.locations.length<1||config.locations.length>5)throw Error('Invalid test config');
 const data=previous?structuredClone(previous):newData(config);
 if(data.schema!==1||data.id!==config.id||data.places.length!==config.locations.length||data.places.some((p,i)=>['name','lat','lon'].some(k=>p[k]!==config.locations[i][k])))throw Error('Experiment identity mismatch: no writes');
 if(data.finalizedAt!==null)return data;
 const now=clock(), slot=Math.floor(now/(6*H))*(6*H), issues=[];
 const issue=(name,phase,e)=>issues.push({place:name,phase,message:String(e?.message||e).slice(0,100)});
 if(data.graceEndAt!==null&&now>=data.graceEndAt){
  data.finalizedAt=now;data.lastRun=now;return data;
 }
 let stations=null;
 if(data.places.some(p=>!p.station)&&(data.endAt===null||now<data.endAt)){
  try{const x=await get(SMHI+'.json');if(String(x.key)!=='1'||!Array.isArray(x.station))throw Error('Unexpected station list');stations=x.station;}catch(e){issue('Alla','stationer',e);}
 }
 for(const p of data.places) {
  let dayObs=null;
  if(!p.station&&stations){
   for(const s of candidates(p,stations,config.maxStationKm).slice(0,3)){
    try{
     const obs=observations(await get(observationURL(s)),s.id,clock());
     if(![...obs.keys()].some(t=>t>=now-24*H))throw Error('No recent approved value');
     p.station=s;dayObs=obs;break;
    }catch(e){issue(p.name,'stationsval',e);}
   }
   if(!p.station)issue(p.name,'stationsval',Error('Ingen aktuell station inom avståndsgränsen'));
  }
  if(!p.station)continue;
  if((data.endAt===null||clock()<data.endAt)&&!data.records.some(r=>r.place===p.name&&r.slot===slot)){
   try{
    const fc=await get(forecastURL(p.station)),at=clock();
    const pairs=pairedForecast(fc,at,data.endAt??at+config.durationDays*DAY,p,slot);
    if(pairs.length){
     if(data.startedAt===null){data.startedAt=at;data.endAt=at+config.durationDays*DAY;data.graceEndAt=data.endAt+config.graceHours*H;}
     data.records.push(...pairs); 
    } else if(data.endAt===null||at+6*H<=data.endAt)issue(p.name,'prognos',Error('Inga matchade prognostider'));
   }catch(e){issue(p.name,'prognos',e);}
  }
  const pending=data.records.filter(r=>r.place===p.name&&r.station===p.station.id&&r.target<=clock()&&!finite(r.observed));
  if(!pending.length)continue;
  const apply=(map)=>{for(const r of pending){if(map.has(r.target)&&!finite(r.observed)){r.observed=map.get(r.target);r.observedAt=clock();r.quality='G';}}};
  try{dayObs??=observations(await get(observationURL(p.station)),p.station.id,clock());apply(dayObs);}catch(e){issue(p.name,'observation dygn',e);}
  if(pending.some(r=>!finite(r.observed)&&r.target<=now-24*H)){
   try{apply(observations(await get(observationURL(p.station,'latest-months')),p.station.id,clock()));}catch(e){issue(p.name,'observation historik',e);}
  }
 }
 data.lastRun=clock();data.issues=issues;
 data.records.sort((a,b)=>a.forecastAt-b.forecastAt||a.place.localeCompare(b.place)||a.target-b.target);
 return data;
}
async function main(){
 const [configFile,dataFile]=process.argv.slice(2);
 if(!configFile||!dataFile||!dataFile.endsWith('/weather-eval-data.json'))throw Error('Usage: collector.mjs CONFIG /isolated-path/weather-eval-data.json');
 const config=JSON.parse(await readFile(configFile,'utf8'));
 let prior;try{prior=JSON.parse(await readFile(dataFile,'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
 const data=await collect(config,prior);
 if(JSON.stringify(data)!==JSON.stringify(prior)){
  await writeFile(dataFile+'.tmp',JSON.stringify(data,null,2)+'\n');await rename(dataFile+'.tmp',dataFile);
 }
 console.log(JSON.stringify({startedAt:data.startedAt===null?null:iso(data.startedAt),endAt:data.endAt===null?null:iso(data.endAt),finalizedAt:data.finalizedAt,places:data.places.map(p=>({name:p.name,station:p.station?.name??null})),...summarize(data.records),issues:data.issues},null,2));
 if(data.startedAt===null)process.exitCode=2;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)await main();
