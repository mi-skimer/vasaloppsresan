// Synthetic backend: in-memory only, with distinct source/result ids and no network/storage.
const testStore=new Map();
const localStorage={getItem:k=>testStore.get(k)??null,setItem:(k,v)=>testStore.set(k,String(v)),removeItem:k=>testStore.delete(k)};
const demoOwner='10000000-0000-4000-8000-000000000001',demoOther='10000000-0000-4000-8000-000000000002';
const demoSession=id=>({user:{id,email:'demo@example.invalid'},access_token:'synthetic-only'});
let demoUser=demoOwner,demoAuth=null,demoAllowed=true,demoWrites=[],demoReadError=false,demoConflict=false,demoRpcFailure=false,demoSyncFailure=false;
const demoDb=new Map(),fixtureId=n=>'20000000-0000-4000-8000-'+String(n).padStart(12,'0');
const demoEmpty=()=>({schema:1,edits:{},rules:{},bands:{}});
function demoData(id){
 if(!demoDb.has(id)){
  const now=new Date(),date=localISO(now),w=seasonWeekForDate(date)??53;
  const make=(key,name,sport,planned,status='',actual=0)=>({id:key,week:w,name,sport,planned,status,actual,date:status?date:'',note:'',details:'Fiktiv passbeskrivning.'});
  const p=id===demoOwner?[make('demo-01','Distanspass','Skidor',90),make('demo-02','Standardstyrka','Styrka',54,'done',54),make('demo-03','Trappintervaller – SkiErg','Stakmaskin',60,'done',40),make('demo-04','Uppvärmning SkiErg','Stakmaskin',10,'extra',10)]:[make('other-01','Andra kontots pass','Löpning',30,'done',30)];
  const workouts=p.map((v,i)=>({source_id:v.id,details:v,id:fixtureId(id===demoOwner?i+1:100+i),user_id:id,season:'2026/2027'}));
  const results=workouts.filter(w=>w.details.status).map(w=>({id:w.id,workout_id:w.id,user_id:id,name:w.details.name,sport:w.details.sport,actual_minutes:w.details.actual,workout_date:w.details.date,status:w.details.status,notes:w.details.note}));
  const prefs=demoEmpty();if(id===demoOwner){prefs.edits[fixtureId(2)]={rpe:5,type:'Styrka / teknik',borg:13};prefs.rules['SkiErg|trappintervaller – skierg']='Intervaller';}
  demoDb.set(id,{workouts,results,choices:[],pref:{user_id:id,version:1,prefs,updated_at:'2026-12-30T12:00:00Z'}});
 }
 return demoDb.get(id);
}
function demoQuery(table){
 let action='select',value,filters={},one=false;
 const q={select(){return q},eq(k,v){filters[k]=v;return q},in(){return q},gte(){return q},lte(){return q},gt(){return q},order(){return q},range(){return q},maybeSingle(){one=true;return q},single(){one=true;return q},upsert(v){action='upsert';value=v;return q},update(v){action='update';value=v;return q},delete(){action='delete';return q},
 then(resolve,reject){try{
  const owner=filters.user_id||demoUser;if(owner!==demoUser){resolve({data:null,error:{message:'Access denied'}});return;}const db=demoData(owner);let out=[];
  if(action!=='select')demoWrites.push({table,action,value,filters:{...filters}});
  if(table==='vasalopp_program_bank')out=[];
  else if(table==='vasalopp_workouts'){
    if(action==='upsert'){if(demoSyncFailure){resolve({data:null,error:{message:'Synthetic sync error'}});return;}for(const w of (Array.isArray(value)?value:[value])){const idx=db.workouts.findIndex(r=>r.source_id===w.source_id);const row={source_id:w.source_id,details:w.details,id:idx<0?crypto.randomUUID():db.workouts[idx].id,user_id:owner,season:w.season};if(idx<0)db.workouts.push(row);else db.workouts[idx]=row;out=[row];}}
    else if(action==='delete')db.workouts=db.workouts.filter(r=>r.source_id!==filters.source_id);
    else if(action==='update'){const row=db.workouts.find(r=>r.source_id===filters.source_id);if(row)row.details=value.details;}
    else out=db.workouts.filter(r=>(!filters.source_id||filters.source_id===r.source_id)&&(!filters.season||filters.season===r.season));
  }else if(table==='vasalopp_results'){
   if(action==='upsert'){db.results=db.results.filter(r=>r.id!==value.id);db.results.push(value);}
   else if(action==='delete')db.results=db.results.filter(r=>r.id!==filters.workout_id);
   else out=db.results.filter(r=>!filters.id||r.id===filters.id);
  }else if(table==='vasalopp_recovery_preferences_v1'){if(demoReadError){resolve({data:null,error:{message:'Synthetic read error'}});return;}out=db.pref?[db.pref]:[];}
  else if(table==='vasalopp_profiles')out=[{display_name:owner===demoOwner?'Fiktivt testkonto':'Andra testkontot',training_level:1,training_program:'Stakning'}];
  else if(table==='vasalopp_private_health_sync')out=owner===demoOwner?[{user_id:owner}]:[];
  else if(table==='vasalopp_week_preferences')out=db.choices;
  else if(table==='vasalopp_groups')out=[];
  resolve({data:structuredClone(one?out[0]??null:out),error:null});
 }catch(e){reject(e)}}};
 return q;
}
const vasaloppDB={
 auth:{onAuthStateChange(fn){demoAuth=fn;setTimeout(()=>fn('INITIAL_SESSION',demoUser?demoSession(demoUser):null),0);},getSession:async()=>({data:{session:demoUser?demoSession(demoUser):null},error:null}),getUser:async()=>({data:{user:demoUser?{id:demoUser}:null},error:null}),signOut:async()=>{demoUser=null;demoAuth('SIGNED_OUT',null);return {error:null};},signInWithPassword:async()=>({error:{message:'Ingen riktig inloggning i testversionen. Ladda om sidan för nytt testkonto.'}})},
 from:demoQuery,rpc:async (name,args)=>{
  if(name==='vasalopp_has_access')return {data:demoAllowed,error:null};
  if(name==='vasalopp_recovery_preferences_save_v1'){
   demoWrites.push({table:'preferences',action:'rpc',value:args});
   if(demoRpcFailure)return {data:null,error:{message:'Synthetic RPC error'}};
   const db=demoData(demoUser);
   if(args.p_owner!==demoUser)return {data:null,error:{message:'Access denied'}};
   if(demoConflict||args.p_expected_version!==(db.pref?.version||0))return {data:{status:'conflict'},error:null};
   db.pref={user_id:demoUser,version:args.p_expected_version+1,prefs:structuredClone(args.p_prefs),updated_at:'2026-12-30T12:00:00Z'};
   return {data:{status:'saved',row:structuredClone(db.pref)},error:null};
  }
  return {data:[],error:null};
 },functions:{invoke:async()=>({data:{status:'not_due',summary:{inserted:0,review:0}},error:null})}
};
function demoSwitch(id,allowed=true){demoUser=id;demoAllowed=allowed;demoAuth(id?'SIGNED_IN':'SIGNED_OUT',id?demoSession(id):null);}
