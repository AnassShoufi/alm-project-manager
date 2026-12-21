// ALM operational modules bridge. Local UI remains the editing surface; Supabase is synchronized per project.
const TABLES = ["weekly_reports","equipment","manpower_records","payments","variations"];
const installed = new WeakSet();
const clean = value => value === "" || value === undefined ? null : value;
const num = value => { const n=Number(String(value ?? 0).replaceAll(',','')); return Number.isFinite(n)?n:0; };
const legacy = (row,key="id") => String(row?.[key] ?? row?.id ?? "");
function projectContext(projectId){
 const project=(window.projects||[]).find(p=>String(p.id)===String(projectId));
 const runtime=window.almRuntime, session=window.almSession;
 if(!project||!project._supabaseId||!runtime||!session?.profile?.is_active) return null;
 return {project,runtime,repo:runtime.getRepository(),pid:project._supabaseId};
}
function mapToDb(table,row){
 if(table==="weekly_reports") return {
  legacy_id:legacy(row),week_number:num(row.weekNumber),report_date:clean(row.reportDate)||row.startDate,
  start_date:row.startDate,end_date:row.endDate,project_manager:clean(row.projectManager),
  project_start_date:clean(row.projectStartDate),rain_stoppage_hours:num(row.rainStoppageHours),
  overall_weather:clean(row.overallWeather),weather:row.weather||{},work_progress:row.workProgress||[],
  manpower:row.manpower||[],equipment:row.equipment||[],materials:row.materials||[],
  site_issues:row.siteIssues||[],hse:row.hse||{},review_approval:row.reviewApproval||{},
  progress_photos:row.progressPhotos||[],status:row.status||"Draft"
 };
 if(table==="equipment") return {
  legacy_equipment_id:legacy(row),name:row.name||"Unnamed",type:clean(row.type),brand_model:clean(row.brandModel),
  ownership:clean(row.ownership),location:clean(row.location),status:clean(row.status),
  mobilization_date:clean(row.mobilizationDate),deployment_status:clean(row.deploymentStatus),
  demobilization_date:clean(row.demobilizationDate),notes:clean(row.notes)
 };
 if(table==="manpower_records") return {
  legacy_id:legacy(row),start_date:clean(row.startDate),end_date:clean(row.endDate),
  work_stage:clean(row.workStage),scope:clean(row.scope),manpower_type:row.type||"Direct",
  trade:clean(row.trade),company:clean(row.company),manpower:num(row.manpower),remarks:clean(row.remarks)
 };
 if(table==="payments") return {
  legacy_id:legacy(row),payment_number:clean(row.paymentNumber),payment_type:clean(row.paymentType),
  contractor:clean(row.contractor),invoice_value:num(row.invoiceValue),wht_amount:num(row.whtAmount),
  receipt_currency:clean(row.receiptCurrency),receipt_amount:clean(row.receiptAmount),exchange_rate:clean(row.exchangeRate),payment_received:num(row.paymentReceived),payment_date:clean(row.paymentDate),
  file_name:clean(row.fileName),file_type:clean(row.fileType),legacy_invoice_file_data:clean(row.fileData)
 };
 if(table==="variations") return {
  legacy_id:legacy(row),variation_number:row.variationNumber||"Unnumbered",
  variation_type:clean(row.variationType),description:clean(row.description),contractor:clean(row.contractor),
  submitted_value:num(row.submittedValue),wht_amount:num(row.whtAmount),status:row.status||"Draft"
 };
}
function mapFromDb(table,row){
 if(table==="weekly_reports") return {id:row.legacy_id,weekNumber:row.week_number,reportDate:row.report_date,
  startDate:row.start_date,endDate:row.end_date,projectManager:row.project_manager,projectStartDate:row.project_start_date,
  rainStoppageHours:row.rain_stoppage_hours,overallWeather:row.overall_weather,weather:row.weather||{},
  workProgress:row.work_progress||[],manpower:row.manpower||[],equipment:row.equipment||[],materials:row.materials||[],
  siteIssues:row.site_issues||[],hse:row.hse||{},reviewApproval:row.review_approval||{},progressPhotos:row.progress_photos||[],
  status:row.status,_almSupabaseId:row.id};
 if(table==="equipment") return {id:row.legacy_equipment_id,name:row.name,type:row.type,brandModel:row.brand_model,
  ownership:row.ownership,location:row.location,status:row.status,mobilizationDate:row.mobilization_date,
  deploymentStatus:row.deployment_status,demobilizationDate:row.demobilization_date,notes:row.notes,_almSupabaseId:row.id};
 if(table==="manpower_records") return {id:row.legacy_id,startDate:row.start_date,endDate:row.end_date,workStage:row.work_stage,
  scope:row.scope,type:row.manpower_type,trade:row.trade,company:row.company,manpower:row.manpower,remarks:row.remarks,_almSupabaseId:row.id};
 if(table==="payments") return {id:row.legacy_id,paymentNumber:row.payment_number,paymentType:row.payment_type,
  contractor:row.contractor,invoiceValue:row.invoice_value,whtAmount:row.wht_amount,receiptCurrency:row.receipt_currency,receiptAmount:row.receipt_amount,exchangeRate:row.exchange_rate,paymentReceived:row.payment_received,
  paymentDate:row.payment_date,fileName:row.file_name,fileType:row.file_type,fileData:row.legacy_invoice_file_data,_almSupabaseId:row.id};
 if(table==="variations") return {id:row.legacy_id,variationNumber:row.variation_number,variationType:row.variation_type,
  description:row.description,contractor:row.contractor,submittedValue:row.submitted_value,whtAmount:row.wht_amount,
  status:row.status,paymentStages:[],_almSupabaseId:row.id};
}
function localArray(project,table){
 const key={weekly_reports:"weeklyReports",equipment:"equipment",manpower_records:"manpowerRecords",payments:"payments",variations:"variations"}[table];
 if(!Array.isArray(project[key])) project[key]=[];
 return project[key];
}
const NUMERIC_FIELDS = new Set(["receipt_amount","exchange_rate","week_number","rain_stoppage_hours","manpower","invoice_value","wht_amount","payment_received","submitted_value"]);
function stableValue(value){
 if(Array.isArray(value)) return value.map(stableValue);
 if(value&&typeof value==="object"){
  return Object.fromEntries(Object.keys(value).sort().map(key=>[key,stableValue(value[key])]));
 }
 return value;
}
function sameDbValue(field,localValue,dbValue){
 if(NUMERIC_FIELDS.has(field)){
  const a=Number(localValue),b=Number(dbValue);
  return Number.isFinite(a)&&Number.isFinite(b)&&a===b;
 }
 return JSON.stringify(stableValue(localValue))===JSON.stringify(stableValue(dbValue));
}
export function changedDbFields(payload,existing){
 return Object.keys(payload).filter(key=>!sameDbValue(key,payload[key],existing?.[key]));
}
// USD receipts are committed and read back by the Apply payment actions.
function isolateReceipt(ctx,payload,existing){
 if(ctx.project.currency!=='USD')return;
 if(!existing&&(payload.payment_received||payload.receipt_amount||payload.receipt_currency||payload.exchange_rate))
   throw Error('Unsaved receipt: review the new payment before synchronizing.');
 for(const k of ['receipt_currency','receipt_amount','exchange_rate','payment_received'])delete payload[k];
 if(!existing)payload.payment_received=0;
}
async function syncRows(ctx,table,rows){
 const dbRows=await ctx.repo.listProject(table,ctx.pid);
 const key=table==="equipment"?"legacy_equipment_id":"legacy_id";
 const byLegacy=new Map(dbRows.filter(r=>r[key]!=null).map(r=>[String(r[key]),r]));
 for(const row of rows){
  if(!row.id) row.id=table.toUpperCase()+"-"+Date.now()+"-"+Math.random().toString(36).slice(2,8);
  const id=String(row.id),payload=mapToDb(table,row),existing=byLegacy.get(id);
  if(table==='payments')isolateReceipt(ctx,payload,existing);
  if(existing){
   if(table==='variations'&&row.paymentStages?.length){delete payload.submitted_value;delete payload.wht_amount}
   const changed=changedDbFields(payload,existing);
   if(changed.length){
    const patch=Object.fromEntries(changed.map(field=>[field,payload[field]]));
    await ctx.repo.updateProject(table,ctx.pid,existing.id,patch);
   }
   row._almSupabaseId=existing.id;
  }else{
   if(row._almSupabaseId) continue;
   const saved=await ctx.repo.insertProject(table,ctx.pid,payload);
   row._almSupabaseId=saved.id;
  }
 }
 // Never delete cloud rows merely because they are absent from a local snapshot.
}
async function syncStages(ctx,variation){
 const parent=await ctx.repo.listProject("variations",ctx.pid);
 const dbParent=parent.find(r=>String(r.legacy_id)===String(variation.id));
 if(!dbParent) return;
 const dbStages=await ctx.repo.listVariationPaymentStages(ctx.pid,dbParent.id);
 const stages=Array.isArray(variation.paymentStages)?variation.paymentStages:[];
 const stageKey=new Map(dbStages.filter(x=>x.legacy_stage_id!=null).map(x=>[String(x.legacy_stage_id),x]));
 const ids=new Set();
 for(const st of stages){
  if(!st.stageId) st.stageId="stage-"+Date.now()+"-"+Math.random().toString(36).slice(2,8);
  const id=String(st.stageId);ids.add(id);
  const payload={legacy_stage_id:id,invoice_value:num(st.invoiceValue),wht_amount:num(st.whtAmount),
   receipt_currency:clean(st.receiptCurrency),receipt_amount:clean(st.receiptAmount),exchange_rate:clean(st.exchangeRate),
   payment_received:num(st.paymentReceived??st.receivedValue),invoice_date:clean(st.invoiceDate),received_date:clean(st.receivedDate),
   file_id:clean(st.fileId),file_name:clean(st.fileName),file_type:clean(st.fileType)};
  const old=stageKey.get(id);
  if(!ctx.project.variations.includes(variation)||!variation.paymentStages.includes(st))continue;
  isolateReceipt(ctx,payload,old);
  if(old){
   if(st._almSupabaseId && old.id!==st._almSupabaseId)throw Error('Variation stage changed. Review the current record.');
   const changed=changedDbFields(payload,old);
   if(changed.length){
    const scope='stage:'+ctx.pid+':'+old.id;
    try{
     const saved=await ctx.repo.updateVariationPaymentStage(ctx.pid,dbParent.id,old.id,Object.fromEntries(changed.map(k=>[k,payload[k]])));
     if(saved?.id===old.id&&!changedDbFields(payload,saved).length)
       window.dispatchEvent(new CustomEvent('alm:sync-verified',{detail:{scope}}));
    }catch(error){throw Object.assign(new Error(error?.message||String(error)),{scope})}
   }
  }
  else if(!st._almSupabaseId) st._almSupabaseId=(await ctx.repo.createVariationPaymentStage(ctx.pid,dbParent.id,payload)).id;
 }
 // Intentionally preserve cloud stages missing from the local snapshot; explicit deletion is handled separately.
}
let syncChain=Promise.resolve();
// Serialize receipt updates behind any pending new-row insert or invoice edits.
window.almSaveReceipt=function(projectId,row,receipt){
 const work=syncChain.then(async()=>{
  const ctx=projectContext(projectId);
  if(!ctx||ctx.project.currency!=='USD'||!ctx.project.payments.includes(row))throw Error('Payment changed. Reopen the payment register.');
  if(!row._almSupabaseId)await syncRows(ctx,'payments',[row]);
  if(!row._almSupabaseId)throw Error('The payment row is not saved yet. Check your connection and retry.');
  const patch={payment_received:receipt.paymentReceived,receipt_amount:receipt.receiptAmount,receipt_currency:receipt.receiptCurrency,exchange_rate:receipt.exchangeRate};
  const saved=await ctx.repo.updateProject('payments',ctx.pid,row._almSupabaseId,patch);
  if(!saved||saved.id!==row._almSupabaseId||changedDbFields(patch,saved).length)throw Error('Could not verify the saved receipt. Refresh before retrying.');
  Object.assign(row,receipt);
  return saved;
 });
 syncChain=work.catch(()=>{});
 return work;
};
window.almSaveStageReceipt=function(pid,v,st,receipt){
 const work=syncChain.then(async()=>{
   const ctx=projectContext(pid);
   if(!ctx||ctx.project.currency!=='USD'||!ctx.project.variations.includes(v)||!v.paymentStages.includes(st))throw Error('Reopen this variation before saving.');
   if(!v._almSupabaseId)await syncRows(ctx,'variations',[v]);
   if(!st._almSupabaseId)await syncStages(ctx,v);
   if(!v._almSupabaseId||!st._almSupabaseId)throw Error('Stage is not yet saved. Check the connection.');
   const patch={payment_received:receipt.paymentReceived,receipt_amount:receipt.receiptAmount,receipt_currency:receipt.receiptCurrency,exchange_rate:receipt.exchangeRate};
   const saved=await ctx.repo.updateVariationPaymentStage(ctx.pid,v._almSupabaseId,st._almSupabaseId,patch);
   if(!saved||saved.id!==st._almSupabaseId||changedDbFields(patch,saved).length)throw Error('Unable to verify stage payment. Refresh before retrying.');
   Object.assign(st,receipt);
 });
 syncChain=work.catch(()=>{});
 return work;
};
let installing=false;
function queueSync(projectId,includePayments=false){
 syncChain=syncChain.then(async()=>{
  const ctx=projectContext(projectId);if(!ctx)return;
  for(const table of TABLES){
   if(table==='payments'&&!includePayments){
     const drafts=localArray(ctx.project,table).filter(row=>!row._almSupabaseId);
     if(drafts.length)await syncRows(ctx,table,drafts);
     continue;
   }
   const rows=localArray(ctx.project,table);
   await syncRows(ctx,table,rows);
   if(table==="variations") for(const variation of rows) await syncStages(ctx,variation);
  }
  try{window.persist?.();}catch(e){console.warn("Local backup after cloud sync failed",e);}
  window.dispatchEvent(new CustomEvent("alm:sync-success",{detail:{projectId:String(projectId),source:"operational-modules"}}));
 }).catch(error=>{
  console.error("ALM operational cloud sync failed:",error);
  window.dispatchEvent(new CustomEvent("alm:sync-error",{detail:{scope:error?.scope,message:error?.message||String(error)}}));
 });
 return syncChain;
}
async function hydrate(){
 const projects=window.projects||[];
 for(const project of projects){
  if(!project._supabaseId) continue;
  const ctx=projectContext(project.id);if(!ctx)continue;
  for(const table of TABLES){
   const dbRows=await ctx.repo.listProject(table,ctx.pid);
   const current=localArray(project,table);
   const localById=new Map(current.map(r=>[String(r.id),r]));
   const merged=dbRows.map(db=>({...((localById.get(String(db.legacy_id??db.legacy_equipment_id)))||{}),...mapFromDb(table,db)}));
   const cloudIds=new Set(dbRows.map(db=>String(db.legacy_id??db.legacy_equipment_id)));
   for(const row of current) if(!row._almSupabaseId && !cloudIds.has(String(row.id))) merged.push(row);
   const key={weekly_reports:"weeklyReports",equipment:"equipment",manpower_records:"manpowerRecords",payments:"payments",variations:"variations"}[table];
   project[key]=merged;
   if(table==="variations"){
    for(const variation of merged){
     const parent=dbRows.find(r=>String(r.legacy_id)===String(variation.id));
     if(!parent)continue;
     const stages=await ctx.repo.listVariationPaymentStages(ctx.pid,parent.id);
     const localStages=new Map((variation.paymentStages||[]).map(x=>[String(x.stageId),x]));
     variation.paymentStages=stages.map(st=>({...((localStages.get(String(st.legacy_stage_id)))||{}),
      _almSupabaseId:st.id,stageId:st.legacy_stage_id,invoiceValue:st.invoice_value,whtAmount:st.wht_amount,
      receiptCurrency:st.receipt_currency,receiptAmount:st.receipt_amount,exchangeRate:st.exchange_rate,paymentReceived:st.payment_received,invoiceDate:st.invoice_date,receivedDate:st.received_date,
      fileId:st.file_id,fileName:st.file_name,fileType:st.file_type}));
     for(const st of localStages.values()) if(!st._almSupabaseId && !stages.some(x=>String(x.legacy_stage_id)===String(st.stageId))) variation.paymentStages.push(st);
    }
   }
  }
 }
 try{window.persist?.();}catch(e){console.warn("Hydrated local backup failed",e);}
}
async function deleteCloudRow(projectId,table,legacyId){
 const ctx=projectContext(projectId);if(!ctx||!legacyId)return;
 const key=table==="equipment"?"legacy_equipment_id":"legacy_id";
 const rows=await ctx.repo.listProject(table,ctx.pid);
 const matches=rows.filter(r=>String(r[key])===String(legacyId));
 for(const row of matches) await ctx.repo.deleteProject(table,ctx.pid,row.id);
}
async function deleteCloudVariation(projectId,variation){
 const ctx=projectContext(projectId);if(!ctx||!variation?.id)return;
 const parents=await ctx.repo.listProject("variations",ctx.pid);
 const matches=parents.filter(r=>variation._almSupabaseId?r.id===variation._almSupabaseId:String(r.legacy_id)===String(variation.id));
 if(matches.length>1)throw Error('Ambiguous variation. No deletion performed.');
 // The variation_id foreign key deletes children atomically with their parent.
 if(matches.length)await ctx.repo.deleteProject("variations",ctx.pid,matches[0].id);
}
async function deleteCloudStage(projectId,variationId,stageId){
 const ctx=projectContext(projectId);if(!ctx||!variationId||!stageId)return;
 const parents=await ctx.repo.listProject("variations",ctx.pid);
 const parent=parents.find(r=>String(r.legacy_id)===String(variationId));
 if(!parent)return;
 const stages=await ctx.repo.listVariationPaymentStages(ctx.pid,parent.id);
 for(const stage of stages.filter(r=>String(r.legacy_stage_id)===String(stageId)))
  await ctx.repo.deleteVariationPaymentStage(ctx.pid,parent.id,stage.id);
}
function removedFromLocal(projectId,kind,id){
 const p=(window.projects||[]).find(x=>String(x.id)===String(projectId));if(!p)return false;
 const arrays={deleteEquipment:p.equipment,deleteWeeklyReport:p.weeklyReports,almDeleteManpower:p.manpowerRecords,deletePayment:p.payments,deleteVariation:p.variations};
 return !Array.isArray(arrays[kind])||!arrays[kind].some(r=>String(r.id)===String(id));
}
function stageRemovedFromLocal(projectId,variationId,stageId){
 const p=(window.projects||[]).find(x=>String(x.id)===String(projectId));if(!p)return false;
 const v=(p.variations||[]).find(x=>String(x.id)===String(variationId));if(!v)return true;
 return !(v.paymentStages||[]).some(x=>String(x.stageId)===String(stageId));
}
function wrap(name,projectArg=0){
 const original=window[name];if(typeof original!=="function"||original.__almCloudWrapped)return;
 const wrapped=function(...args){
  const pid=args[projectArg];
  const project=(window.projects||[]).find(p=>String(p.id)===String(pid));
  let deleted=null;
  if(project){
   if(name==="deleteEquipment") deleted=project.equipment?.[args[1]];
   if(name==="deleteWeeklyReport") deleted=project.weeklyReports?.[args[1]];
   if(name==="almDeleteManpower") deleted=project.manpowerRecords?.[args[1]];
   if(name==="deletePayment") deleted=project.payments?.[args[1]];
   if(name==="deleteVariation") deleted=project.variations?.[args[1]];
   if(name==="deleteVariationPaymentStage"){
    const v=project.variations?.[args[1]],st=v?.paymentStages?.[args[2]];
    if(v&&st) deleted={variationId:v.id,stageId:st.stageId};
   }
  }
  const finish=async value=>{
   if(deleted){
    // Do not race a pending PATCH or a new-row insert against DELETE.
    const removal=syncChain.then(async()=>{
    if(deleted&&name==="deleteVariationPaymentStage"&&stageRemovedFromLocal(pid,deleted.variationId,deleted.stageId))
     await deleteCloudStage(pid,deleted.variationId,deleted.stageId);
    else if(deleted&&removedFromLocal(pid,name,deleted.id)){
     if(name==="deleteVariation") await deleteCloudVariation(pid,deleted);
     else await deleteCloudRow(pid,name==="deleteEquipment"?"equipment":name==="deleteWeeklyReport"?"weekly_reports":name==="deletePayment"?"payments":"manpower_records",deleted.id);
    }
    });
    syncChain=removal.catch(error=>{
     console.error("ALM explicit cloud delete failed:",error);
     window.dispatchEvent(new CustomEvent("alm:sync-error",{detail:{message:name+' failed: '+(error?.message||String(error))}}));
    });
    await syncChain;
    return value;
   }
   if(pid!==undefined) await queueSync(pid,['addPaymentRow','updatePaymentField','updatePaymentAmount','deletePayment'].includes(name));
   return value;
  };
  const result=original.apply(this,args);
  if(pid===undefined)return result;
  if(result&&typeof result.then==="function") return result.then(finish);
  finish(result);
  return result;
 };
 wrapped.__almCloudWrapped=true;window[name]=wrapped;
}
function install(){
 if(!window.almSession||!window.almRuntime||installing)return;
 installing=true;
 if(!installed.has(window)){
  installed.add(window);
  [
   ["saveWeeklyReport",1],["deleteWeeklyReport",0],["saveEquipment",1],["deleteEquipment",0],
   ["almAddManpowerDeployment",0],["almUpdateManpowerField",0],["almDeleteManpower",0],
   ["addPaymentRow",0],["updatePaymentField",0],["updatePaymentAmount",0],["deletePayment",0],
   ["addVariationRow",0],["updateVariationField",0],["updateVariationAmount",0],
   ["addVariationPaymentStage",0],["updateVariationStageField",0],["updateVariationStageAmount",0],
   ["deleteVariationPaymentStage",0],["deleteVariation",0]
  ].forEach(([name,index])=>wrap(name,index));
 }
 hydrate().then(()=>{ for(const p of window.projects||[]) if(p._supabaseId) queueSync(p.id); })
  .catch(error=>{
   console.error("ALM operational module hydration failed:",error);
   window.dispatchEvent(new CustomEvent("alm:sync-error",{detail:{message:"Could not load project data from Supabase: "+(error?.message||String(error))}}));
  })
  .finally(()=>{installing=false;});
}
// Load only after the project master list has replaced the cached projects.
window.addEventListener("alm:projects-loaded",install);
if(window.almSession) install();


// Export pure field mappers for isolated schema-contract tests.
export { mapToDb, mapFromDb };
