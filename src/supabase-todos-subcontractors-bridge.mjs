// Cloud persistence bridge for project To-Do and Subcontractor registers.
// The UI remains unchanged. Cloud records are keyed by legacy_id and hydrated by project.
const installed = new WeakSet();
let syncQueue = Promise.resolve();
let suppressPersist = false;
const clean = v => v === '' || v === undefined ? null : v;
const number = v => { const n=Number(v ?? 0); return Number.isFinite(n) ? n : 0; };
function projectContext(project) {
  if (!project?._supabaseId || !window.almRuntime || !window.almSession?.profile?.is_active) return null;
  return { project, pid: project._supabaseId, repo: window.almRuntime.getRepository() };
}
export function todoToDb(row) {
  return { legacy_id:String(row.id), title:row.title||'Untitled', description:clean(row.description),
    assigned_to:clean(row.assignedTo), due_date:clean(row.dueDate), status:row.status||'Pending',
    notes:clean(row.notes), completed_at:clean(row.completedAt) };
}
export function todoFromDb(row) {
  return { id:String(row.legacy_id||row.id), title:row.title, description:row.description||'',
    assignedTo:row.assigned_to||'', dueDate:row.due_date||'', status:row.status||'Pending',
    notes:row.notes||'', completedAt:row.completed_at||'', _almSupabaseId:row.id };
}
export function subcontractorToDb(row) {
  return { legacy_id:String(row.id), trade:clean(row.trade), name:row.name||'Unnamed',
    contract_no:clean(row.contractNo), contact_person:clean(row.contactPerson), phone:clean(row.phone),
    contract_amount:number(row.contractAmount), start_date:clean(row.startDate),
    completion_date:clean(row.completionDate), status:row.status||'Active', notes:clean(row.notes) };
}
export function workItemToDb(row) {
  return { legacy_id:String(row.id), name:row.name||'Unnamed', expected_qty:number(row.expectedQty),
    unit:clean(row.unit), rate:number(row.rate) };
}
export function stageToDb(row) {
  return { legacy_id:String(row.id), stage_no:number(row.stageNo), stage_date:clean(row.stageDate),
    executed_qty:number(row.executedQty), paid:number(row.paid), invoice_no:clean(row.invoiceNo),
    invoice_file_name:clean(row.invoiceFileName), invoice_file_type:clean(row.invoiceFileType),
    invoice_storage_path:clean(row.invoiceStoragePath) };
}
async function syncLegacyTable(ctx,table,rows,map) {
  const remote=await ctx.repo.listProject(table,ctx.pid);
  const key=new Map(remote.filter(r=>r.legacy_id!=null).map(r=>[String(r.legacy_id),r]));
  const byId=new Map(remote.map(r=>[String(r.id),r]));
  for(const row of rows||[]) {
    if(row.id==null) continue;
    const old=(row._almSupabaseId&&byId.get(String(row._almSupabaseId)))||key.get(String(row.id)),payload=map(row);
    if(old) {
      const patch={};
      for(const [k,v] of Object.entries(payload)) if(JSON.stringify(v??null)!==JSON.stringify(old[k]??null)) patch[k]=v;
      if(Object.keys(patch).length) await ctx.repo.updateProject(table,ctx.pid,old.id,patch);
      row._almSupabaseId=old.id;
    } else {
      const saved=await ctx.repo.insertProject(table,ctx.pid,payload);
      row._almSupabaseId=saved.id;
    }
  }
  return remote;
}
async function syncSubcontractors(ctx) {
  const subs=Array.isArray(ctx.project.subcontractors)?ctx.project.subcontractors:[];
  const remote=await syncLegacyTable(ctx,'subcontractors',subs,subcontractorToDb);
  const cloudByLegacy=new Map(remote.map(r=>[String(r.legacy_id),r]));
  for(const sub of subs) {
    const cloudSub=cloudByLegacy.get(String(sub.id)) || (await ctx.repo.listProject('subcontractors',ctx.pid)).find(r=>String(r.legacy_id)===String(sub.id));
    if(!cloudSub) continue;
    sub._almSupabaseId=cloudSub.id;
    const items=Array.isArray(sub.workItems)?sub.workItems:[];
    const dbItems=await ctx.repo.listSubcontractorWorkItems(ctx.pid,cloudSub.id);
    const itemMap=new Map(dbItems.filter(r=>r.legacy_id!=null).map(r=>[String(r.legacy_id),r]));
    const itemById=new Map(dbItems.map(r=>[String(r.id),r]));
    for(const item of items) {
      const payload=workItemToDb(item),old=(item._almSupabaseId&&itemById.get(String(item._almSupabaseId)))||itemMap.get(String(item.id));
      let saved;
      if(old) {
        const patch={}; for(const [k,v] of Object.entries(payload)) if(JSON.stringify(v??null)!==JSON.stringify(old[k]??null)) patch[k]=v;
        if(Object.keys(patch).length) await ctx.repo.updateSubcontractorWorkItem(ctx.pid,cloudSub.id,old.id,patch);
        saved=old;
      } else saved=await ctx.repo.createSubcontractorWorkItem(ctx.pid,cloudSub.id,payload);
      item._almSupabaseId=saved.id;
      const stages=Array.isArray(item.stages)?item.stages:[];
      const dbStages=await ctx.repo.listSubcontractorStages(ctx.pid,saved.id);
      const stageMap=new Map(dbStages.filter(r=>r.legacy_id!=null).map(r=>[String(r.legacy_id),r]));
      const stageById=new Map(dbStages.map(r=>[String(r.id),r]));
      for(const stage of stages) {
        const sp=stageToDb(stage),prior=(stage._almSupabaseId&&stageById.get(String(stage._almSupabaseId)))||stageMap.get(String(stage.id));
        if(prior) {
          const patch={}; for(const [k,v] of Object.entries(sp)) if(JSON.stringify(v??null)!==JSON.stringify(prior[k]??null)) patch[k]=v;
          if(Object.keys(patch).length) await ctx.repo.updateSubcontractorStage(ctx.pid,saved.id,prior.id,patch);
          stage._almSupabaseId=prior.id;
        } else {
          const created=await ctx.repo.createSubcontractorStage(ctx.pid,saved.id,sp);
          stage._almSupabaseId=created.id;
        }
      }
    }
  }
}
async function hydrateProject(ctx) {
  const p=ctx.project;
  const [todos,subs]=await Promise.all([
    ctx.repo.listProject('project_todos',ctx.pid),
    ctx.repo.listProject('subcontractors',ctx.pid)
  ]);
  const localTodos=Array.isArray(p.todoList)?p.todoList:[];
  const todoMap=new Map(localTodos.map(x=>[String(x.id),x]));
  const mergedTodos=todos.map(r=>({...todoMap.get(String(r.legacy_id)) ,...todoFromDb(r)}));
  const todoIds=new Set(todos.map(r=>String(r.legacy_id)));
  for(const row of localTodos) if(!todoIds.has(String(row.id))) mergedTodos.push(row);
  p.todoList=mergedTodos;
  const localSubs=Array.isArray(p.subcontractors)?p.subcontractors:[];
  const subMap=new Map(localSubs.map(x=>[String(x.id),x]));
  const mergedSubs=[];
  for(const db of subs) {
    const old=subMap.get(String(db.legacy_id))||{};
    const sub={...old,id:String(db.legacy_id||db.id),trade:db.trade||'',name:db.name||'',
      contractNo:db.contract_no||'',contactPerson:db.contact_person||'',phone:db.phone||'',
      contractAmount:number(db.contract_amount),startDate:db.start_date||'',
      completionDate:db.completion_date||'',status:db.status||'Active',notes:db.notes||'',
      _almSupabaseId:db.id,workItems:Array.isArray(old.workItems)?old.workItems:[]};
    const dbItems=await ctx.repo.listSubcontractorWorkItems(ctx.pid,db.id);
    const oldItems=new Map(sub.workItems.map(x=>[String(x.id),x]));
    sub.workItems=[];
    for(const wi of dbItems) {
      const oi=oldItems.get(String(wi.legacy_id))||{};
      const item={...oi,id:String(wi.legacy_id||wi.id),name:wi.name,expectedQty:number(wi.expected_qty),
        unit:wi.unit||'',rate:number(wi.rate),_almSupabaseId:wi.id,stages:Array.isArray(oi.stages)?oi.stages:[]};
      const dbStages=await ctx.repo.listSubcontractorStages(ctx.pid,wi.id);
      const oldStages=new Map(item.stages.map(x=>[String(x.id),x]));
      item.stages=dbStages.map(st=>({...oldStages.get(String(st.legacy_id)),id:String(st.legacy_id||st.id),
        stageNo:st.stage_no,stageDate:st.stage_date||'',executedQty:number(st.executed_qty),paid:number(st.paid),
        invoiceNo:st.invoice_no||'',invoiceFileName:st.invoice_file_name||'',invoiceFileType:st.invoice_file_type||'',
        invoiceStoragePath:st.invoice_storage_path||'',_almSupabaseId:st.id}));
      const stageIds=new Set(dbStages.map(st=>String(st.legacy_id)));
      for(const st of oldStages.values()) if(!stageIds.has(String(st.id))) item.stages.push(st);
      sub.workItems.push(item);
    }
    const itemIds=new Set(dbItems.map(w=>String(w.legacy_id)));
    for(const item of oldItems.values()) if(!itemIds.has(String(item.id))) sub.workItems.push(item);
    mergedSubs.push(sub);
  }
  const cloudSubIds=new Set(subs.map(s=>String(s.legacy_id)));
  for(const sub of localSubs) if(!cloudSubIds.has(String(sub.id))) mergedSubs.push(sub);
  p.subcontractors=mergedSubs;
}
async function syncAll() {
  for(const project of window.projects||[]) {
    const ctx=projectContext(project); if(!ctx) continue;
    await syncLegacyTable(ctx,'project_todos',Array.isArray(project.todoList)?project.todoList:[],todoToDb);
    await syncSubcontractors(ctx);
  }
}
function queueSync() {
  if(suppressPersist) return;
  syncQueue=syncQueue.then(syncAll).catch(error=>{
    console.error('ALM To-Do/Subcontractor cloud sync failed:',error);
    window.dispatchEvent(new CustomEvent('alm:sync-error',{detail:{message:error?.message||String(error)}}));
  });
}
async function deleteTodo(projectId,index,legacyId) {
  const p=(window.projects||[]).find(x=>String(x.id)===String(projectId));
  const ctx=p&&projectContext(p);
  if(!ctx||!legacyId)return;
  const db=(await ctx.repo.listProject('project_todos',ctx.pid)).find(x=>String(x.legacy_id)===String(legacyId));
  if(db) await ctx.repo.deleteProject('project_todos',ctx.pid,db.id);
}
async function deleteSubcontractor(projectId,subcontractorId) {
  const p=(window.projects||[]).find(x=>String(x.id)===String(projectId)),ctx=p&&projectContext(p);
  const sub=p?.subcontractors?.find(x=>String(x.id)===String(subcontractorId));
  if(!sub||!ctx)return;
  const dbSub=(await ctx.repo.listProject('subcontractors',ctx.pid)).find(x=>String(x.legacy_id)===String(sub.id));
  if(!dbSub)return;
  for(const wi of await ctx.repo.listSubcontractorWorkItems(ctx.pid,dbSub.id)) {
    for(const st of await ctx.repo.listSubcontractorStages(ctx.pid,wi.id)) await ctx.repo.deleteSubcontractorStage(ctx.pid,wi.id,st.id);
    await ctx.repo.deleteSubcontractorWorkItem(ctx.pid,dbSub.id,wi.id);
  }
  await ctx.repo.deleteProject('subcontractors',ctx.pid,dbSub.id);
}
async function deleteWorkItem(projectId,subcontractorId,workItemId) {
  const p=(window.projects||[]).find(x=>String(x.id)===String(projectId)),ctx=p&&projectContext(p);
  const sub=p?.subcontractors?.find(x=>String(x.id)===String(subcontractorId));
  const item=sub?.workItems?.find(x=>String(x.id)===String(workItemId));
  if(!item||!ctx)return;
  const dbSub=(await ctx.repo.listProject('subcontractors',ctx.pid)).find(x=>String(x.legacy_id)===String(sub.id));
  const dbItem=dbSub&&(await ctx.repo.listSubcontractorWorkItems(ctx.pid,dbSub.id)).find(x=>String(x.legacy_id)===String(item.id));
  if(!dbItem)return;
  for(const st of await ctx.repo.listSubcontractorStages(ctx.pid,dbItem.id)) await ctx.repo.deleteSubcontractorStage(ctx.pid,dbItem.id,st.id);
  await ctx.repo.deleteSubcontractorWorkItem(ctx.pid,dbSub.id,dbItem.id);
}
async function deleteStage(projectId,subcontractorId,workItemId,stageId) {
  const p=(window.projects||[]).find(x=>String(x.id)===String(projectId)),ctx=p&&projectContext(p);
  const sub=p?.subcontractors?.find(x=>String(x.id)===String(subcontractorId));
  const item=sub?.workItems?.find(x=>String(x.id)===String(workItemId));
  const stage=item?.stages?.find(x=>String(x.id)===String(stageId));
  if(!stage||!ctx)return;
  const dbSub=(await ctx.repo.listProject('subcontractors',ctx.pid)).find(x=>String(x.legacy_id)===String(sub.id));
  const dbItem=dbSub&&(await ctx.repo.listSubcontractorWorkItems(ctx.pid,dbSub.id)).find(x=>String(x.legacy_id)===String(item.id));
  const dbStage=dbItem&&(await ctx.repo.listSubcontractorStages(ctx.pid,dbItem.id)).find(x=>String(x.legacy_id)===String(stage.id));
  if(dbStage) await ctx.repo.deleteSubcontractorStage(ctx.pid,dbItem.id,dbStage.id);
}
function wrapDelete(name,handler,removed) {
  const original=window[name]; if(typeof original!=='function'||original.__almCloudDeleteWrapped)return;
  const wrapped=function(...args) {
    const result=original.apply(this,args);
    const check=()=>removed(args);
    if(result&&typeof result.then==='function') return result.then(async value=>{if(check())await handler(...args);queueSync();return value;});
    Promise.resolve().then(async()=>{if(check())await handler(...args);queueSync();}).catch(error=>window.dispatchEvent(new CustomEvent('alm:sync-error',{detail:{message:error?.message||String(error)}})));
    return result;
  };
  wrapped.__almCloudDeleteWrapped=true;window[name]=wrapped;
}
function install() {
  if(!window.almSession||!window.almRuntime||installed.has(window))return;
  installed.add(window);
  if(typeof window.persist==='function'&&!window.persist.__almCloudPersistWrapped) {
    const original=window.persist;
    const wrapped=function(...args){const result=original.apply(this,args);queueSync();return result;};
    wrapped.__almCloudPersistWrapped=true;window.persist=wrapped;
  }
  {
    const original=window.deleteTodoItem;
    if(typeof original==='function'&&!original.__almCloudDeleteWrapped){
      const wrapped=function(projectId,index){
        const p=(window.projects||[]).find(x=>String(x.id)===String(projectId));
        const before=p?.todoList?.[Number(index)];
        const result=original.apply(this,arguments);
        const finish=async value=>{
          const remains=before&&p?.todoList?.some(x=>String(x.id)===String(before.id));
          if(before&&!remains) await deleteTodo(projectId,Number(index),before.id);
          queueSync(); return value;
        };
        if(result&&typeof result.then==='function')return result.then(finish);
        Promise.resolve().then(()=>finish(result)).catch(error=>window.dispatchEvent(new CustomEvent('alm:sync-error',{detail:{message:error?.message||String(error)}})));
        return result;
      };
      wrapped.__almCloudDeleteWrapped=true;window.deleteTodoItem=wrapped;
    }
  }
  wrapDelete('deleteSubcontractor',deleteSubcontractor,args=>{
    const p=(window.projects||[]).find(x=>String(x.id)===String(args[0]));
    return !p?.subcontractors?.some(x=>String(x.id)===String(args[1]));
  });
  wrapDelete('deleteSubcontractorWorkItem',deleteWorkItem,args=>{
    const p=(window.projects||[]).find(x=>String(x.id)===String(args[0]));
    const s=p?.subcontractors?.find(x=>String(x.id)===String(args[1]));
    return !s?.workItems?.some(x=>String(x.id)===String(args[2]));
  });
  wrapDelete('deleteSubcontractorStage',deleteStage,args=>{
    const p=(window.projects||[]).find(x=>String(x.id)===String(args[0]));
    const s=p?.subcontractors?.find(x=>String(x.id)===String(args[1]));
    const w=s?.workItems?.find(x=>String(x.id)===String(args[2]));
    return !w?.stages?.some(x=>String(x.id)===String(args[3]));
  });
  const hydrate=async()=> {
    suppressPersist=true;
    try { for(const p of window.projects||[]) { const ctx=projectContext(p); if(ctx) await hydrateProject(ctx); } }
    finally { suppressPersist=false; }
    if(typeof window.persist==='function') window.persist();
    queueSync();
  };
  window.addEventListener('alm:authenticated',hydrate);
  window.addEventListener('alm:projects-loaded',hydrate);
  if(window.almSession) hydrate();
}
if(typeof window!=='undefined') {
  window.addEventListener('alm:authenticated',install);
  window.addEventListener('alm:projects-loaded',install);
  if(window.almSession)install();
}
