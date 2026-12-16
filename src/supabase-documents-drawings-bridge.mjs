// Narrow cloud bridge for newly created/edited Documents and Drawings metadata.
// Existing browser records and IndexedDB attachments are deliberately left untouched.
const wrapped = new WeakSet();

function getProject(projectId) {
  return (window.projects || []).find(p => String(p.id) === String(projectId));
}
function getCloudContext(project) {
  const runtime = window.almRuntime;
  if (!runtime || !window.almSession) throw new Error('Sign in to ALM ERP before saving to Supabase.');
  if (!project?._supabaseId) throw new Error('This project has no confirmed Supabase project ID. Cloud save was not attempted.');
  return { repo: runtime.getRepository(), projectId: project._supabaseId };
}
function notifyCloudError(error) {
  console.error('[ALM Supabase Documents/Drawings]', error);
  alert('The change was saved in this browser, but could not be synchronized to Supabase. Keep this browser data safe and contact the administrator.\n\n' + (error?.message || error));
}
async function syncNew(project, table, row, map) {
  if (!row || row._almSupabaseSynced) return;
  const {repo, projectId} = getCloudContext(project);
  const payload = map(row);
  // Local UI IDs may be numeric or arbitrary strings; let Postgres generate its UUID.
  const saved = await repo.insertProject(table, projectId, payload);
  row._almSupabaseId = saved.id;
  row._almSupabaseSynced = true;
  if (typeof window.persist === 'function') window.persist();
}
async function syncFile(project, table, row, file) {
  if (!file) return;
  const {repo, projectId} = getCloudContext(project);
  const storage = window.almRuntime.getStorage();
  const module = table === 'documents' ? 'documents' : 'drawings';
  const uploaded = await storage.uploadProjectFile({projectId,module,recordId:String(row.id),attachmentId:row.fileId||null,file});
  if (!row._almSupabaseId) throw new Error('The cloud record UUID is missing; refusing to update by local ID.');
  await repo.updateProject(table, projectId, row._almSupabaseId, {
    storage_path: uploaded.path, file_name: file.name, file_type: file.type || 'application/octet-stream'
  });
  row._almSupabaseStoragePath = uploaded.path;
  if (typeof window.persist === 'function') window.persist();
}
async function syncEdit(project, table, row, map) {
  if (!row || !row._almSupabaseSynced) return;
  const {repo, projectId} = getCloudContext(project);
  if (!row._almSupabaseId) throw new Error('The cloud record UUID is missing; refusing to update by local ID.');
  await repo.updateProject(table, projectId, row._almSupabaseId, map(row));
}
function wrap(name, handler) {
  const original = window[name];
  if (typeof original !== 'function' || wrapped.has(original)) return;
  const replacement = function(...args) { return handler.call(this, original, args); };
  wrapped.add(original);
  window[name] = replacement;
}
function snapshot(list) { return new Map((Array.isArray(list) ? list : []).map(x => [String(x.id), JSON.stringify(x)])); }
function changedRows(before, after) {
  return (Array.isArray(after) ? after : []).filter(x => !before.has(String(x.id)) || before.get(String(x.id)) !== JSON.stringify(x));
}
function projectArg(args) { return getProject(args[0]); }

function install() {
  // Folder create / rename.
  for (const [name, key, table] of [
    ['createDocumentsFolder','documentsFolders','document_folders'],
    ['createDrawingsFolder','drawingsFolders','drawing_folders']
  ]) wrap(name, async (original,args) => {
    const p=projectArg(args); if(!p) return original.apply(window,args);
    const before=snapshot(p[key]); const result=original.apply(window,args);
    const added=(p[key]||[]).filter(x=>!before.has(String(x.id)) && String(x.id)!=='root');
    for(const row of added) try { await syncNew(p,table,row,x=>({name:x.name,parent_id:x.parentId??null})); } catch(e){notifyCloudError(e);}
    return result;
  });

  for (const [name,key,table] of [
    ['renameDocumentsFolder','documentsFolders','document_folders'],
    ['renameDrawingsFolder','drawingsFolders','drawing_folders']
  ]) wrap(name, async (original,args) => {
    const p=projectArg(args); if(!p) return original.apply(window,args);
    const before=snapshot(p[key]); const result=original.apply(window,args);
    const row=(p[key]||[]).find(x=>String(x.id)===String(args[1]));
    if(row && before.get(String(row.id))!==JSON.stringify(row)){
      try { await syncEdit(p,table,row,x=>({name:x.name,parent_id:x.parentId??null})); } catch(e){notifyCloudError(e);}
    }
    return result;
  });

  // New document/drawing metadata.
  wrap('processDocumentUpload', async (original,args) => {
    const p=projectArg(args); if(!p) return original.apply(window,args);
    const before=snapshot(p.documents); const result=await original.apply(window,args);
    for(const row of changedRows(before,p.documents).filter(x=>!before.has(String(x.id)))){
      try { await syncNew(p,'documents',row,x=>({
        folder_id:x.folderId??null,title:x.title||x.fileName||'Untitled',
        file_name:x.fileName||null,file_type:x.fileType||null,
        uploaded_by:x.uploadedBy||null,document_date:x.date||null
      })); await syncFile(p,'documents',row,args[2]); } catch(e){notifyCloudError(e);}
    }
    return result;
  });

  wrap('addDrawing', async (original,args) => {
    const p=projectArg(args); if(!p) return original.apply(window,args);
    const before=snapshot(p.drawings); const result=await original.apply(window,args);
    for(const row of changedRows(before,p.drawings).filter(x=>!before.has(String(x.id)))){
      try { await syncNew(p,'drawings',row,x=>({
        folder_id:x.folderId??null,drawing_no:x.drawingNo,title:x.title,
        discipline:x.discipline,revision:x.revision||null,
        drawing_date:x.date||null,notes:x.notes||null,
        file_name:x.fileName||null,file_type:x.fileType||null,
        legacy_file_id:x.fileId||null
      })); } catch(e){notifyCloudError(e);}
    }
    return result;
  });

  wrap('uploadDrawingFile', async (original,args) => {
    const p=projectArg(args); if(!p) return original.apply(window,args);
    const result=await original.apply(window,args);
    const row=(p.drawings||[]).find(x=>String(x.id)===String(args[1]));
    if(row && args[2]) try {
      if(!row._almSupabaseSynced) await syncNew(p,'drawings',row,x=>({
        folder_id:x.folderId??null,drawing_no:x.drawingNo,title:x.title,
        discipline:x.discipline,revision:x.revision||null,drawing_date:x.date||null,
        notes:x.notes||null,file_name:x.fileName||null,file_type:x.fileType||null
      }));
      await syncFile(p,'drawings',row,args[2]);
    } catch(e){notifyCloudError(e);}
    return result;
  });

  wrap('editDocument', async (original,args) => {
    const p=projectArg(args); if(!p) return original.apply(window,args);
    const result=original.apply(window,args);
    const row=(p.documents||[]).find(x=>String(x.id)===String(args[1]));
    if(row) try { await syncEdit(p,'documents',row,x=>({
      folder_id:x.folderId??null,title:x.title||x.fileName||'Untitled',
      file_name:x.fileName||null,file_type:x.fileType||null,
      uploaded_by:x.uploadedBy||null,document_date:x.date||null
    })); } catch(e){notifyCloudError(e);}
    return result;
  });

  wrap('editDrawing', async (original,args) => {
    const p=projectArg(args); if(!p) return original.apply(window,args);
    const result=original.apply(window,args);
    const row=(p.drawings||[]).find(x=>String(x.id)===String(args[1]));
    if(row) try { await syncEdit(p,'drawings',row,x=>({
      folder_id:x.folderId??null,drawing_no:x.drawingNo,title:x.title,
      discipline:x.discipline,revision:x.revision||null,
      drawing_date:x.date||null,notes:x.notes||null
    })); } catch(e){notifyCloudError(e);}
    return result;
  });
}
window.addEventListener('alm:authenticated', install);
if (window.almSession) install();
