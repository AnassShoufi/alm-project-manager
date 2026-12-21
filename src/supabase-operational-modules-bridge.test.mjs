import test from 'node:test';
import assert from 'node:assert/strict';

// The bridge registers browser events at module load; keep this test isolated from the DOM.
globalThis.window = { addEventListener(){}, projects:[] };
const {mapToDb,mapFromDb,changedDbFields} = await import('./supabase-operational-modules-bridge.mjs');

test('weekly report maps every required JSON field and dates',()=>{
 const row=mapToDb('weekly_reports',{id:'wr-1',weekNumber:4,startDate:'2026-12-01',endDate:'2026-12-07'});
 assert.equal(row.legacy_id,'wr-1');assert.equal(row.week_number,4);
 assert.equal(row.report_date,'2026-12-01');assert.equal(row.start_date,'2026-12-01');
 for(const k of ['weather','work_progress','manpower','equipment','materials','site_issues','hse','review_approval','progress_photos']) assert.ok(k in row);
});
test('equipment mapping matches existing column names without computed fields',()=>{
 const row=mapToDb('equipment',{id:'eq-1',name:'Crane',brandModel:'X',mobilizationDate:'2026-01-01'});
 assert.deepEqual(Object.keys(row),['legacy_equipment_id','name','type','brand_model','ownership','location','status','mobilization_date','deployment_status','demobilization_date','notes']);
 assert.equal(row.legacy_equipment_id,'eq-1');assert.equal(row.brand_model,'X');
});
test('manpower mapping supplies non-null defaults and preserves numeric quantity',()=>{
 const row=mapToDb('manpower_records',{id:'mp-1',manpower:'12'});
 assert.equal(row.legacy_id,'mp-1');assert.equal(row.manpower_type,'Direct');assert.equal(row.manpower,12);
});
test('payment mapping omits generated payable and balance columns',()=>{
 const row=mapToDb('payments',{id:'pay-1',invoiceValue:'1000',whtAmount:'50',paymentReceived:'200'});
 assert.equal(row.invoice_value,1000);assert.equal(row.wht_amount,50);assert.equal(row.payment_received,200);
 assert.ok(!('payable_amount' in row));assert.ok(!('balance' in row));assert.ok(!('payment_status' in row));
});
test('variation mapping supplies required fields and omits generated payable amount',()=>{
 const row=mapToDb('variations',{id:'var-1',submittedValue:'2500',whtAmount:'125'});
 assert.equal(row.legacy_id,'var-1');assert.equal(row.variation_number,'Unnumbered');assert.equal(row.status,'Draft');
 assert.equal(row.submitted_value,2500);assert.ok(!('payable_amount' in row));
});
test('database hydration maps equipment and payment rows back to UI fields',()=>{
 const equipment=mapFromDb('equipment',{id:'uuid-e',legacy_equipment_id:'eq-2',name:'Pump',brand_model:'P1'});
 assert.equal(equipment.id,'eq-2');assert.equal(equipment._almSupabaseId,'uuid-e');assert.equal(equipment.brandModel,'P1');
 const payment=mapFromDb('payments',{id:'uuid-p',legacy_id:'pay-2',invoice_value:500,wht_amount:25,payment_received:100});
 assert.equal(payment.id,'pay-2');assert.equal(payment.invoiceValue,500);assert.equal(payment.whtAmount,25);
});

test('sync comparison ignores unchanged values and JSON key ordering',()=>{
 const payload={invoice_value:1000,wht_amount:50,weather:{rain:0,sun:1},status:'Draft'};
 const existing={invoice_value:'1000.00',wht_amount:50,weather:{sun:1,rain:0},status:'Draft'};
 assert.deepEqual(changedDbFields(payload,existing),[]);
});
test('sync comparison returns only genuinely changed columns',()=>{
 const payload={invoice_value:1200,wht_amount:50,status:'Submitted'};
 const existing={invoice_value:'1000.00',wht_amount:50,status:'Draft'};
 assert.deepEqual(changedDbFields(payload,existing),['invoice_value','status']);
});

test('Two rapid variation deletes wait for a pending stage update and use parent cascade',async()=>{
 const prior=globalThis.window;
 const calls=[],errors=[],p={id:1,_supabaseId:'project'};
 const start=Promise.withResolvers(),resume=Promise.withResolvers(),ready=Promise.withResolvers();
 const parents=['A','B'].map(id=>({id,...mapToDb('variations',{id})}));
 const stage={id:'child',receipt_currency:null,receipt_amount:null,exchange_rate:null,legacy_stage_id:'s',invoice_value:0,wht_amount:0,payment_received:0,invoice_date:null,received_date:null,file_id:null,file_name:null,file_type:null};
 const repo={
  listProject:async table=>table==='variations'?parents:[],
  listVariationPaymentStages:async(pid,id)=>id==='A'?[stage]:[],
  updateVariationPaymentStage:async(pid,id,sid,patch)=>{
    calls.push('patch');start.resolve(patch);await resume.promise;calls.push('saved');
  },
  deleteProject:async(table,pid,id)=>{calls.push('delete '+id);parents.splice(parents.findIndex(x=>x.id===id),1)}
 };
 globalThis.window={projects:[p],almRuntime:{getRepository:()=>repo},almSession:{profile:{is_active:true}},
  addEventListener(){},dispatchEvent(e){if(e.type==='alm:sync-error')errors.push(e.detail);else ready.resolve()},
  updateVariationStageAmount(){p.variations[0].paymentStages[0].invoiceValue=10},
  async deleteVariation(pid,index){p.variations.splice(index,1)}
 };
 try{
  await import('./supabase-operational-modules-bridge.mjs?race');
  await ready.promise;
  assert.deepEqual(calls,[]);
  window.updateVariationStageAmount(1);
  const patch=await start.promise;
  const a=window.deleteVariation(1,0),b=window.deleteVariation(1,0);
  await new Promise(r=>setImmediate(r));
  assert.deepEqual(calls,['patch']);assert.deepEqual(patch,{invoice_value:10});
  resume.resolve();await Promise.all([a,b]);
  assert.deepEqual(calls,['patch','saved','delete A','delete B']);assert.deepEqual(errors,[]);
 }finally{resume.resolve();globalThis.window=prior}
});

test('USD background edits never replay stale payment or stage receipts',async()=>{
 const prior=globalThis.window;
 const p={id:1,currency:'USD',_supabaseId:'project'},patches=[],errors=[];
 const ready=Promise.withResolvers(),synced=Promise.withResolvers();
 const cash={receipt_currency:'NGN',receipt_amount:150000,exchange_rate:1500,payment_received:100};
 const records={payments:[{...mapToDb('payments',{id:'p'}),id:'receipt',...cash}],variations:[{...mapToDb('variations',{id:'v'}),id:'variation'}]};
 const stage={...cash,id:'child',legacy_stage_id:'s',invoice_value:120,wht_amount:0,invoice_date:null,received_date:null,file_id:null,file_name:null,file_type:null};
 const repo={listProject:async table=>records[table]||[],listVariationPaymentStages:async()=>[stage],
 updateVariationPaymentStage:async(pid,id,sid,patch)=>{patches.push(patch);return {...stage,...patch}},
 updateProject:async(table,pid,id,patch)=>patches.push(patch)};
 let loaded=false;
 globalThis.window={projects:[p],almSession:{profile:{is_active:true}},almRuntime:{getRepository:()=>repo},
 addEventListener(){},dispatchEvent(e){if(e.type==='alm:sync-error')errors.push(e.detail);
 if(e.type==='alm:sync-success'||errors.length)(loaded?synced:ready).resolve()},
 updatePaymentField(){
 for(const row of [p.payments[0],p.variations[0].paymentStages[0]])Object.assign(row,{invoiceValue:130,paymentReceived:42,receiptAmount:null,exchangeRate:null,receiptCurrency:null});
 }};
 try{
  await import('./supabase-operational-modules-bridge.mjs?receipt-isolation');
  await ready.promise;loaded=true;
  window.updatePaymentField(1);await synced.promise;
  assert.deepEqual(errors,[]);assert.deepEqual(patches,[{invoice_value:130},{invoice_value:130}]);
 }finally{globalThis.window=prior}
});
