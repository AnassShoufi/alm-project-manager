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
