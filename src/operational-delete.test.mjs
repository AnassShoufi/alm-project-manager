import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {createAlmRepository} from './supabase-repository.mjs';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const handlers={},calls=[],alerts=[],notices=[];
const session=()=>({profile:{role:'project_manager',is_active:true,user_id:'pm'}});
const content={isConnected:true,dataset:{almSection:'payments'}};
globalThis.document={getElementById:()=>content};
const repo={
 listProject:async()=>[],
 deleteProject:async(table,pid,id)=>{calls.push([table,pid,id]);return {id};},
 deleteVariationPaymentStage:async(pid,parent,id)=>{calls.push(['stage',pid,parent,id]);return {id};}
};
const storage={removeProjectFile:async args=>calls.push(['remove',args.storagePath])};
const window=globalThis.window={
 projects:[],almRuntime:{getRepository:()=>repo,getStorage:()=>storage},
 addEventListener:(name,f)=>handlers[name]=f,dispatchEvent:e=>notices.push(e.detail),
 almCurrentProjectId:()=>1,alert:m=>alerts.push(m),
 saveBrowserCache:()=>calls.push('cache'),deleteVariationPDF:async id=>calls.push(['local',id])
};
await import('./supabase-operational-modules-bridge.mjs');
const flush=()=>new Promise(r=>setImmediate(r));
window.almSession=session();handlers['alm:authenticated']();await flush();
const cases=[
 ['deletePayment','payments','payments','renderPaymentsSection'],
 ['deleteEquipment','equipment','equipment','renderEquipmentSection'],
 ['deleteWeeklyReport','weeklyReports','weekly_reports','renderWeeklyReportsSection'],
 ['almDeleteManpower','manpowerRecords','manpower_records','renderManpowerSection'],
 ['deleteVariation','variations','variations','renderVariationsSection'],
 ['deleteVariationPaymentStage','variations','stage','renderVariationsSection']
];
let project,ctx,confirmed;
test.beforeEach(()=>{
 calls.length=alerts.length=notices.length=0;confirmed=true;
 project={id:1,_supabaseId:'p',payments:[],variations:[],equipment:[],weeklyReports:[],manpowerRecords:[]};
 window.projects=[project];window.almSession=session();content.dataset.almSection='payments';
 ctx=vm.createContext({window,projects:window.projects,getPaymentsProject:()=>project,getVariationsProject:()=>project,
  ensureWeeklyReports(){},almEnsureManpower(){},confirm:()=>confirmed});
 for(const [handler,,,render] of cases){
  const i=html.indexOf('window.'+handler+' =');
  ctx[render]=()=>calls.push('render');
  vm.runInContext(html.slice(i,html.indexOf('\n};',i)+3),ctx);
 }
});
for(const [handler,key,table] of cases)test(handler+' waits for confirmation, deletes the selected UUID once and refreshes',async()=>{
 const row={_almSupabaseId:'id',paymentStages:[]};
 project[key].push(table==='stage'?{_almSupabaseId:'v',paymentStages:[row]}:row);
 const collection=table==='stage'?project.variations[0].paymentStages:project[key];
 confirmed=false;await window[handler](1,0,0);assert.equal(collection.length,1);assert.deepEqual(calls,[]);
 confirmed=true;
 const task=window[handler](1,0,0),repeat=window[handler](1,0,0);
 assert.equal(collection.length,1);
 await Promise.all([task,repeat]);
 assert.equal(collection.length,0);
 assert.deepEqual(calls,[table==='stage'?['stage','p','v','id']:[table,'p','id'],'cache','render']);
});
test('failed database delete keeps the invoice visible and retry removes its object last',async t=>{
 const row={_almSupabaseId:'pay',_almStoragePath:'file'};project.payments.push(row);
 t.mock.method(repo,'deleteProject',async()=>{throw Error('offline')},{times:1});
 assert.equal(await window.deletePayment(1,0),false);
 assert.equal(project.payments[0],row);assert.equal(alerts.length,1);assert.deepEqual(calls,[]);
 assert.equal(await window.deletePayment(1,0),true);
 assert.deepEqual(calls,[['payments','p','pay'],'cache','render',['remove','file']]);
});
test('cleanup error reports leftover object without restoring a deleted row',async t=>{
 project.payments.push({_almSupabaseId:'pay',_almStoragePath:'file'});
 t.mock.method(storage,'removeProjectFile',async()=>{throw Error('unavailable')});
 await window.deletePayment(1,0);
 assert.equal(project.payments.length,0);assert.equal(notices[0].operation,'cleanup');
});
test('parent deletion cleans child paths but preserves referenced local PDFs',async()=>{
 project.variations.push({_almSupabaseId:'v',paymentStages:[{_almSupabaseId:'s',_almStoragePath:'doc'},{fileId:'legacy'},{fileId:'shared'}]},
  {_almSupabaseId:'v2',paymentStages:[{fileId:'shared'}]});
 await window.deleteVariation(1,0);
 assert.deepEqual(calls,[['variations','p','v'],'cache','render',['remove','doc'],['local','legacy']]);
});
test('a switched session cancels queued work before the request',async()=>{
 project.payments.push({_almSupabaseId:'pay'});
 const done=window.deletePayment(1,0);window.almSession=session();await done;
 assert.deepEqual(calls,[]);assert.equal(project.payments.length,1);
});
test('navigation and reordering during a delete cannot remove the wrong item or change the new view',async()=>{
 project.payments.push({_almSupabaseId:'a'});
 const done=window.deletePayment(1,0);
 content.dataset.almSection='equipment';project.payments.unshift({_almSupabaseId:'b'});
 await done;assert.deepEqual(calls,[['payments','p','a'],'cache']);assert.equal(project.payments[0]._almSupabaseId,'b');
});
test('PM cannot create a base project even at the repository layer',async()=>{
 const r=createAlmRepository({client:{from(){assert.fail('unexpected database request')}},getProfile:()=>window.almSession.profile});
 await assert.rejects(r.createProject({name:'Other'}),/Permission denied/);
});
test('new login loads its own records without waiting for a previous login to finish',async t=>{
 const old=project;let release;
 t.mock.method(repo,'listProject',async(table,pid)=>{
  if(pid==='p')return new Promise(r=>{release=r});
  return table==='equipment'?[{id:'new',legacy_equipment_id:'C'}]:[];
 });
 handlers['alm:authenticated']();
 window.projects=[{id:1,_supabaseId:'new'}];window.almSession=session();handlers['alm:authenticated']();
 await flush();release([{id:'stale'}]);await flush();
 assert.equal(window.projects[0].equipment[0]._almSupabaseId,'new');
 assert.equal(old.weeklyReports.length,0);
});
