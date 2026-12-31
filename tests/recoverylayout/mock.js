const mockUid='10000000-0000-4000-8000-000000000001', mockOther='10000000-0000-4000-8000-000000000002';
let mockUser=mockUid, mockAllowed=true,mockAuth=null,mockCalls=[],mockBadPrefs=false,mockFailureAfterSave=false,mockSyncStatus='not_due',mockDelay=false,mockResolve=null;
function mockFixture(){
 const from='2026-12-01',to='2026-12-31',workouts=[],results=[],days=[],sources={hrv:{rows:[],issues:[]},sleep:{rows:[],issues:[]},summary:{rows:[],issues:[]},vo2:{rows:[],issues:[]}};
 let n=0;const add=(date,name,sport,minutes,category)=>{
  const id='20000000-0000-4000-8000-'+String(++n).padStart(12,'0'),w='w-'+n;
  workouts.push({id:w,source_id:w,training_category:category,sources:{}});results.push({id,workout_id:w,workout_date:date,name,sport,actual_minutes:minutes,status:'done'});return id;
 };
 const ids={};
 ids.a=add('2026-12-02','Okänt upplägg A','Stakmaskin',60);
 ids.b=add('2026-12-04','Okänt upplägg A','Stakmaskin',70);
 ids.c=add('2026-12-06','Okänt upplägg B','Stakmaskin',80);
 add('2026-12-06','Uppvärmning','Stakmaskin',10);
 ids.manual=add('2026-12-08','Okänt men klassat','Stakmaskin',75);
 ids.rule=add('2026-12-10','Regelpass','Stakmaskin',50);
 ids.roller=add('2026-12-12','Linköping Längdskidåkning','Skidor klassiskt',90);
 ids.mixed=add('2026-12-14','Okänt mixat','Stakmaskin',50);
 add('2026-12-14','Löpning lätt','Löpning',20,'Lugn distans');
 add('2026-12-16','Thibergs planlösa timme','Stakmaskin',60);
 add('2026-12-18','Motstånd och frekvens','Stakmaskin',45);
 ids.last=add(to,'Okänt på slutdatum','Stakmaskin',40);
 for(let i=1;i<=31;i++){const date='2026-12-'+String(i).padStart(2,'0'),rs=results.filter(p=>p.workout_date===date);days.push({date,sessions:rs.length,minutes:rs.reduce((n,p)=>n+p.actual_minutes,0)});sources.hrv.rows.push({date,hrvNight:50+i%5});sources.sleep.rows.push({date,sleepSeconds:26000+i*10});sources.summary.rows.push({date,restingHR:50+i%3});}
 const prefs={schema:1,edits:{[ids.manual]:{type:'Intervaller',borg:14,rpe:5},[ids.a]:{borg:12},[ids.roller]:{sport:'Rullskidor',technique:'Skate',type:'Lugn distans',borg:13}},rules:{'SkiErg|regelpass':'Lugn distans'},bands:{SkiErg:{watts:{low:100,high:150}}}};
 return {workouts,results,ids,pref:{user_id:mockUid,version:4,prefs,updated_at:'2026-12-30T12:00:00Z'},snapshot:{schema:'vasaloppsresan-recovery-combined-v2',health:{schema:'vasaloppsresan-garmin-health-v1',from,to,sources},training:{schema:'vasaloppsresan-recovery-training-v1',from,to,days},ski:{schema:'vasaloppsresan-recovery-ski-v1',parts:[]}}};
}
const mockData=mockFixture();
window.supabase={createClient(){return {
 auth:{getSession:async()=>({data:{session:mockUser?{user:{id:mockUser}}:null}}),getUser:async()=>({data:{user:mockUser?{id:mockUser}:null}}),onAuthStateChange(cb){mockAuth=cb;}},
 rpc:async(name,args)=>{mockCalls.push('rpc:'+name);if(name==='vasalopp_has_access')return {data:mockAllowed};if(name==='vasalopp_recovery_snapshot')return {data:structuredClone(mockData.snapshot)};if(name==='vasalopp_recovery_preferences_save_v1'){
 if(mockDelay)await new Promise(r=>mockResolve=r);
 if(!mockAllowed||mockUser!==args.p_owner)return {error:{message:'Access denied'}};
 if(args.p_expected_version!==(mockData.pref?.version||0))return {data:{status:'conflict'}};
 mockData.pref={user_id:mockUser,version:args.p_expected_version+1,prefs:structuredClone(args.p_prefs),updated_at:'2026-12-31T12:00:00Z'};
 return mockFailureAfterSave?{error:{message:'Connection lost'}}:{data:{status:'saved',row:structuredClone(mockData.pref)}};
 }throw Error('unexpected RPC '+name);},
 from(table){mockCalls.push('read:'+table);let filters={},cols;const q={select(c){cols=c;return q;},eq(k,v){filters[k]=v;return q;},order(){return q;},range:async(a,b)=>{if(filters.user_id!==mockUser)throw Error('wrong owner');let rs=table==='vasalopp_workouts'?(filters.week?[]:mockData.workouts):table==='vasalopp_results'?mockData.results:null;if(!rs)throw Error('unexpected read '+table);return {data:structuredClone(rs.slice(a,b+1))};},maybeSingle:async()=>{if(filters.user_id!==mockUser||table!=='vasalopp_recovery_preferences_v1')throw Error('unexpected single');return mockBadPrefs?{error:{message:'failure'}}:{data:structuredClone(mockData.pref)};}};return q;},
 functions:{invoke:async(name)=>{mockCalls.push('function:'+name);if(name==='garmin-health-sync')return {data:{status:mockSyncStatus}};if(name==='concept2-reference-intervals')return {data:{schema:'concept2-reference-interval-v1',results:[]}};throw Error('unexpected Edge call');}}
};}};
// Entirely synthetic, long enough to show median and quartiles for several groups.
{
 const from='2026-01-01',base=Date.parse(from),day=i=>new Date(base+i*86400000).toISOString().slice(0,10),workouts=[],results=[],days=[],sources={hrv:{rows:[],issues:[]},sleep:{rows:[],issues:[]},summary:{rows:[],issues:[]},vo2:{rows:[],issues:[]}};
 const sports=['Skidor klassiskt','Stakmaskin','Löpning','Rullskidor','Cykel','Styrka'];const categories=['Lugn distans','Intervaller','Distans med fartvariation','Tempo / tröskel','Långpass','Styrka / teknik'];
 for(let j=0;j<72;j++){const i=4+j*4,idx=j%6,date=day(i),id='20000000-0000-4000-8000-'+String(j+1).padStart(12,'0'),w='fixture-w-'+j;workouts.push({id:w,source_id:w,training_category:categories[idx],sources:{}});results.push({id,workout_id:w,workout_date:date,name:'Fiktivt pass '+j,sport:sports[idx],actual_minutes:50+j%12,status:'done'})}
 const to=day(300);for(let i=0;i<=300;i++){const date=day(i),rs=results.filter(p=>p.workout_date===date);days.push({date,sessions:rs.length,minutes:rs.reduce((n,p)=>n+p.actual_minutes,0)});sources.hrv.rows.push({date,hrvNight:50+i%7});sources.sleep.rows.push({date,sleepSeconds:26300+(i%9)*180});sources.summary.rows.push({date,restingHR:50+i%4});}
 Object.assign(mockData,{workouts,results,pref:{user_id:mockUid,version:4,prefs:{schema:1,edits:{[results[0].id]:{sport:'Rullskidor',technique:'Klassisk',borg:14,type:'Intervaller'}},rules:{},bands:{}},updated_at:'2026-12-30T12:00:00Z'},snapshot:{schema:'vasaloppsresan-recovery-combined-v2',health:{schema:'vasaloppsresan-garmin-health-v1',from,to,sources},training:{schema:'vasaloppsresan-recovery-training-v1',from,to,days},ski:{schema:'vasaloppsresan-recovery-ski-v1',parts:[]}}});
}
