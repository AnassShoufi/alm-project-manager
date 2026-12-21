import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import './alm-fx.js';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
function setup(){
 const v={variationNumber:'V-01',submittedValue:99,whtAmount:99,paymentStages:[
 {stageId:'a',invoiceValue:1000,whtAmount:20,paymentReceived:980},
 {stageId:'b',invoiceValue:2000,whtAmount:40,paymentReceived:1000}
 ]};
 const p={id:2,currency:'USD',variations:[v]};
 const cells={},ctx={projects:[p],document:{getElementById:id=>cells[id]??={style:{}}},persist(){},almFX:globalThis.almFX};
 ctx.window=ctx;
 vm.runInNewContext(html.slice(html.indexOf('function getPaymentsProject'),html.indexOf('window.uploadPaymentInvoice ='))+html.slice(html.indexOf('function getVariationsProject'),html.indexOf('window.deleteVariationPaymentStage =')),ctx);
 ctx.renderVariationsSection(p);return {p,v,ctx,cells};
}
test('stage sums drive register, detail cells, and balances during input',()=>{
 const {p,v,ctx,cells}=setup();
 assert.equal(v.submittedValue,3000);assert.equal(v.whtAmount,60);assert.equal(v.payableAmount,2940);
 assert.equal(v.paymentReceived,1980);
 const row=ctx.buildVariationRow(p,0,v);
 assert.match(row,/id="variation-stage-payable-0-1"/);
 assert.match(row,/id="variation-invoice-total-0" readonly/);
 assert.match(row,/editVariationReceipt/);
 ctx.updateVariationStageAmount(2,0,1,'invoiceValue','2,500.00');
 ctx.updateVariationStageAmount(2,0,1,'whtAmount','50');
 assert.equal(cells['variation-stage-payable-0-1'].innerText,'2,450.00');
 assert.equal(cells['variation-payable-0'].innerText,'3,430.00');
 assert.equal(cells['variation-invoice-total-0'].value,'3,500.00');
 assert.equal(cells['variation-wht-total-0'].value,'70.00');
 assert.equal(cells['variation-outstanding-0'].innerText,'1,450.00');
});
test('NGN stage keeps direct entry and removes FX controls',()=>{
 const {p,v,ctx}=setup();p.currency='NGN';
 assert.doesNotMatch(ctx.buildVariationRow(p,0,v),/editVariationReceipt/);
 ctx.updateVariationStageAmount(2,0,1,'paymentReceived','1,960.00');
 assert.equal(ctx.getVariationFinancialStatus(v),'Fully Paid');
});
test('per-stage rates give USD credit, no double counting',()=>{
 const {v,ctx}=setup();
 Object.assign(v.paymentStages[0],almFX.calculate('NGN','NGN','1470000','1500'));
 Object.assign(v.paymentStages[1],almFX.calculate('NGN','NGN','3136000','1600'));
 const totals=ctx.rollupVariation(v);
 assert.equal(totals.received,2940);assert.equal(totals.outstanding,0);
});
