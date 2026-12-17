import test from 'node:test';import assert from 'node:assert/strict';
import {createAlmRepository} from './supabase-repository.mjs';
const admin={user_id:'683b4481-f0bf-4752-b3bf-a846c0d0617b',role:'super_admin',is_active:true};
const wael={user_id:'3146d9b3-9613-4a1a-bc39-b1d50774c0c9',role:'full_access',is_active:true};
function mockClient(data=[{id:'r1'}]){const calls=[];const client={from(table){calls.push(['from',table]);const q={select(v){calls.push(['select',v]);return q},eq(k,v){calls.push(['eq',k,v]);return q},order(k,o){calls.push(['order',k,o]);return q},limit(n){calls.push(['limit',n]);return q},insert(v){calls.push(['insert',v]);return q},update(v){calls.push(['update',v]);return q},delete(){calls.push(['delete']);return q},single(){calls.push(['single']);q.singleMode=true;return q},maybeSingle(){calls.push(['maybeSingle']);q.maybeSingleMode=true;return q},then(resolve){resolve({data:q.singleMode||q.maybeSingleMode?(Array.isArray(data)?(data[0]??null):data):data,error:null})}};return q}};return {client,calls}}
test('full access can read project-scoped operational records',async()=>{const m=mockClient();const r=createAlmRepository({client:m.client,getProfile:()=>wael});const rows=await r.listProject('equipment','project-uuid');assert.equal(rows[0].id,'r1');assert.ok(m.calls.some(x=>x[0]==='eq'&&x[1]==='project_id'&&x[2]==='project-uuid') )});
test('full access cannot delete project master',async()=>{const m=mockClient();const r=createAlmRepository({client:m.client,getProfile:()=>wael});await assert.rejects(()=>r.deleteProjectMaster('p1'),/Permission denied/);assert.equal(m.calls.length,0)});
test('Shadi cannot access tenders',async()=>{const m=mockClient();const r=createAlmRepository({client:m.client,getProfile:()=>({...wael,user_id:'0ef84f74-59d4-49d2-a4cb-8f1971ae609c'})});await assert.rejects(()=>r.listTenders(),/Permission denied/);assert.equal(m.calls.length,0)});
test('repository prevents cross-project payloads and immutable key patches',async()=>{const m=mockClient();const r=createAlmRepository({client:m.client,getProfile:()=>wael});await assert.rejects(()=>r.insertProject('equipment','p1',{project_id:'p2',name:'X'}),/does not match/);await assert.rejects(()=>r.updateProject('equipment','p1','r1',{project_id:'p2'}),/must not change/);assert.equal(m.calls.length,0)});
test('Anass can list and create tenders but edit/delete are not exposed',async()=>{const m=mockClient();const r=createAlmRepository({client:m.client,getProfile:()=>admin});assert.equal((await r.listTenders()).length,1);assert.equal(typeof r.updateTender,'undefined');assert.equal(typeof r.deleteTender,'undefined')});

test('nested subcontractor work items are always resolved through a project-owned parent',async()=>{const m=mockClient();const r=createAlmRepository({client:m.client,getProfile:()=>wael});await r.listSubcontractorWorkItems('project-uuid','sub-uuid');assert.ok(m.calls.some(x=>x[0]==='from'&&x[1]==='subcontractors'));assert.ok(m.calls.some(x=>x[0]==='eq'&&x[1]==='project_id'&&x[2]==='project-uuid'));assert.ok(m.calls.some(x=>x[0]==='from'&&x[1]==='subcontractor_work_items'));assert.ok(m.calls.some(x=>x[0]==='eq'&&x[1]==='subcontractor_id'&&x[2]==='sub-uuid'))});
test('nested variation stages are parent-scoped and no parent id can be overridden',async()=>{const m=mockClient();const r=createAlmRepository({client:m.client,getProfile:()=>wael});await r.listVariationPaymentStages('project-uuid','variation-uuid');assert.ok(m.calls.some(x=>x[0]==='eq'&&x[1]==='project_id'&&x[2]==='project-uuid'));assert.ok(m.calls.some(x=>x[0]==='eq'&&x[1]==='variation_id'&&x[2]==='variation-uuid'))});

test('subcontractor work-item edits and deletes remain scoped to the verified parent',async()=>{
 const m=mockClient();const r=createAlmRepository({client:m.client,getProfile:()=>wael});
 await r.updateSubcontractorWorkItem('project-uuid','sub-uuid','item-uuid',{name:'Piling'});
 assert.ok(m.calls.some(x=>x[0]==='from'&&x[1]==='subcontractors'));
 assert.ok(m.calls.some(x=>x[0]==='from'&&x[1]==='subcontractor_work_items'));
 assert.ok(m.calls.some(x=>x[0]==='eq'&&x[1]==='subcontractor_id'&&x[2]==='sub-uuid'));
 await r.deleteSubcontractorWorkItem('project-uuid','sub-uuid','item-uuid');
 assert.ok(m.calls.some(x=>x[0]==='delete'));
});
test('subcontractor stage edits and deletes verify project ownership through work item',async()=>{
 const m=mockClient([{id:'work-1',subcontractor_id:'sub-1'}]);const r=createAlmRepository({client:m.client,getProfile:()=>wael});
 await r.updateSubcontractorStage('project-uuid','work-1','stage-1',{paid:100});
 assert.ok(m.calls.some(x=>x[0]==='from'&&x[1]==='subcontractors'));
 assert.ok(m.calls.some(x=>x[0]==='from'&&x[1]==='subcontractor_progress_stages'));
 assert.ok(m.calls.some(x=>x[0]==='eq'&&x[1]==='work_item_id'&&x[2]==='work-1'));
 await r.deleteSubcontractorStage('project-uuid','work-1','stage-1');
 assert.ok(m.calls.some(x=>x[0]==='delete'));
});
test('nested subcontractor methods reject immutable parent changes',async()=>{
 const m=mockClient();const r=createAlmRepository({client:m.client,getProfile:()=>wael});
 await assert.rejects(()=>r.updateSubcontractorWorkItem('project-uuid','sub-uuid','item-uuid',{subcontractor_id:'other'}),/immutable patch/);
 await assert.rejects(()=>r.updateSubcontractorStage('project-uuid','work-uuid','stage-uuid',{work_item_id:'other'}),/immutable patch/);
});
