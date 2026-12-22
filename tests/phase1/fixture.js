// Synthetic backend; no real authentication, credentials, storage or network.
const testStore=new Map();
const localStorage={getItem:k=>testStore.get(k)??null,setItem:(k,v)=>testStore.set(k,String(v)),removeItem:k=>testStore.delete(k)};
const demoOwner='demo-owner', demoOther='demo-other';
const demoSession=id=>({user:{id,email:id+'@example.invalid'},access_token:'synthetic-only'});
let demoUser=demoOwner, demoAuth=null, demoAllowed=true, demoImport={status:'not_due',summary:{inserted:1,review:0}},demoImportCalls=0;
const demoDb=new Map(),demoWrites=[];
function demoData(id){
 if(!demoDb.has(id)){
  const now=new Date(),date=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');
  const current=seasonWeekForDate(date)??52;
  const make=(key,w,name,sport,planned,status='',actual=0,when='')=>({id:key,week:w,name,sport,planned,status,actual,date:when,note:'',details:'Exempelpass – endast testdata.'});
  const rows=id===demoOwner?[make('demo-01',current,'Distanspass','Skidor',90),make('demo-02',current,'Styrka','Styrka',45,'done',45,date),make('demo-03',current,'Extra lugnt pass','Promenad',0,'extra',30,date),make('demo-04',current,'Intervallpass','Stakmaskin',60),make('demo-05',48,'Tidigare pass','Skidor',60,'done',60,'2026-11-25'),make('demo-06',current===53?1:current+1,'Nästa veckas pass','Skidor',75)]:[make('other-01',current,'Andra kontots pass','Löpning',30)];
  demoDb.set(id,{workouts:rows.map(p=>({source_id:p.id,details:p,id:p.id})),results:rows.filter(p=>p.status).map(p=>({id:p.id,name:p.name,sport:p.sport,actual_minutes:p.actual,workout_date:p.date,status:p.status,notes:p.note})),choices:[]});
 }
 return demoDb.get(id);
}
function demoQuery(table){
 let action='select',value, filters={},one=false;
 const q={select(){return q},eq(k,v){filters[k]=v;return q},in(){return q},gte(){return q},lte(){return q},gt(){return q},order(){return q},range(){return q},maybeSingle(){one=true;return q},single(){one=true;return q},upsert(v){action='upsert';value=v;return q},update(v){action='update';value=v;return q},delete(){action='delete';return q},
 then(resolve,reject){try{
  const owner=filters.user_id||demoUser;const db=demoData(owner);let out=[];
  if(action!=='select')demoWrites.push({table,action,value,filters:{...filters}});
  if(table==='vasalopp_program_bank')out=[];
  else if(table==='vasalopp_workouts'){
    if(action==='upsert'){for(const w of (Array.isArray(value)?value:[value])){const idx=db.workouts.findIndex(r=>r.source_id===w.source_id);const row={source_id:w.source_id,details:w.details,id:w.source_id};if(idx<0)db.workouts.push(row);else db.workouts[idx]=row;out=[row];}}
    else if(action==='delete')db.workouts=db.workouts.filter(r=>r.source_id!==filters.source_id);
    else if(action==='update'){const row=db.workouts.find(r=>r.source_id===filters.source_id);if(row)row.details=value.details;}
    else out=db.workouts;
  }else if(table==='vasalopp_results'){
   if(action==='upsert'){db.results=db.results.filter(r=>r.id!==value.id);db.results.push(value);}
   else if(action==='delete')db.results=db.results.filter(r=>r.id!==filters.workout_id);
   else out=db.results;
  }else if(table==='vasalopp_profiles')out=[{display_name:owner===demoOwner?'Testkonto':'Andra testkontot',training_level:1,training_program:'Stakning'}];
  else if(table==='vasalopp_private_health_sync')out=owner===demoOwner?[{user_id:owner}]:[];
  else if(table==='vasalopp_week_preferences')out=db.choices;
  else if(table==='vasalopp_groups')out=[];
  resolve({data:structuredClone(one?out[0]??null:out),error:null});
 }catch(e){reject(e)}}};
 return q;
}
const vasaloppDB={
 auth:{onAuthStateChange(fn){demoAuth=fn;setTimeout(()=>fn('INITIAL_SESSION',demoUser?demoSession(demoUser):null),0);},getSession:async()=>({data:{session:demoUser?demoSession(demoUser):null},error:null}),signOut:async()=>{demoUser=null;demoAuth('SIGNED_OUT',null);return {error:null};},signInWithPassword:async()=>({error:{message:'Ingen riktiga inloggning i testversionen. Ladda om sidan för nytt testkonto.'}})},
 from:demoQuery,rpc:async name=>({data:name==='vasalopp_has_access'?demoAllowed:[],error:null}),
 functions:{invoke:async()=>{demoImportCalls++;if(demoImport instanceof Error)return {data:null,error:demoImport};return {data:structuredClone(demoImport),error:null};}}
};
function demoSwitch(id,allowed=true){demoUser=id;demoAllowed=allowed;demoAuth(id?'SIGNED_IN':'SIGNED_OUT',id?demoSession(id):null);}
