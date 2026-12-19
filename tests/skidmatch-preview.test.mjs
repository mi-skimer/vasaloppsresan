import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';

const html=readFileSync(new URL('../vasaloppsresan-skidmatch-v14-2-preview.html',import.meta.url),'utf8');
const base=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const old=readFileSync(new URL('../vasaloppsresan-skidmatch-v14-1-preview.html',import.meta.url),'utf8');
const child=readFileSync(new URL('../skidmatch-import-v13.html',import.meta.url),'utf8');
function between(start,end){
 const a=html.indexOf(start), b=html.indexOf(end,a);
 assert.ok(a>=0&&b>a,'Missing code segment '+start);
 return html.slice(a,b);
}
function line(start){return between(start,'\n');}
const tabs=['trainingTab','profileTab','friendsTab','programTab','devTab','recoveryTab','skidmatchTab'];
const views=['trainingView','accountBox','friendsView','programView','developmentView','skidmatchView'];
function fixture(){
 const alerts=[],events=[],tasks=[],requests=[],listeners=[];
 let frame=null, recovery=null, authCallback, rpcResult={data:true}, invokeResult={data:{status:'not_due'}};
 const elements=new Map();
 function element(id,hidden=true){
  const classes=new Set();
  return {id,hidden,style:{cssText:''},textContent:'',disabled:false,classList:{
   add:k=>classes.add(k),remove:k=>classes.delete(k),contains:k=>classes.has(k),toggle(k,on){if(on)classes.add(k);else classes.delete(k);}
  },querySelector(s){return id==='skidmatchView'&&s==='iframe'?frame:null;},append(el){frame=el;},replaceChildren(){}};
 }
 for(const id of [...tabs,...views,'devContent','activitySyncMessage','activitySyncButton','accountMessage'])elements.set(id,element(id));
 const $=id=>{assert.ok(elements.has(id),'Unknown mock '+id);return elements.get(id);};
 $('skidmatchTab').parentElement={querySelectorAll:()=>tabs.map($)};
 const session=id=>({user:{id}});
 const ctx=vm.createContext({
  $,authenticatedView:false,syncUser:null,syncReady:false,logoutBusy:false,modal:{open:false,close(){this.open=false;}},
  pending:{},syncBusy:false,activityBusy:false,devEpoch:0,devActualRows:null,devActualError:'',
  developmentOwner:null,recoveryMenuAuthorized:false,recoveryMenuUser:null,
  approvalEpoch:0,activityOwner:'A',syncEpoch:0,activityLastAttempt:0,friendUser:null,incomingInvite:'',
  navigator:{onLine:true},document:{hidden:false,createElement:()=>({style:{},remove(){frame=null;}})},
  window:{location:{assign(url){recovery=url;}}},
  alert:t=>alerts.push(t),setTimeout:fn=>tasks.push(fn),
  refreshFriends(){},loadDevActual(){},syncNow:async()=>true,accountProgress(){},
  pendingKey:id=>'pending-'+id,localStorage:{getItem:()=>null,removeItem(){}},
  onApprovedAuth:fn=>listeners.push(fn),
  dispatchApproved(event,s){
   events.push([event,s?.user.id??null]);
   ctx.syncUser=s?.user.id??null;ctx.syncReady=!!s;
   ctx.developmentOwner=ctx.syncUser;ctx.recoveryMenuUser=ctx.syncUser;ctx.recoveryMenuAuthorized=!!s;
   $('recoveryTab').hidden=!s;
   for(const fn of listeners)fn(event,s);
  },
  vasaloppDB:{
   auth:{onAuthStateChange(fn){authCallback=fn;},signOut:async()=>{requests.push('signOut');authCallback('SIGNED_OUT',null);return {error:null};}},
   rpc:async name=>{assert.equal(name,'vasalopp_has_access');requests.push(name);return await rpcResult;},
   functions:{invoke:async name=>{assert.equal(name,'garmin-concept2-auto-sync');requests.push(name);return await invokeResult;}}
  }
 });
 vm.runInContext([
  between('let skidmatchUser=null;','let authenticatedView=false;'),
  line('function hideDevelopment(){'),line('function showDevelopment(){'),line('async function logoutUser(){'),
  line('function showFriends(){'),line('function showPrograms(){'),
  between('function openRecovery(){','</script><script>'),
  between('if(vasaloppDB)onApprovedAuth((event,session)=>{\nconst was=authenticatedView;','</script>'),
  between('onApprovedAuth((event,session)=>{\n const uid=session?.user?.id??null;','</script><style>'),
  between('async function maybeAutoActivityImport(','async function switchTraining('),
 ].join('\n'),ctx);
 async function drain(){while(tasks.length)await tasks.shift()();}
 async function approve(id='A'){authCallback('SIGNED_IN',session(id));await drain();}
 return {ctx,$,alerts,events,requests,session,approve,drain,auth:(e,s)=>authCallback(e,s),
  frame:()=>frame,recovery:()=>recovery,setRPC:r=>{rpcResult=r;},setInvoke:r=>{invokeResult=r;},
  open:()=>ctx.openSkidmatch()};
}
test('all inline classic scripts parse; v14.2 is an isolated test page',()=>{
 for(const page of [html,base,old,child]){
  const scripts=[...page.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  for(const [,attrs,code] of scripts)if(!/\bsrc\s*=/.test(attrs)&&!/type\s*=\s*["']module/.test(attrs))new vm.Script(code);
 }
 assert.match(html,/Skidmatch 14\.2/);
 assert.doesNotMatch(base,/id="skidmatchTab"/);
 assert.doesNotMatch(html,/Öppna i helskärm/);
 assert.match(html,/f\.src='\.\/skidmatch-import-v13\.html'/);
 assert.match(html,/@media\(max-width:600px\)\{nav\.app-nav:has\(#skidmatchTab:not\(\[hidden\]\)\)\{grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
 assert.match(child,/storageKey:\s*'skidmatch-preview-auth',persistSession:false,autoRefreshToken:false/);
});
test('logged out and awaiting approval cannot open the iframe',async()=>{
 const f=fixture();f.open();assert.equal(f.frame(),null);
 f.auth('SIGNED_IN',f.session('A'));f.open();assert.equal(f.frame(),null);assert.equal(f.$('skidmatchTab').hidden,true);
 await f.drain();f.open();assert.equal(f.frame().src,'./skidmatch-import-v13.html');
});
test('approved user opens once; all existing in-app tabs destroy iframe and clear selection',async()=>{
 const f=fixture();await f.approve();
 for(const [fn,view] of [[()=>f.ctx.showAccount(false),'trainingView'],[()=>f.ctx.showAccount(true),'accountBox'],[f.ctx.showFriends,'friendsView'],[f.ctx.showPrograms,'programView'],[f.ctx.showDevelopment,'developmentView']]){
  f.open();const first=f.frame();assert.ok(first);f.open();assert.equal(f.frame(),first);
  fn();assert.equal(f.frame(),null);assert.equal(f.$('skidmatchView').hidden,true);assert.equal(f.$('skidmatchTab').classList.contains('primary'),false);assert.equal(f.$(view).hidden,false);
 }
});
test('recovery navigation clears the iframe before leaving',async()=>{
 const f=fixture();await f.approve();f.open();f.ctx.openRecovery();assert.equal(f.frame(),null);assert.equal(f.recovery(),'aterhamtning.html');
});
test('modal, pending changes, ordinary and external sync, logout and wrong account block opening',async()=>{
 const f=fixture();await f.approve();
 for(const [key,value,reset] of [['modal',{open:true},{open:false}],['pending',{x:1},{}],['syncBusy',true,false],['activityBusy',true,false],['logoutBusy',true,false],['syncUser','B','A'],['syncReady',false,true]]){
  f.ctx[key]=value;f.open();assert.equal(f.frame(),null,key);f.ctx[key]=reset;
 }
});
test('account change removes prior iframe immediately; new identity requires approval',async()=>{
 const f=fixture();await f.approve();f.open();const first=f.frame();
 f.auth('SIGNED_IN',f.session('B'));assert.equal(f.frame(),null);assert.equal(f.$('skidmatchTab').hidden,true);assert.equal(f.ctx.authenticatedView,false);
 f.open();assert.equal(f.frame(),null);await f.drain();f.open();assert.ok(f.frame());assert.notEqual(f.frame(),first);assert.equal(f.ctx.syncUser,'B');
});
test('same-account refresh does not unmount, while sign-out immediately removes iframe',async()=>{
 const f=fixture();await f.approve();f.open();const first=f.frame();
 f.auth('TOKEN_REFRESHED',f.session('A'));assert.equal(f.frame(),first);
 await f.drain();assert.equal(f.frame(),first);
 f.auth('SIGNED_OUT',null);assert.equal(f.frame(),null);assert.equal(f.$('skidmatchTab').hidden,true);await f.drain();assert.equal(f.ctx.authenticatedView,false);
});
test('explicit logout immediately removes iframe and completes sign-out',async()=>{
 const f=fixture();await f.approve();f.open();const logout=f.ctx.logoutUser();assert.equal(f.frame(),null);await logout;
 assert.equal(f.ctx.authenticatedView,false);assert.equal(f.$('skidmatchTab').hidden,true);assert.ok(f.requests.includes('signOut'));
});
test('denial and stale approval cannot restore the iframe',async()=>{
 const f=fixture();await f.approve();f.open();
 f.setRPC({data:false});f.auth('SIGNED_IN',f.session('B'));await f.drain();assert.equal(f.frame(),null);assert.equal(f.$('skidmatchTab').hidden,true);assert.ok(f.requests.includes('signOut'));f.open();assert.equal(f.frame(),null);
 f.setRPC({data:true});f.auth('SIGNED_IN',f.session('A'));f.auth('SIGNED_OUT',null);await f.drain();f.open();assert.equal(f.frame(),null);assert.equal(f.ctx.authenticatedView,false);
});
test('external import remains guarded while Skidmatch is open; not_due calls remain possible from training',async()=>{
 const f=fixture();await f.approve();f.open();
 await f.ctx.maybeAutoActivityImport('A',0,true);assert.equal(f.requests.includes('garmin-concept2-auto-sync'),false);
 f.ctx.showAccount(false);await f.ctx.maybeAutoActivityImport('A',0,true);assert.equal(f.requests.filter(x=>x==='garmin-concept2-auto-sync').length,1);assert.equal(f.ctx.activityBusy,false);
});
