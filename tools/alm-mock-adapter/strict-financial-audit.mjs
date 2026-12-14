// Loss-aware financial audit for ALM backups. Offline only; blank money never becomes zero.
export function parseMoneyStrict(value, field, issues, context) {
  if (value === null || value === undefined || value === '') {
    issues.push({severity:'BLOCKER',context,field,source_value:value??null,reason:'Missing/blank financial value; zero cannot be inferred.'});
    return null;
  }
  let raw=value;
  if(typeof raw==='string'){
    raw=raw.trim();
    if(!/^-?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(raw)){
      issues.push({severity:'BLOCKER',context,field,source_value:value,reason:'Invalid numeric representation.'}); return null;
    }
    raw=raw.replace(/,/g,'');
  }
  const n=Number(raw);
  if(!Number.isFinite(n)){issues.push({severity:'BLOCKER',context,field,source_value:value,reason:'Non-finite numeric value.'});return null;}
  return n;
}
export function auditFinancialRecords(project){
 const issues=[];
 const payments=(project.payments||[]).map((p,i)=>({
  legacy_id:p.id==null?'payment-number-'+String(p.paymentNumber??p.paymentNo??i+1):String(p.id),
  payment_number:p.paymentNumber??p.paymentNo??null,
  payment_type:p.paymentType??p.type??null,
  invoice_value:parseMoneyStrict(p.invoiceValue,'invoiceValue',issues,'payment:'+(i+1)),
  wht_amount:parseMoneyStrict(p.whtAmount,'whtAmount',issues,'payment:'+(i+1)),
  payment_received:parseMoneyStrict(p.paymentReceived,'paymentReceived',issues,'payment:'+(i+1)),
  payment_date:p.paymentDate||null,
  source_snapshot:{...p,invoiceFileData:undefined}
 }));
 const variations=(project.variations||[]).map((v,i)=>({
  legacy_id:v.id==null?(v.variationNumber?'variation-number-'+v.variationNumber:'variation-index-'+i):String(v.id),
  variation_number:String(v.variationNumber??''),
  submitted_value:parseMoneyStrict(v.submittedValue,'submittedValue',issues,'variation:'+(v.variationNumber??i+1)),
  wht_amount:parseMoneyStrict(v.whtAmount,'whtAmount',issues,'variation:'+(v.variationNumber??i+1)),
  approved_value_source:v.approvedValue??null,
  payable_amount_source:v.payableAmount??null,
  payment_received_source:v.paymentReceived??null,
  stages:(v.paymentStages||[]).map((s,j)=>({
   legacy_stage_id:s.stageId??'stage-index-'+j,
   invoice_value:parseMoneyStrict(s.invoiceValue,'invoiceValue',issues,'variation:'+(v.variationNumber??i+1)+'/stage:'+(j+1)),
   wht_amount:parseMoneyStrict(s.whtAmount,'whtAmount',issues,'variation:'+(v.variationNumber??i+1)+'/stage:'+(j+1)),
   payment_received:parseMoneyStrict(s.paymentReceived??s.receivedValue,'paymentReceived',issues,'variation:'+(v.variationNumber??i+1)+'/stage:'+(j+1)),
   payable_amount_source:s.payableAmount??null,
   file_data_present:Boolean(s.fileData)
  }))
 }));
 return {payments,variations,issues,importable:issues.length===0};
}
