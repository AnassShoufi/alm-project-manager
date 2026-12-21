import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import './alm-fx.js';
globalThis.window={addEventListener(){}};
const {mapToDb,mapFromDb}=await import('./supabase-operational-modules-bridge.mjs');
const {calculate}=globalThis.almFX;
test('Dollar receipts use individual exchange rates and round to kobo',()=>{
 assert.equal(calculate('NGN','USD','1000','1500').receiptAmount,1500000);
 assert.equal(calculate('NGN','USD','1000','1600').receiptAmount,1600000);
 assert.equal(calculate('NGN','USD','0.01','1500.5').receiptAmount,15.01);
});
test('Naira entry preserves cash and rounds contract credit once',()=>{
 const r=calculate('NGN','NGN','1000000','1500');
 assert.equal(r.paymentReceived,666.67);
 const saved=mapFromDb('payments',mapToDb('payments',r));
 for(const key in r)assert.equal(saved[key],r[key]);
});
test('USD paid directly clears exchange rate',()=>{
 assert.equal(calculate('USD','USD','55.33','1500').exchangeRate,null);
});
test('Invalid exchange rates and amounts rejected',()=>{
 for(const r of ['0','-1','','1.2345678','Infinity'])assert.throws(()=>calculate('NGN','USD','1',r));
 assert.throws(()=>calculate('NGN','USD','1.004','1400'));
});
test('Payment register uses USD credit, WHT and separate NGN subtotal',()=>{
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 const p={id:1,currency:'USD',contractValue:10000,payments:[{invoiceValue:2000,whtAmount:100}]};
 const elements={},getElementById=id=>elements[id]??={style:{}};
 const ctx={projects:[p],document:{getElementById},persist(){},escapeHTML:x=>x,almFX:{...globalThis.almFX,editor:(_,done)=>done(calculate('NGN','USD','1000','1500'))}};
 ctx.window=ctx;
 vm.runInNewContext(html.slice(html.indexOf('function getPaymentsProject'),html.indexOf('window.uploadPaymentInvoice =')),ctx);
 ctx.renderPaymentsSection(p);
 assert.match(elements.projectSectionContent.innerHTML,/Enter \/ edit payment/);
 ctx.editUsdReceipt(1,0);
 assert.equal(elements['payment-balance-0'].textContent,'900.00');
 assert.equal(elements['payments-total-balance'].textContent,'900.00');
 assert.match(elements.ngnTotal.textContent,/1,500,000.00/);
 p.currency=null;p.payments=[{}];ctx.renderPaymentsSection(p);
 assert.doesNotMatch(elements.projectSectionContent.innerHTML,/edit payment|ngnTotal/);
 assert.match(elements.projectSectionContent.innerHTML,/payment-received-0/);
});

test('Edit project lets administrators change currency and review only nonzero payments',async()=>{
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 const field={value:'NGN'},amount={value:'1500000'},area={rows:[],replaceChildren(){this.rows=[]},append(row){this.rows.push(row)}};
 const elements={contractCurrency:field,contractValue:amount,almRateReview:area};
 const ctx={almFX:globalThis.almFX,document:{getElementById:k=>elements[k],createTextNode:s=>s,createElement:()=>({style:{},validity:{valid:true},dataset:{},setAttribute(){},addEventListener(){},setCustomValidity(){},append(...c){this.children=c}})}};
 vm.runInNewContext(html.slice(html.indexOf('function showCurrencyReview'),html.indexOf('function openNewProject')),ctx);
 const project={_supabaseId:'project',payments:[]};
 const db=[{id:'zero',payment_number:'1'},{id:'paid',payment_number:'1',invoice_value:150000,wht_amount:1500,payment_received:120000}];
 ctx.window={almRuntime:{getRepository:()=>({listProject:async()=>db.map(r=>({...r}))})}};
 ctx.showCurrencyReview(project);
 field.value='USD';const pending=field.onchange();
 assert.throws(()=>ctx.currencyPlan(project),/Wait/);
 await pending;
 assert.equal(area.rows.length,1);assert.equal(amount.value,'');
 const [,,rate,result]=area.rows[0].children;
 rate.value='1500';rate.oninput();assert.match(result.textContent,/Invoice 100.00 · WHT 1.00 · Received 80.00/);
 project.payments=[{id:'unrelated'}];
 const plan=ctx.currencyPlan(project);
 assert.equal(plan.zero.rate,null);assert.equal(plan.paid.rate,'1500');assert.equal(plan.paid.received,120000);
 db.reverse();await field.onchange('retry');
 assert.equal(ctx.currencyPlan(project).paid.rate,'1500');
 field.value='NGN';await field.onchange();assert.equal(amount.value,'1500000');assert.equal(area.rows.length,0);
 assert.match(html,/currencyField.disabled=almIsProjectManager\(\);/);
});
