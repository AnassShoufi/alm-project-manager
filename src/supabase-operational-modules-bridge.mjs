import {createRecovery} from './alm-recovery.mjs';
import {commitUpload} from './attachment-commit.mjs';
// ALM operational modules bridge. Local UI remains the editing surface; Supabase is synchronized per project.
const TABLES = ["weekly_reports","equipment","manpower_records","payments","variations"];
const installed = new WeakSet();
const clean = value => value === "" || value === undefined ? null : value;
const num = value => { const n=Number(value ?? 0); return Number.isFinite(n)?n:0; };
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
  payment_received:num(row.paymentReceived),payment_date:clean(row.paymentDate),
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
  contractor:row.contractor,invoiceValue:row.invoice_value,whtAmount:row.wht_amount,paymentReceived:row.payment_received,
  paymentDate:row.payment_date,_almStoragePath:row.storage_path||null,fileName:row.file_name,fileType:row.file_type,fileData:row.legacy_invoice_file_data,_almSupabaseId:row.id};
 if(table==="variations") return {id:row.legacy_id,variationNumber:row.variation_number,variationType:row.variation_type,
  description:row.description,contractor:row.contractor,submittedValue:row.submitted_value,whtAmount:row.wht_amount,
  status:row.status,paymentStages:[],_almSupabaseId:row.id};
}
function localArray(project,table){
 const key={weekly_reports:"weeklyReports",equipment:"equipment",manpower_records:"manpowerRecords",payments:"payments",variations:"variations"}[table];
 if(!Array.isArray(project[key])) project[key]=[];
 return project[key];
}
const NUMERIC_FIELDS = new Set(["week_number","rain_stoppage_hours","manpower","invoice_value","wht_amount","payment_received","submitted_value"]);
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
function editedFields(payload,existing,prior){
 return changedDbFields(payload,existing).filter(key=>!prior||!sameDbValue(key,payload[key],prior[key]));
}
async function syncRows(ctx,table,rows,before,checkedRows){
 const dbRows=checkedRows??await ctx.repo.listProject(table,ctx.pid);
 const key=table==="equipment"?"legacy_equipment_id":"legacy_id";
 const byLegacy=new Map(dbRows.filter(r=>r[key]!=null).map(r=>[String(r[key]),r]));
 for(const row of rows){
  if(!row.id) row.id=table.toUpperCase()+"-"+Date.now()+"-"+Math.random().toString(36).slice(2,8);
  const id=String(row.id),payload=mapToDb(table,row),existing=row._almSupabaseId
    ? dbRows.find(r=>r.id===row._almSupabaseId) : byLegacy.get(id);
  if(table==="equipment" && byLegacy.has(id) && byLegacy.get(id).id!==row._almSupabaseId)
   throw Error("Equipment ID already exists. Refresh and check the equipment list.");
  if(existing){
   if(table==="payments"){
    delete payload.file_name; delete payload.file_type; delete payload.legacy_invoice_file_data;
   }
   const prior=before?.get(row);
   const changed=editedFields(payload,existing,prior?mapToDb(table,JSON.parse(prior)):null);
   if(changed.length){
    const patch=Object.fromEntries(changed.map(field=>[field,payload[field]]));
    await ctx.repo.updateProject(table,ctx.pid,existing.id,patch);
   }
   row._almSupabaseId=existing.id;
  }else{
   if(row._almSupabaseId) throw Error("Record no longer available. Refresh before editing.");
   const saved=await ctx.repo.insertProject(table,ctx.pid,payload);
   row._almSupabaseId=saved.id;
  }
 }
 // Never delete cloud rows merely because they are absent from a local snapshot.
}
function stageFields(st){
 return {legacy_stage_id:String(st.stageId),invoice_value:num(st.invoiceValue),wht_amount:num(st.whtAmount),
  payment_received:num(st.paymentReceived??st.receivedValue),invoice_date:clean(st.invoiceDate),received_date:clean(st.receivedDate),
  file_id:clean(st.fileId),file_name:clean(st.fileName),file_type:clean(st.fileType)};
}
async function syncStages(ctx,variation,selected,stageBefore,checkedStages){
 if(selected&&!selected.length)return;
 const dbParent={id:variation._almSupabaseId};
 if(!dbParent.id)throw Error("Save the variation first.");
 const dbStages=checkedStages??await ctx.repo.listVariationPaymentStages(ctx.pid,dbParent.id);
 const stages=Array.isArray(variation.paymentStages)?variation.paymentStages:[];
 const stageKey=new Map(dbStages.filter(x=>x.legacy_stage_id!=null).map(x=>[String(x.legacy_stage_id),x]));

 for(const st of stages){
  if(selected&&!selected.includes(st))continue;
  if(!st.stageId) st.stageId="stage-"+Date.now()+"-"+Math.random().toString(36).slice(2,8);
  const id=String(st.stageId);
  const payload=stageFields(st);
  const old=st._almSupabaseId?dbStages.find(r=>r.id===st._almSupabaseId):stageKey.get(id);
  if(old){
   delete payload.file_id; delete payload.file_name; delete payload.file_type;
   const prior=stageBefore?.get(st);
   const changed=editedFields(payload,old,prior?stageFields(JSON.parse(prior)):null);
   if(changed.length)await ctx.repo.updateVariationPaymentStage(ctx.pid,dbParent.id,old.id,
    Object.fromEntries(changed.map(k=>[k,payload[k]])));
   st._almSupabaseId=old.id;
  }else{
   if(st._almSupabaseId)throw Error("Payment stage no longer available.");
   st._almSupabaseId=(await ctx.repo.createVariationPaymentStage(ctx.pid,dbParent.id,payload)).id;
  }
 }
 // Intentionally preserve cloud stages missing from the local snapshot; explicit deletion is handled separately.
}
let syncChain=Promise.resolve();
let loadToken;
function financialContext(project,variation,row,session){
 const ctx=projectContext(project.id);
 if(!ctx||ctx.project!==project||session!==window.almSession||
    !(variation?project.variations.includes(variation)&&variation.paymentStages.includes(row):project.payments.includes(row)))
  throw Error("The account or selected record changed. Reopen the project.");
 return ctx;
}
async function readPdf(project,variation,row){
 const session=window.almSession,ctx=financialContext(project,variation,row,session);
 const storagePath=row._almStoragePath;
 if(!storagePath)throw Error("No saved PDF.");
 const {file}=await ctx.runtime.getStorage().downloadProjectFile({
  projectId:ctx.pid,module:variation?"variations":"payments",recordId:row._almSupabaseId,storagePath
 });
 financialContext(project,variation,row,session);
 return file;
}
function savePdf(project,variation,row,file){
 const session=window.almSession;
 const task=syncChain.then(async()=>{
  if(!file?.size || await file.slice(0,5).text()!=="%PDF-")throw Error("Select a valid PDF.");
  const ctx=financialContext(project,variation,row,session);
  const module=variation?"variations":"payments";
  if(!row._almSupabaseId){
   await syncRows(ctx,module,[variation||row]);
   if(variation)await syncStages(ctx,variation,[row]);
  }
  financialContext(project,variation,row,session);
  const storage=ctx.runtime.getStorage(),old=row._almStoragePath;
  const target={projectId:ctx.pid,module,recordId:row._almSupabaseId};
  const {path}=await storage.uploadProjectFile({...target,file,contentType:"application/pdf",versioned:true});
  financialContext(project,variation,row,session);
  const patch={storage_path:path,file_name:file.name,file_type:"application/pdf"};
  // A lost response may mean the database committed. Never remove the new object on an ambiguous failure.
  if(variation){
   patch.file_id=crypto.randomUUID();
   await commitUpload(storage,target,path,()=>ctx.repo.updateVariationPaymentStage(ctx.pid,variation._almSupabaseId,target.recordId,patch));
   row.fileId=patch.file_id;
  }else{
   await commitUpload(storage,target,path,()=>ctx.repo.updateProject(module,ctx.pid,target.recordId,{...patch,legacy_invoice_file_data:null}));
   row.fileData=null; row.invoiceFileData=null;
  }
  Object.assign(row,{_almStoragePath:path,fileName:file.name,fileType:patch.file_type});
  financialContext(project,variation,row,session);
  try{window.saveBrowserCache?.();}catch(e){console.warn("PDF saved, local cache unavailable",e);}
  if(old&&old!==path){
   try{await storage.removeProjectFile({...target,storagePath:old});}
   catch(e){console.warn("Previous PDF retained in storage",e);}
  }
 });
 syncChain=task.catch(()=>{});
 return task;
}
const recovery=createRecovery({tables:TABLES,retry(project,draft,valid){
 const task=syncChain.then(async()=>{
  const {row,table,baseline}=draft,ctx=projectContext(project.id);
  if(ctx?.project!==project||!valid())throw Error("Project access changed.");
  const remote=await ctx.repo.listProject(table,ctx.pid);
  const key=table==="equipment"?"legacy_equipment_id":"legacy_id";
  const existing=remote.find(r=>row._almSupabaseId?r.id===row._almSupabaseId:String(r[key])===String(row.id));
  const conflict=()=>{throw Error("Cloud data changed. Compare this draft with the current record before making a new edit.");};
  function check(current,prior,desired){
   for(const k of Object.keys(desired)){
    if(["file_name","file_type","file_id","legacy_invoice_file_data"].includes(k))continue;
    if(!sameDbValue(k,current[k],desired[k])&&(!prior||!sameDbValue(k,current[k],prior[k])))conflict();
   }
  }
  if(!existing&&row._almSupabaseId)conflict();
  if(existing){
   check(mapToDb(table,mapFromDb(table,existing)),baseline&&mapToDb(table,baseline),mapToDb(table,row));
   row._almSupabaseId=existing.id;
  }
  const previous=new Map(),stages=[];
  let cloud;
  if(table==="variations"){
   cloud=existing?await ctx.repo.listVariationPaymentStages(ctx.pid,existing.id):[];
   for(const stage of row.paymentStages||[]){
    const old=baseline?.paymentStages?.find(s=>s.stageId===stage.stageId);
    if(old&&JSON.stringify(stageFields(old))===JSON.stringify(stageFields(stage)))continue;
    const match=cloud.find(s=>stage._almSupabaseId?s.id===stage._almSupabaseId:String(s.legacy_stage_id)===String(stage.stageId));
    if(!match&&stage._almSupabaseId)conflict();
    if(match){check(match,old&&stageFields(old),stageFields(stage));stage._almSupabaseId=match.id;}
    if(old)previous.set(stage,JSON.stringify(old));
    stages.push(stage);
   }
  }
  if(!valid())throw Error("Account or draft changed.");
  const before=new Map();
  if(baseline)before.set(row,JSON.stringify(baseline));
  await syncRows(ctx,table,[row],before,remote);
  if(table==="variations"&&valid())await syncStages(ctx,row,stages,previous,cloud);
  if(!valid())return;
  const rows=localArray(project,table);
  const local=rows.find(r=>r._almSupabaseId?r._almSupabaseId===row._almSupabaseId:String(r.id)===String(row.id));
  if(local){
   const copy={...row};
   for(const k of ['_almStoragePath','fileName','fileType','fileData','invoiceFileData'])delete copy[k];
   if(table==="variations")delete copy.paymentStages;
   Object.assign(local,copy);
  }else rows.push(row);
  window.saveBrowserCache?.();
 });
 syncChain=task.catch(()=>{});
 return task;
}});

function queueSync(project,table,changed,session,stages,before,stageBefore){
 const projectId=project.id;
 const drafts=[];
 if(session!==window.almSession)return;
 for(const row of changed){
  if(!row.id)row.id=table.toUpperCase()+"-"+crypto.randomUUID();
  if(table==="variations")for(const st of row.paymentStages||[])if(!st.stageId)st.stageId="stage-"+crypto.randomUUID();
  try{
   const prior=before.get(row)||[...before.entries()].find(([old])=>row._almSupabaseId&&old._almSupabaseId===row._almSupabaseId)?.[1];
   const draft=recovery.stage(project,table,row,prior);
   if(draft){
    drafts.push(draft);
    if(draft.existing&&draft.baseline){
     before.set(row,JSON.stringify(draft.baseline));
     for(const stage of row.paymentStages||[]){
      const old=draft.baseline.paymentStages?.find(s=>s.stageId===stage.stageId);
      if(old&&JSON.stringify(stageFields(old))===JSON.stringify(stageFields(stage)))continue;
      if(stages&&!stages.includes(stage))stages.push(stage);
      if(old)stageBefore?.set(stage,JSON.stringify(old));
     }
    }
   }
  }catch(error){
   window.dispatchEvent(new CustomEvent("alm:sync-error",{detail:{message:"Local recovery storage unavailable. Keep this tab open until cloud saving is confirmed."}}));
  }
 }
 syncChain=syncChain.then(async()=>{
  const ctx=projectContext(projectId);
  if(ctx?.project!==project||session!==window.almSession)throw Error("Session or project changed before save.");
  if(globalThis.navigator?.onLine===false)throw Error("Offline. Reconnect and review pending drafts.");
  const rows=changed.filter(r=>localArray(project,table).includes(r));
  if(rows.length!==changed.length)throw Error("Project data reloaded before save. Review pending drafts.");
  if(rows.length){
   await syncRows(ctx,table,rows,before);
   if(table==="variations") for(const variation of rows)await syncStages(ctx,variation,stages,stageBefore);
  }
  if(session!==window.almSession)return;
  for(const draft of drafts)recovery.clear(draft);
  if(drafts.some(d=>d.existing))recovery.show();
  try{window.saveBrowserCache?.();}catch(e){console.warn("Local backup after cloud sync failed",e);}
  window.dispatchEvent(new CustomEvent("alm:sync-success",{detail:{projectId:String(projectId),source:"operational-modules"}}));
 }).catch(error=>{
  if(session!==window.almSession)return;
  const visible=recovery.show(error?.message||String(error));
  console.error("ALM operational cloud sync failed:",error);
  if(!visible||drafts.length!==changed.length)window.dispatchEvent(new CustomEvent("alm:sync-error",{detail:{message:error?.message||String(error)}}));
 });
 return syncChain;
}
async function hydrate(token){
 const currentLoad=()=>token===loadToken && token.session===window.almSession && token.projects===window.projects;
 const projects=window.projects||[];
 for(const project of projects){
  if(!project._supabaseId) continue;
  const ctx=projectContext(project.id);if(!ctx)continue;
  for(const table of TABLES){
   const dbRows=await ctx.repo.listProject(table,ctx.pid);
   if(!currentLoad())return;
   const current=localArray(project,table);
   const localById=new Map(current.map(r=>[String(r.id),r]));
   const merged=dbRows.map(db=>{
    const local=localById.get(String(db.legacy_id??db.legacy_equipment_id));
    const row={...local,...mapFromDb(table,db)};
    if(table==="variations")row.paymentStages=local?.paymentStages||[];
    return row;
   });
   const cloudIds=new Set(dbRows.map(db=>String(db.legacy_id??db.legacy_equipment_id)));
   for(const row of current) if(!row._almSupabaseId && !cloudIds.has(String(row.id))) merged.push(row);
   const key={weekly_reports:"weeklyReports",equipment:"equipment",manpower_records:"manpowerRecords",payments:"payments",variations:"variations"}[table];
   project[key]=merged;
   if(table==="variations"){
    for(const variation of merged){
     const parent=dbRows.find(r=>String(r.legacy_id)===String(variation.id));
     if(!parent)continue;
     const stages=await ctx.repo.listVariationPaymentStages(ctx.pid,parent.id);
     if(!currentLoad())return;
     const localStages=new Map((variation.paymentStages||[]).map(x=>[String(x.stageId),x]));
     variation.paymentStages=stages.map(st=>({...((localStages.get(String(st.legacy_stage_id)))||{}),
      _almSupabaseId:st.id,stageId:st.legacy_stage_id,invoiceValue:st.invoice_value,whtAmount:st.wht_amount,
      paymentReceived:st.payment_received,invoiceDate:st.invoice_date,receivedDate:st.received_date,
      _almStoragePath:st.storage_path||null,fileId:st.file_id||(st.storage_path?st.id:null),fileName:st.file_name,fileType:st.file_type}));
     for(const st of localStages.values()) if(!st._almSupabaseId && !stages.some(x=>String(x.legacy_stage_id)===String(st.stageId))) variation.paymentStages.push(st);
    }
   }
  }
 }
 try{(window.saveBrowserCache||window.persist)?.();}catch(e){console.warn("Hydrated local backup failed",e);}
}
// Keep the row and its attachments until the scoped database delete is confirmed.
const pendingDeletes=new WeakMap();
function deleteOperationalRow(project,table,row,render,parent=null){
 if(!row||!TABLES.includes(table)||parent&&table!=="variations")return Promise.resolve(false);
 if(pendingDeletes.has(row))return pendingDeletes.get(row);
 const session=window.almSession;
 const content=globalThis.document?.getElementById("projectSectionContent");
 const section=content?.dataset?.almSection;
 const active=()=>window.almSession===session && projectContext(project.id)?.project===project;
 const currentRows=()=>parent?parent.paymentStages:localArray(project,table);
 const task=syncChain.then(async()=>{
  if(!active() || (parent&&!project.variations.includes(parent)) || !currentRows().includes(row))return false;
  const ctx=projectContext(project.id);
  const id=row._almSupabaseId;
  if(id){
   if(parent&&!parent._almSupabaseId)throw Error("Missing parent variation.");
   const result=parent
    ?await ctx.repo.deleteVariationPaymentStage(ctx.pid,parent._almSupabaseId,id)
    :await ctx.repo.deleteProject(table,ctx.pid,id);
   if(result?.id!==id)throw Error("No matching record was returned.");
  }
  if(!active())return false;
  const rows=currentRows(),index=rows.indexOf(row);
  if(index<0)return false;
  rows.splice(index,1);
  try{window.saveBrowserCache?.();}catch(e){console.warn("Local backup failed after deletion",e);}
  if(content?.isConnected && content.dataset.almSection===section &&
     String(window.almCurrentProjectId?.())===String(project.id)){
   try{render(project);}catch(e){console.warn("Refresh the project after deletion",e);}
  }
  const attachments=table==="payments"||parent?[row]:table==="variations"?row.paymentStages||[]:[];
  for(const item of attachments){
   if(!active())break;
   try{
    if(item._almStoragePath && item._almSupabaseId && id){
     await ctx.runtime.getStorage().removeProjectFile({projectId:ctx.pid,module:table,
      recordId:item._almSupabaseId,storagePath:item._almStoragePath});
    }else if(table==="variations"&&item.fileId&&!item._almStoragePath){
     const referenced=window.projects.some(p=>p.variations?.some(v=>v.paymentStages?.some(st=>st.fileId===item.fileId)));
     if(!referenced)await window.deleteVariationPDF(item.fileId,{throwOnError:true});
    }
   }catch(error){
    if(active())window.dispatchEvent(new CustomEvent("alm:sync-error",{detail:{operation:"cleanup",message:error.message}}));
   }
  }
  return true;
 }).catch(error=>{
  if(active())window.alert("Deletion could not be confirmed. The local record was kept. Refresh before retrying. "+error.message);
  return false;
 }).finally(()=>pendingDeletes.delete(row));
 pendingDeletes.set(row,task);
 syncChain=task.catch(()=>{});
 return task;
}

function actionTable(name){
 if(name.includes("Equipment"))return "equipment";
 if(name.includes("Manpower"))return "manpower_records";
 if(name.includes("WeeklyReport"))return "weekly_reports";
 return name.includes("Variation")?"variations":"payments";
}
function wrap(name,projectArg=0){
 const original=window[name];if(typeof original!=="function"||original.__almCloudWrapped)return;
 const wrapped=function(...args){
  const pid=args[projectArg];
  const project=(window.projects||[]).find(p=>String(p.id)===String(pid));
  if(!project)return original.apply(this,args);
  const session=window.almSession,table=actionTable(name);
  const rows=localArray(project,table);
  const before=new Map(rows.map(row=>[row,JSON.stringify(row)]));
  const stageBefore=table==="variations"?
   new Map(rows.flatMap(v=>(v.paymentStages||[]).map(st=>[st,JSON.stringify(st)]))):null;
  const finish=async value=>{
    const current=localArray(project,table);
    const changed=current.filter(row=>before.get(row)!==JSON.stringify(row));
    const stages=stageBefore?changed.flatMap(v=>(v.paymentStages||[]).filter(st=>stageBefore.get(st)!==JSON.stringify(st))):null;
    if(changed.length)await queueSync(project,table,changed,session,stages,before,stageBefore);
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
 if(!window.almSession||!window.almRuntime)return;
 if(loadToken?.session===window.almSession && loadToken.projects===window.projects)return;
 const token=loadToken={session:window.almSession,projects:window.projects};
 if(!installed.has(window)){
  installed.add(window);
  window.almDeleteOperationalRow=deleteOperationalRow;
  window.almSaveFinancialPdf=savePdf;
  window.almReadFinancialPdf=readPdf;
  [
   ["saveWeeklyReport",1],["saveEquipment",1],["updateEquipment",1],
   ["almAddManpowerDeployment",0],["almUpdateManpowerField",0],
   ["addPaymentRow",0],["updatePaymentField",0],["updatePaymentAmount",0],
   ["addVariationRow",0],["updateVariationField",0],["updateVariationAmount",0],
   ["addVariationPaymentStage",0],["updateVariationStageField",0],["updateVariationStageAmount",0],
  ].forEach(([name,index])=>wrap(name,index));
 }
 hydrate(token)
  .then(()=>{if(window.almSession===token.session)recovery.show();})
  .catch(error=>{
   if(loadToken!==token||window.almSession!==token.session)return;
   console.error("ALM operational module hydration failed:",error);
   window.dispatchEvent(new CustomEvent("alm:sync-error",{detail:{message:"Could not load project data from Supabase: "+(error?.message||String(error))}}));
  })
  .finally(()=>{if(loadToken===token)loadToken=null;});
}
window.addEventListener("alm:authenticated",install);
window.addEventListener("alm:projects-loaded",install);
if(window.almSession) install();

// Export pure field mappers for isolated schema-contract tests.
export { mapToDb, mapFromDb };
