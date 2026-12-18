import test from 'node:test';
import assert from 'node:assert/strict';
import {todoToDb,todoFromDb,subcontractorToDb,workItemToDb,stageToDb} from './supabase-todos-subcontractors-bridge.mjs';

test('To-Do mapper preserves legacy identity and maps all editable fields',()=>{
 const row=todoToDb({id:'TODO-1',title:'Inspect',description:'Site',assignedTo:'PM',dueDate:'2026-12-20',status:'Pending',notes:'urgent'});
 assert.deepEqual(row,{legacy_id:'TODO-1',title:'Inspect',description:'Site',assigned_to:'PM',due_date:'2026-12-20',status:'Pending',notes:'urgent',completed_at:null});
 assert.equal(todoFromDb({id:'uuid',legacy_id:'TODO-1',title:'Inspect',assigned_to:'PM'}).id,'TODO-1');
});
test('Subcontractor mapper uses the live database column names',()=>{
 const row=subcontractorToDb({id:'SUB-1',name:'RCF',contractNo:'C-1',contactPerson:'A',contractAmount:1200});
 assert.equal(row.legacy_id,'SUB-1'); assert.equal(row.contract_no,'C-1'); assert.equal(row.contact_person,'A'); assert.equal(row.contract_amount,1200);
});
test('Work item and stage mappers preserve legacy IDs and quantities',()=>{
 assert.deepEqual(workItemToDb({id:'WI-1',name:'Piling',expectedQty:12,unit:'No',rate:100}),{legacy_id:'WI-1',name:'Piling',expected_qty:12,unit:'No',rate:100});
 const st=stageToDb({id:'ST-1',stageNo:2,stageDate:'2026-12-17',executedQty:4,paid:500,invoiceNo:'INV-1'});
 assert.equal(st.legacy_id,'ST-1'); assert.equal(st.stage_no,2); assert.equal(st.executed_qty,4); assert.equal(st.paid,500);
});
