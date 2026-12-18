import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {createAlmStorage} from './supabase-storage.mjs';

const events={},calls=[],project={id:1,_supabaseId:'p'};
const pdf=new File(['%PDF-1.7'],'invoice.pdf',{type:'application/pdf'});
let failure;
const db={
 payments:[{id:'pay',legacy_id:'1',storage_path:'old',file_name:'old.pdf'},{id:'other',legacy_id:'2'}],
 variations:[{id:'var',legacy_id:'3'}],
 equipment:[{id:'eq',legacy_equipment_id:'E1',name:'Crane'}]
};
const repo={
 async listProject(table){calls.push(table);return db[table]||[];},
 async listVariationPaymentStages(){return [{id:'stage',legacy_stage_id:'4',storage_path:'original'}];},
 async updateProject(...args){calls.push(args);if(failure==='commit')throw Error('conflict');},
 async updateVariationPaymentStage(...args){calls.push(args);}
};
const storage={
 async uploadProjectFile(opts){calls.push(['upload',opts]);if(failure==='upload')throw Error('offline');return {path:'new'};},
 async removeProjectFile(opts){calls.push(['remove',opts.storagePath]);},
 async downloadProjectFile(opts){calls.push(['download',opts.storagePath]);return {file:pdf};}
};
globalThis.window={
 addEventListener:(key,fn)=>events[key]=fn,dispatchEvent(){},projects:[project],
 updatePaymentField(id,index,key,value){project.payments[index][key]=value;},
 almRuntime:{getRepository:()=>repo,getStorage:()=>storage}
};
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const start=html.indexOf('window.updateEquipment =');
const inputs={equipmentId:'E2',equipmentName:'Crane',equipmentDemobilizationDate:'2026-12-19'};
vm.runInNewContext(html.slice(start,html.indexOf('\n};',start)+3),{
 window,projects:[project],document:{getElementById:id=>({value:inputs[id]||''})},
 saveBrowserCache(){},closeEquipmentModal(){},renderEquipmentSection(){},alert(){}
});
await import('./supabase-operational-modules-bridge.mjs');
window.almSession={profile:{is_active:true}};
events['alm:authenticated']();
const flush=()=>new Promise(resolve=>setImmediate(resolve));
await flush();
const [row]=project.payments,[variation]=project.variations,[stage]=variation.paymentStages;
test.beforeEach(()=>{calls.length=0;failure=null;});
test('restored invoice and stage use their stored paths',async()=>{
 for(const [v,r] of [[null,row],[variation,stage]])assert.equal(await window.almReadFinancialPdf(project,v,r),pdf);
 assert.deepEqual(calls,[['download','old'],['download','original']]);
});
for(const reason of ['upload','commit'])test(reason+' failure keeps previous invoice and does not delete any object',async()=>{
 failure=reason;
 await assert.rejects(window.almSaveFinancialPdf(project,null,row,pdf),/offline|conflict/);
 assert.equal(row._almStoragePath,'old');assert.equal(row.fileName,'old.pdf');
 assert.equal(calls.length,reason==='upload'?1:2);
});
test('replacement commits the new immutable path before cleanup',async()=>{
 await window.almSaveFinancialPdf(project,null,row,pdf);
 assert.equal(calls[0][1].versioned,true);
 assert.deepEqual(calls[1].slice(0,3),['payments','p','pay']);
 assert.equal(calls[1][3].storage_path,'new');
 assert.deepEqual(calls[2],['remove','old']);
});
test('stage attachment is linked to the correct variation and stage',async()=>{
 await window.almSaveFinancialPdf(project,variation,stage,pdf);
 assert.deepEqual(calls[1].slice(0,3),['p','var','stage']);
 assert.equal(calls[1][3].file_id,stage.fileId);
 assert.deepEqual(calls[2],['remove','original']);
});
test('unrelated record and fake PDF are rejected before upload',async()=>{
 await assert.rejects(window.almSaveFinancialPdf(project,null,{...row},pdf),/changed/);
 await assert.rejects(window.almSaveFinancialPdf(project,null,row,new File(['text'],'f.pdf')),/valid PDF/);
 assert.equal(calls.length,0);
});
test('payment edit leaves all other rows and attachment fields untouched',async()=>{
 project.payments[1].invoiceValue=234;
 window.updatePaymentField(1,0,'invoiceValue',100);await flush();
 assert.deepEqual(calls,['payments',['payments','p','pay',{invoice_value:100}]]);
});
test('real equipment form updates by UUID and saves withdrawal date',async()=>{
 window.updateEquipment({preventDefault(){}},1,0);await flush();
 assert.deepEqual(calls,['equipment',['equipment','p','eq',{legacy_equipment_id:'E2',demobilization_date:'2026-12-19'}]]);
});
test('duplicate equipment code is rejected before any mutation',async()=>{
 project.equipment.push({id:'E3'});inputs.equipmentId='E3';
 window.updateEquipment({preventDefault(){}},1,0);await flush();
 assert.equal(project.equipment[0].id,'E2');assert.equal(calls.length,0);
});
test('stored financial paths stay inside selected project, module and record',async()=>{
 const adapter=createAlmStorage({client:{storage:{from:()=>({download:async()=>({data:pdf})})}},getProfile:()=>({role:'project_manager',is_active:true,user_id:'u'})});
 for(const module of ['payments','variations']){
  const opts={projectId:'p',recordId:'r',module,storagePath:'projects/p/'+module+'/r/version/f.pdf'};
  assert.equal((await adapter.downloadProjectFile(opts)).file,pdf);
  await assert.rejects(adapter.downloadProjectFile({...opts,projectId:'other'}),/Invalid stored/);
  await assert.rejects(adapter.downloadProjectFile({...opts,recordId:'other'}),/Invalid stored/);
 }
});
test('equipment add and edit buttons submit to separate handlers with stable row identity',()=>{
 const form={},modal={style:{},querySelector:()=>form,addEventListener(){}},actions=[];
 const ui={saveEquipment:()=>actions.push('save'),updateEquipment:()=>actions.push('update')};
 const item={id:'eq',deploymentStatus:'Demobilized'},p={id:9,equipment:[item]};
 vm.runInNewContext(html.slice(html.indexOf('window.addEquipment ='),start),{
  window:ui,projects:[p],document:{getElementById:()=>null,createElement:()=>modal,body:{appendChild(){}}},
  escapeHTML:String,alert:()=>actions.push('blocked')
 });
 const event={preventDefault(){}};
 ui.addEquipment(9);assert.match(modal.innerHTML,/Save Equipment/);form.onsubmit(event);
 ui.editEquipment(9,0);assert.match(modal.innerHTML,/Update Equipment/);form.onsubmit(event);
 p.equipment[0]={id:'different'};form.onsubmit(event);
 assert.deepEqual(actions,['save','update','blocked']);
});
test('subcontractor edit action passes existing item to the shared form',()=>{
 const fragment=html.slice(html.indexOf('function renderSubcontractorWorkItemsHTML'),html.indexOf('window.addSubcontractorWorkItem ='));
 assert.match(fragment,/addSubcontractorWorkItem\(\s*'\$\{project.id\}',\s*'\$\{sub.id\}',\s*'\$\{item.id\}'/);
 assert.equal(html.split('window.closeSubcontractorWorkItemForm =').length,2);
});
