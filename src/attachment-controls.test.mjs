import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
function between(start,end){
 const i=html.indexOf(start),j=html.indexOf(end,i+1);
 assert.ok(i>=0&&j>i);
 return html.slice(i,j);
}
function setup(){
 const row={},stage={},variation={paymentStages:[stage]};
 const project={id:17,payments:[row],variations:[variation]};
 const calls=[],input={files:[new File(['%PDF-1.7'],'sample.pdf')],value:'sample.pdf'};
 const ctx=vm.createContext({
  projects:[project],currentProjectId:17,document:{getElementById:()=>null,createElement:()=>input},
  escapeHTML:String,variationEscape:String,parseVariationMoney:Number,
  formatVariationMoney:String,variationFinancialBadge:String,
  getVariationsProject:()=>project,alert:assert.fail,
  almSaveFinancialPdf:async (...args)=>calls.push(args)
 });
 ctx.window=ctx;
 vm.runInContext([
  between('function getPaymentsProject(', 'window.renderPaymentsSection ='),
  between('function buildPaymentRow(', 'window.updatePaymentField ='),
  between('window.uploadPaymentInvoice =','window.viewPaymentInvoice ='),
  between('function buildVariationPaymentStageRow(', 'function updateVariationStageSummaryInPlace('),
  between('window.uploadVariationStagePDF =','window.viewVariationStagePDF =')
 ].join('\n'),ctx);
 const change=async (markup,name)=>{
  const code=[...markup.matchAll(/onchange="([^"]+)"/g)].find(m=>m[1].includes(name))?.[1];
  assert.ok(code,'Missing '+name+' change handler');
  vm.runInContext('(function(){'+code+'})',ctx).call(input);
  await new Promise(resolve=>setImmediate(resolve));
 };
 return {ctx,project,row,variation,stage,calls,input,change};
}

test('first invoice upload passes the selected file from the rendered row and permits retry',async()=>{
 const {ctx,project,row,calls,input,change}=setup();
 await change(ctx.buildPaymentRow(project,0,row),'uploadPaymentInvoice');
 assert.deepEqual(calls,[[project,null,row,input.files[0]]]);
 assert.equal(input.value,'');
});
test('invoice replacement picker reaches the same save handler',async()=>{
 const {ctx,project,row,calls,input}=setup();
 input.click=()=>input.onchange();
 ctx.replacePaymentInvoice(17,0);
 assert.deepEqual(calls,[[project,null,row,input.files[0]]]);
});
for(const replace of [false,true])test('stage PDF picker, replace='+replace,async()=>{
 const {ctx,project,variation,stage,calls,input,change}=setup();
 if(replace)stage.fileId='existing';
 await change(ctx.buildVariationPaymentStageRow(project,0,0,stage),replace?'replaceVariationStagePDF':'uploadVariationStagePDF');
 assert.deepEqual(calls,[[project,variation,stage,input.files[0]]]);
 assert.equal(input.value,'');
});
