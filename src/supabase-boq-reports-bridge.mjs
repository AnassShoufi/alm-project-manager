import {commitUpload} from './attachment-commit.mjs';
// Cloud persistence for BOQ and Reports metadata, folders, and file attachments.
const installed=new WeakSet();
const pendingReportFiles=new Map();
let chain=Promise.resolve(),suppress=false;
const clean=v=>v===''||v===undefined?null:v;
function ctxFor(p){
 if(!p?._supabaseId||!window.almRuntime||!window.almSession?.profile?.is_active)return null;
 return {p,pid:p._supabaseId,repo:window.almRuntime.getRepository(),storage:window.almRuntime.getStorage()};
}
export function folderToDb(row){
 return {id:String(row.id),name:row.name||'Untitled',parent_id:row.parentId==null||String(row.parentId)==='root'?null:String(row.parentId)};
}
export function reportToDb(row){
 return {legacy_id:String(row.id),folder_id:row.folderId==null||String(row.folderId)==='root'?null:String(row.folderId),
  title:row.title||row.fileName||'Untitled',file_name:clean(row.fileName),file_type:clean(row.fileType),
  uploaded_by:clean(row.uploadedBy),uploaded_date:clean(row.date),legacy_file_id:clean(row.fileId)};
}
export function boqToDb(row){
 return {id:String(row.id),folder_id:row.folderId==null||String(row.folderId)==='root'?null:String(row.folderId),
  file_name:row.fileName||'Untitled',file_type:clean(row.fileType),uploaded_by:clean(row.uploadedBy),
  uploaded_date:clean(row.date)};
}
export async function boqFileFingerprint(dataUrl){
 if(typeof dataUrl!=='string'||!dataUrl.startsWith('data:'))return null;
 const bytes=new TextEncoder().encode(dataUrl);
 const digest=await crypto.subtle.digest('SHA-256',bytes);
 return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
}
function emitError(e){
 console.error('ALM BOQ/Reports cloud sync failed:',e);
 window.dispatchEvent(new CustomEvent('alm:sync-error',{detail:{message:e?.message||String(e)}}));
}
function same(a,b){return JSON.stringify(a??null)===JSON.stringify(b??null);}
async function syncFolders(ctx,key,table){
 const rows=(ctx.p[key]||[]).filter(r=>String(r.id)!=='root'),remote=await ctx.repo.listProject(table,ctx.pid);
 const byId=new Map(remote.map(r=>[String(r.id),r]));
 for(const row of rows){
  const payload=folderToDb(row),old=byId.get(String(row.id));
  if(old){const patch={};for(const [k,v] of Object.entries(payload))if(k!=="id"&&!same(v,old[k]))patch[k]=v;
   if(Object.keys(patch).length)await ctx.repo.updateProject(table,ctx.pid,old.id,patch);row._almSupabaseId=old.id;
  }else if(!row._almSupabaseId){const saved=await ctx.repo.insertProject(table,ctx.pid,payload);row._almSupabaseId=saved.id;}
 }
}
async function dataUrlFile(dataUrl,name,type){
 if(!dataUrl||typeof dataUrl!=='string'||!dataUrl.startsWith('data:'))return null;
 const blob=await (await fetch(dataUrl)).blob();
 return new File([blob],name||'boq-file', {type:type||blob.type||'application/octet-stream'});
}
async function syncBOQs(ctx){
 const rows=Array.isArray(ctx.p.boqs)?ctx.p.boqs:[],remote=await ctx.repo.listProject('boq_files',ctx.pid);
 const byId=new Map(remote.map(r=>[String(r.id),r]));
 for(const row of rows){
  if(!row.id)row.id=crypto.randomUUID();
  const id=String(row.id),payload=boqToDb(row),old=byId.get(id);
  let saved;
  if(old){const patch={};for(const [k,v] of Object.entries(payload))if(!['id','file_name','file_type'].includes(k)&&!same(v,old[k]))patch[k]=v;
   if(Object.keys(patch).length)await ctx.repo.updateProject('boq_files',ctx.pid,old.id,patch);saved=old;
  }else if(row._almSupabaseId) continue; else saved=await ctx.repo.insertProject('boq_files',ctx.pid,payload);
  row._almSupabaseId=saved.id;
  if(row.fileData){
   const file=await dataUrlFile(row.fileData,row.fileName,row.fileType);
   const fingerprint=await boqFileFingerprint(row.fileData);
   const fileChanged=Boolean(file)&&(!saved.storage_path||
    String(saved.file_name||'')!==String(row.fileName||'')||
    String(row._almSupabaseFileFingerprint||'')!==fingerprint);
   if(fileChanged){
    const oldStoragePath=saved.storage_path||null,oldFileName=saved.file_name||null;
    const up=await ctx.storage.uploadProjectFile({projectId:ctx.pid,module:'boq',recordId:saved.id,file,versioned:true});
    await commitUpload(ctx.storage,{projectId:ctx.pid,module:'boq',recordId:saved.id},up.path,()=>
     ctx.repo.updateProject('boq_files',ctx.pid,saved.id,{
     storage_path:up.path,file_name:file.name,file_type:file.type||'application/octet-stream'
    }));
    row._almSupabaseStoragePath=up.path;
    row._almSupabaseFileFingerprint=fingerprint;
    if(oldStoragePath&&oldFileName&&oldStoragePath!==up.path){
     try{await ctx.storage.removeProjectFile({projectId:ctx.pid,module:'boq',recordId:saved.id,storagePath:oldStoragePath,fileName:oldFileName});}
     catch(e){console.warn('New BOQ attachment is active, but previous cloud attachment cleanup failed:',e);}
    }
   }else row._almSupabaseStoragePath=saved.storage_path||null;
  }else row._almSupabaseStoragePath=saved.storage_path||null;
 }
}
export async function reportFileFingerprint(file){
 if(!file||typeof file.arrayBuffer!=='function')return null;
 const digest=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
 return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
}
async function getReportBlob(row){
 let file=pendingReportFiles.get(String(row.fileId));
 if(!file&&typeof window.getReportFile==='function')file=await window.getReportFile(row.fileId);
 return file||null;
}
async function syncReports(ctx){
 const rows=Array.isArray(ctx.p.reports)?ctx.p.reports:[],remote=await ctx.repo.listProject('report_files',ctx.pid);
 const byLegacy=new Map(remote.filter(r=>r.legacy_id!=null).map(r=>[String(r.legacy_id),r]));
 const byId=new Map(remote.map(r=>[String(r.id),r]));
 for(const row of rows){
  const payload=reportToDb(row),old=(row._almSupabaseId&&byId.get(String(row._almSupabaseId)))||byLegacy.get(String(row.id));
  let saved;
  if(old){const patch={};for(const [k,v] of Object.entries(payload))if(!['legacy_file_id','file_name','file_type'].includes(k)&&!same(v,old[k]))patch[k]=v;
   if(Object.keys(patch).length)await ctx.repo.updateProject('report_files',ctx.pid,old.id,patch);saved=old;
  }else if(row._almSupabaseId) continue; else saved=await ctx.repo.insertProject('report_files',ctx.pid,payload);
  row._almSupabaseId=saved.id;
  const file=await getReportBlob(row);
  const fingerprint=await reportFileFingerprint(file);
  if(file&&(!saved.storage_path||String(saved.legacy_file_id)!==String(row.fileId)||
    String(row._almSupabaseFileFingerprint||'')!==String(fingerprint||''))){
   const uploaded=await ctx.storage.uploadProjectFile({projectId:ctx.pid,module:'weekly_reports',recordId:saved.id,
    attachmentId:row.fileId||null,file,versioned:true});
   await commitUpload(ctx.storage,{projectId:ctx.pid,module:'weekly_reports',recordId:saved.id},uploaded.path,()=>
     ctx.repo.updateProject('report_files',ctx.pid,saved.id,{storage_path:uploaded.path,legacy_file_id:row.fileId,file_name:file.name,
    file_type:file.type||'application/octet-stream'}));
   row._almSupabaseStoragePath=uploaded.path;row._almSupabaseFileFingerprint=fingerprint;(window.saveBrowserCache||window.persist)?.();pendingReportFiles.delete(String(row.fileId));
   if(old?.storage_path&&old.storage_path!==uploaded.path){
    try{await ctx.storage.removeProjectFile({projectId:ctx.pid,module:'weekly_reports',recordId:saved.id,
      storagePath:old.storage_path,attachmentId:old.legacy_file_id,fileName:old.file_name});}catch(e){console.warn('Old report attachment cleanup failed',e);}
   }
  }else row._almSupabaseStoragePath=saved.storage_path||null;
 }
}
async function syncAll(){
 for(const p of window.projects||[]){
  const ctx=ctxFor(p);if(!ctx)continue;
  await syncFolders(ctx,'boqFolders','boq_folders');
  await syncFolders(ctx,'reportsFolders','report_folders');
  await syncBOQs(ctx);
  await syncReports(ctx);
 }
}
function queue(){
 if(suppress)return;
 chain=chain.then(syncAll).catch(emitError);
}
async function hydrate(){
 suppress=true;
 try{
  for(const p of window.projects||[]){
   const ctx=ctxFor(p);if(!ctx)continue;
   for(const [key,table] of [['boqFolders','boq_folders'],['reportsFolders','report_folders']]){
    const local=Array.isArray(p[key])?p[key]:[],remote=await ctx.repo.listProject(table,ctx.pid);
    const byId=new Map(local.map(r=>[String(r.id),r]));
    const merged=remote.map(r=>({...byId.get(String(r.id)),id:String(r.id),name:r.name,parentId:r.parent_id??null,_almSupabaseId:r.id,_almSupabaseSynced:true}));
    const ids=new Set(remote.map(r=>String(r.id)));
    for(const row of local)if(String(row.id)==='root'||!row._almSupabaseId && !ids.has(String(row.id)))merged.push(row);
    p[key]=merged;
   }
   const boqLocal=Array.isArray(p.boqs)?p.boqs:[],boqRemote=await ctx.repo.listProject('boq_files',ctx.pid);
   const boqById=new Map(boqLocal.filter(x=>x.id).map(x=>[String(x.id),x]));
   const mergedBoq=boqRemote.map(r=>({...boqById.get(String(r.id)),id:String(r.id),folderId:r.folder_id??null,
    fileName:r.file_name,fileType:r.file_type||'',uploadedBy:r.uploaded_by||'',date:r.uploaded_date||'',
    fileData:boqById.get(String(r.id))?._almSupabaseStoragePath===r.storage_path ? (boqById.get(String(r.id))?.fileData||r.legacy_file_data||null) : (r.storage_path?null:r.legacy_file_data||null),_almSupabaseId:r.id,_almSupabaseStoragePath:r.storage_path||null}));
   const bIds=new Set(boqRemote.map(r=>String(r.id)));for(const row of boqLocal)if(!row._almSupabaseId && !bIds.has(String(row.id)))mergedBoq.push(row);p.boqs=mergedBoq;
   const reportLocal=Array.isArray(p.reports)?p.reports:[],reportRemote=await ctx.repo.listProject('report_files',ctx.pid);
   const localById=new Map();for(const row of reportLocal){localById.set(String(row.id),row);if(row.fileId)localById.set(String(row.fileId),row);}
   const mergedReports=[];
   for(const r of reportRemote){
    const old=localById.get(String(r.legacy_id))||localById.get(String(r.legacy_file_id||''))||localById.get(String(r.id))||{};
    const row={...old,id:String(r.legacy_id||r.id),folderId:r.folder_id??null,title:r.title,
     fileName:r.file_name||old.fileName||'',fileType:r.file_type||old.fileType||'',uploadedBy:r.uploaded_by||old.uploadedBy||'',
     date:r.uploaded_date||old.date||'',fileId:r.legacy_file_id||old.fileId||null,
     _almSupabaseId:r.id,_almSupabaseStoragePath:r.storage_path||null};
    if(r.storage_path&&row.fileId&&typeof window.getReportFile==='function'&&(old._almSupabaseStoragePath!==r.storage_path||!await window.getReportFile(row.fileId))){
     try{const dl=await ctx.storage.downloadProjectFile({projectId:ctx.pid,module:'weekly_reports',recordId:r.id,
      storagePath:r.storage_path,projectName:p.name,folderId:r.folder_id,attachmentId:row.fileId,fileName:r.file_name});
     if(typeof window.saveReportFile==='function'){
      await window.saveReportFile(row.fileId,dl.file);
      row._almSupabaseFileFingerprint=await reportFileFingerprint(dl.file);
      pendingReportFiles.delete(String(row.fileId));
     }}catch(error){window.dispatchEvent(new CustomEvent('alm:sync-error',{detail:{operation:'download',message:error.message}}));}
    }
    mergedReports.push(row);
   }
   const reportIds=new Set(reportRemote.map(r=>String(r.legacy_id)));
   for(const row of reportLocal)if(!row._almSupabaseId && !reportIds.has(String(row.id)))mergedReports.push(row);
   p.reports=mergedReports;
  }
 }finally{suppress=false;}
 (window.saveBrowserCache||window.persist)?.();
}
async function deleteReportCloud(projectId,report){
 const p=(window.projects||[]).find(x=>String(x.id)===String(projectId)),ctx=p&&ctxFor(p);if(!ctx||!report)return;
 const db=(await ctx.repo.listProject('report_files',ctx.pid)).find(r=>String(r.legacy_id)===String(report.id));if(!db)return;
 // Use the cloud attachment identity, not the possibly stale local IndexedDB metadata.
 await ctx.repo.deleteProject('report_files',ctx.pid,db.id);
 if(db.storage_path){try{await ctx.storage.removeProjectFile({projectId:ctx.pid,module:'weekly_reports',recordId:db.id,storagePath:db.storage_path,attachmentId:db.legacy_file_id,fileName:db.file_name||report.fileName});}catch(error){window.dispatchEvent(new CustomEvent('alm:sync-error',{detail:{operation:'cleanup',message:error.message}}));}}
}
async function deleteBoqCloud(projectId,row){
 const p=(window.projects||[]).find(x=>String(x.id)===String(projectId)),ctx=p&&ctxFor(p);if(!ctx||!row?.id)return;
 const db=(await ctx.repo.listProject('boq_files',ctx.pid)).find(r=>String(r.id)===String(row.id));if(!db)return;
 await ctx.repo.deleteProject('boq_files',ctx.pid,db.id);
 if(db.storage_path){try{await ctx.storage.removeProjectFile({projectId:ctx.pid,module:'boq',recordId:db.id,storagePath:db.storage_path,fileName:db.file_name||row.fileName});}catch(error){window.dispatchEvent(new CustomEvent('alm:sync-error',{detail:{operation:'cleanup',message:error.message}}));}}
}
function wrapDelete(name,lookup,handler){
 const original=window[name];if(typeof original!=='function'||original.__almBoqReportWrapped)return;
 const wrapped=function(...args){
  const row=lookup(args),result=original.apply(this,args);
  const finish=async value=>{
   if(row){const p=(window.projects||[]).find(x=>String(x.id)===String(args[0]));
    const exists=name==='deleteReport'?(p?.reports||[]).some(x=>String(x.id)===String(row.id)):(p?.boqs||[]).some(x=>String(x.id)===String(row.id));
    if(!exists)await handler(args[0],row);
   }queue();return value;
  };
  if(result&&typeof result.then==='function')return result.then(finish);
  Promise.resolve().then(()=>finish(result)).catch(emitError);return result;
 };
 wrapped.__almBoqReportWrapped=true;window[name]=wrapped;
}

function wrapFolderDelete(name,folderKey,table,fileKey,fileTable,fileMapper){
 const original=window[name];if(typeof original!=='function'||original.__almBoqFolderWrapped)return;
 const wrapped=function(...args){
  const p=(window.projects||[]).find(x=>String(x.id)===String(args[0]));
  const beforeFolders=JSON.parse(JSON.stringify(p?.[folderKey]||[]));
  const beforeFiles=JSON.parse(JSON.stringify(p?.[fileKey]||[]));
  const result=original.apply(this,args);
  const finish=async value=>{
   if(!p)return value;
   const afterFiles=new Map((p[fileKey]||[]).map(x=>[String(x.id),x]));
   const ctx=ctxFor(p);
   if(ctx){
    for(const old of beforeFiles){
     const row=afterFiles.get(String(old.id));
     if(row&&String(row.folderId??'root')!==String(old.folderId??'root')){
      if(fileTable==='boq_files'){
       const db=(await ctx.repo.listProject(fileTable,ctx.pid)).find(x=>String(x.id)===String(row.id));
       if(db)await ctx.repo.updateProject(fileTable,ctx.pid,db.id,{folder_id:row.folderId==null||String(row.folderId)==='root'?null:String(row.folderId)});
      }else{
       const db=(await ctx.repo.listProject(fileTable,ctx.pid)).find(x=>String(x.legacy_id)===String(row.id));
       if(db)await ctx.repo.updateProject(fileTable,ctx.pid,db.id,{folder_id:row.folderId==null||String(row.folderId)==='root'?null:String(row.folderId)});
      }
     }
     if(!row&&fileTable==='report_files')await deleteReportCloud(args[0],old);
     else if(!row&&fileTable==='boq_files')await deleteBoqCloud(args[0],old);
    }
    const afterFolders=new Map((p[folderKey]||[]).map(x=>[String(x.id),x]));
    const remote=await ctx.repo.listProject(table,ctx.pid);
    const removed=beforeFolders.filter(x=>String(x.id)!=='root'&&!afterFolders.has(String(x.id)));
    const depth=row=>{let d=0,parent=row.parentId,seen=new Set();while(parent!=null&&!seen.has(String(parent))){seen.add(String(parent));d++;parent=beforeFolders.find(x=>String(x.id)===String(parent))?.parentId??null;}return d;};
    removed.sort((a,b)=>depth(b)-depth(a));
    for(const row of removed){const db=remote.find(x=>String(x.id)===String(row.id));if(db)await ctx.repo.deleteProject(table,ctx.pid,db.id);}
   }
   queue();return value;
  };
  if(result&&typeof result.then==='function')return result.then(finish);
  Promise.resolve().then(()=>finish(result)).catch(emitError);return result;
 };
 wrapped.__almBoqFolderWrapped=true;window[name]=wrapped;
}
function wrapViewBOQ(){
 const original=window.viewBOQ;if(typeof original!=='function'||original.__almBoqViewWrapped)return;
 const wrapped=async function(projectId,index){
  const p=(window.projects||[]).find(x=>String(x.id)===String(projectId)),row=p?.boqs?.[index];
  if(row&&!row.fileData){
   const ctx=ctxFor(p);
   if(ctx){
    const db=(await ctx.repo.listProject('boq_files',ctx.pid)).find(x=>String(x.id)===String(row.id));
    if(db?.storage_path){
     const dl=await ctx.storage.downloadProjectFile({projectId:ctx.pid,module:'boq',recordId:db.id,storagePath:db.storage_path,projectName:p.name,folderId:db.folder_id,fileName:db.file_name});
     const blob=dl.file;
     row.fileData=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error);reader.readAsDataURL(blob);});
     row._almSupabaseStoragePath=db.storage_path;
     row._almSupabaseFileFingerprint=await boqFileFingerprint(row.fileData);
    }
   }
  }
  return original.apply(this,arguments);
 };
 wrapped.__almBoqViewWrapped=true;window.viewBOQ=wrapped;
}

function install(){
 if(!window.almSession||!window.almRuntime||installed.has(window))return;
 installed.add(window);
 const persist=window.persist;
 if(typeof persist==='function'&&!persist.__almBoqReportWrapped){
  const wrapped=function(...args){const r=persist.apply(this,args);queue();return r;};
  wrapped.__almBoqReportWrapped=true;window.persist=wrapped;
 }
 const save=window.saveReportFile;
 if(typeof save==='function'&&!save.__almBoqReportWrapped){
  const wrapped=async function(fileId,file){pendingReportFiles.set(String(fileId),file);return save.apply(this,arguments);};
  wrapped.__almBoqReportWrapped=true;window.saveReportFile=wrapped;
 }
 wrapDelete('deleteReport',args=>(window.projects||[]).find(x=>String(x.id)===String(args[0]))?.reports?.[args[1]],deleteReportCloud);
 wrapDelete('deleteBOQ',args=>(window.projects||[]).find(x=>String(x.id)===String(args[0]))?.boqs?.[args[1]],deleteBoqCloud);
 wrapFolderDelete('deleteBOQFolder','boqFolders','boq_folders','boqs','boq_files');
 wrapFolderDelete('deleteReportsFolder','reportsFolders','report_folders','reports','report_files');
 wrapViewBOQ();
 const load=()=>hydrate().catch(emitError);
 window.addEventListener('alm:authenticated',load);
 window.addEventListener('alm:projects-loaded',load);
 if(window.almSession)load();
}
if(typeof window!=='undefined'){
 window.addEventListener('alm:authenticated',install);
 window.addEventListener('alm:projects-loaded',install);
 if(window.almSession)install();
}
