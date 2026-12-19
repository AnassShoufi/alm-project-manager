import {commitUpload} from './attachment-commit.mjs';
// Supabase bridge for project Documents and Drawings.
// Keep local IDs stable across the UI and cloud metadata: these tables use text IDs,
// so folder_id / parent_id remain valid foreign keys on every device.
const wrapped = new WeakSet();
function getProject(projectId) {
  return (window.projects || []).find(p => String(p.id) === String(projectId));
}
function getCloudContext(project) {
  const runtime = window.almRuntime;
  if (!runtime || !window.almSession) throw new Error('Sign in to ALM ERP before saving to Supabase.');
  if (!project?._supabaseId) throw new Error('This project has no confirmed Supabase project ID. Cloud save was not attempted.');
  return { repo: runtime.getRepository(), projectId: project._supabaseId, storage: runtime.getStorage() };
}
function notifyCloudError(error) {
  console.error('[ALM Supabase Documents/Drawings]', error);
  window.dispatchEvent(new CustomEvent('alm:sync-error', {
    detail: { message: 'Documents/Drawings cloud synchronization failed: ' + (error?.message || error) }
  }));
}
export function cloudFolderPayload(row) {
  return { id: String(row.id), name: row.name, parent_id: row.parentId == null || String(row.parentId) === 'root' ? null : String(row.parentId) };
}
export function cloudDocumentPayload(row) {
  return {
    id: String(row.id), legacy_file_id: row.fileId == null ? String(row.id) : String(row.fileId),
    folder_id: row.folderId == null || String(row.folderId) === 'root' ? null : String(row.folderId),
    title: row.title || row.fileName || 'Untitled', file_name: row.fileName || null,
    file_type: row.fileType || null, uploaded_by: row.uploadedBy || null, document_date: row.date || null
  };
}
export function cloudDrawingPayload(row) {
  return {
    id: String(row.id), legacy_file_id: row.fileId == null ? String(row.id) : String(row.fileId),
    folder_id: row.folderId == null || String(row.folderId) === 'root' ? null : String(row.folderId),
    drawing_no: row.drawingNo || '', title: row.title || 'Untitled', discipline: row.discipline || '',
    revision: row.revision || null, drawing_date: row.date || null, notes: row.notes || null,
    file_name: row.fileName || null, file_type: row.fileType || null
  };
}
export function localDocumentFromCloud(row, existing = {}) {
  return { ...existing, id: String(row.id), folderId: row.folder_id ?? null, title: row.title,
    fileName: row.file_name || existing.fileName || '', fileType: row.file_type || existing.fileType || '',
    uploadedBy: row.uploaded_by || existing.uploadedBy || '', date: row.document_date || existing.date || '',
    fileId: row.legacy_file_id || existing.fileId || String(row.id), _almSupabaseId: row.id,
    _almSupabaseSynced: true, _almSupabaseStoragePath: row.storage_path || null };
}
export function localDrawingFromCloud(row, existing = {}) {
  return { ...existing, id: String(row.id), folderId: row.folder_id ?? null, drawingNo: row.drawing_no,
    title: row.title, discipline: row.discipline, revision: row.revision || '', date: row.drawing_date || '',
    notes: row.notes || '', fileName: row.file_name || existing.fileName || '',
    fileType: row.file_type || existing.fileType || '', fileId: row.legacy_file_id || existing.fileId || String(row.id),
    _almSupabaseId: row.id, _almSupabaseSynced: true, _almSupabaseStoragePath: row.storage_path || null };
}
async function syncNew(project, table, row, map) {
  if (!row || row._almSupabaseSynced) return;
  const { repo, projectId } = getCloudContext(project);
  // IDs are text in these four tables. Reusing the local ID preserves all folder references.
  const saved = await repo.insertProject(table, projectId, map(row));
  row._almSupabaseId = saved.id;
  row._almSupabaseSynced = true;
  (window.saveBrowserCache||window.persist)?.();
}
async function syncFile(project, table, row, file) {
  if (!file) return;
  const { repo, projectId, storage } = getCloudContext(project);
  const module = table === 'documents' ? 'documents' : 'drawings';
  if (!row._almSupabaseId) throw new Error('The cloud record ID is missing; refusing to update by local ID.');
  const previous = (await repo.listProject(table, projectId))
    .find(item => String(item.id) === String(row._almSupabaseId));
  const uploaded = await storage.uploadProjectFile({
    projectId, module, recordId: String(row.id), attachmentId: row.fileId || null, file, versioned: true
  });
  // Commit the new object reference before removing the previous attachment.
  await commitUpload(storage,{projectId,module,recordId:String(row.id)},uploaded.path,()=>
   repo.updateProject(table, projectId, row._almSupabaseId, {
    storage_path: uploaded.path, file_name: file.name, file_type: file.type || 'application/octet-stream',
    legacy_file_id: row.fileId == null ? String(row.id) : String(row.fileId)
  }));
  row._almSupabaseStoragePath = uploaded.path;
  (window.saveBrowserCache||window.persist)?.();
  if (previous?.storage_path && previous.storage_path !== uploaded.path) {
    try {
      await storage.removeProjectFile({
        projectId, module, recordId: String(row.id),
        storagePath: previous.storage_path, attachmentId: previous.legacy_file_id, fileName: previous.file_name
      });
    } catch (error) {
      console.warn('New attachment is active, but previous cloud attachment cleanup failed:', error);
    }
  }
}
async function syncEdit(project, table, row, map) {
  if (!row || !row._almSupabaseSynced) return;
  const { repo, projectId } = getCloudContext(project);
  if (!row._almSupabaseId) throw new Error('The cloud record ID is missing; refusing to update by local ID.');
  const {id, ...changes}=map(row);
  if(String(id)!==String(row._almSupabaseId))throw Error('Record identity changed. Refresh before editing.');
  await repo.updateProject(table,projectId,row._almSupabaseId,changes);
}
function wrap(name, handler) {
  const original = window[name];
  if (typeof original !== 'function' || wrapped.has(original)) return;
  const replacement = function(...args) { return handler.call(this, original, args); };
  wrapped.add(replacement);
  window[name] = replacement;
}
function snapshot(list) {
  return new Map((Array.isArray(list) ? list : []).map(x => [String(x.id), JSON.stringify(x)]));
}
function changedRows(before, after) {
  return (Array.isArray(after) ? after : []).filter(x => !before.has(String(x.id)) || before.get(String(x.id)) !== JSON.stringify(x));
}
function projectArg(args) { return getProject(args[0]); }
async function hydrate() {
  for (const project of window.projects || []) {
    if (!project?._supabaseId) continue;
    const { repo, projectId, storage } = getCloudContext(project);
    for (const [table, key, mapper] of [
      ['document_folders', 'documentsFolders', (r, old) => ({ ...old, id: String(r.id), name: r.name, parentId: r.parent_id ?? null, _almSupabaseId: r.id, _almSupabaseSynced: true })],
      ['drawing_folders', 'drawingsFolders', (r, old) => ({ ...old, id: String(r.id), name: r.name, parentId: r.parent_id ?? null, _almSupabaseId: r.id, _almSupabaseSynced: true })],
      ['documents', 'documents', localDocumentFromCloud],
      ['drawings', 'drawings', localDrawingFromCloud]
    ]) {
      const rows = await repo.listProject(table, projectId);
      const current = Array.isArray(project[key]) ? project[key] : [];
      const local = new Map();
      for (const row of current) {
        local.set(String(row.id), row);
        if (row.fileId != null) local.set(String(row.fileId), row);
      }
      const cloud = rows.map(r => mapper(r, local.get(String(r.id)) || local.get(String(r.legacy_file_id || '')) || {}));
      // Restore private Storage attachments into the existing per-browser IndexedDB file stores.
      // This makes a second device able to open files after metadata hydration.
      if (!window.almCurrentProjectId) for (const row of cloud) {
        if (!row._almSupabaseStoragePath || !row.fileId) continue;
        const isDocument = table === 'documents';
        const getLocalFile = isDocument ? window.getDocumentFile : window.getDrawingFile;
        const saveLocalFile = isDocument ? window.saveDocumentFile : window.saveDrawingFile;
        if (typeof getLocalFile !== 'function' || typeof saveLocalFile !== 'function') continue;
        try {
          const localFile = await getLocalFile(String(row.fileId));
          if (localFile) continue;
          const module = isDocument ? 'documents' : 'drawings';
          const downloaded = await storage.downloadProjectFile({
            projectId, module, recordId: String(row.id),
            storagePath: row._almSupabaseStoragePath, attachmentId: String(row.fileId), fileName: row.fileName || undefined
          });
          if (downloaded?.file) await saveLocalFile(String(row.fileId), downloaded.file);
        } catch (error) {
          window.dispatchEvent(new CustomEvent('alm:sync-error', {detail:{
            operation:'download', message: table + ' / ' + (row.fileName || row.id) + ': ' + (error?.message || error)
          }}));
        }
      }
      const seen = new Set(cloud.map(r => String(r.id)));
      for (const row of current) if (!row._almSupabaseId && !seen.has(String(row.id))) cloud.push(row);
      project[key] = cloud;
    }
  }
  (window.saveBrowserCache||window.persist)?.();
}

async function syncDeletedFile(project, table, row) {
  if (!row?._almSupabaseSynced || !row._almSupabaseId) return;
  const { repo, projectId, storage } = getCloudContext(project);
  const module = table === 'documents' ? 'documents' : 'drawings';
  // Never remove the object while the live metadata still refers to it.
  await repo.deleteProject(table, projectId, row._almSupabaseId);
  if (row._almSupabaseStoragePath && row.fileId) {
    try { await storage.removeProjectFile({
      projectId, module, recordId: String(row.id),
      storagePath: row._almSupabaseStoragePath, attachmentId: String(row.fileId), fileName: row.fileName
    }); } catch(error) {
      window.dispatchEvent(new CustomEvent('alm:sync-error',{detail:{operation:'cleanup',message:error.message}}));
    }
  }
}
async function syncDeletedFolder(project, table, row) {
  if (!row?._almSupabaseSynced || !row._almSupabaseId) return;
  const { repo, projectId } = getCloudContext(project);
  await repo.deleteProject(table, projectId, row._almSupabaseId);
}
async function syncFolderTreeChanges(project, key, table, beforeRows) {
  const afterRows = Array.isArray(project[key]) ? project[key] : [];
  const afterById = new Map(afterRows.map(row => [String(row.id), row]));
  // Persist moved/renamed records before deleting parents, avoiding dangling FK references.
  const changed = beforeRows.filter(old => {
    const now = afterById.get(String(old.id));
    return now && JSON.stringify(now) !== JSON.stringify(old);
  });
  for (const row of changed) {
    if (row._almSupabaseSynced) await syncEdit(project, table, row, cloudFolderPayload);
    else await syncNew(project, table, row, cloudFolderPayload);
  }
  const removed = beforeRows.filter(old => !afterById.has(String(old.id)));
  const depth = row => {
    let d = 0, parent = row.parentId, seen = new Set();
    while (parent != null && !seen.has(String(parent))) {
      seen.add(String(parent)); d++;
      parent = beforeRows.find(x => String(x.id) === String(parent))?.parentId ?? null;
    }
    return d;
  };
  removed.sort((a,b) => depth(b)-depth(a));
  for (const row of removed) await syncDeletedFolder(project, table, row);
}

// Resolve only the selected file. Cache by project and exact stored path so
// another assignment or a replacement cannot reuse bytes from a stale ID.
const pendingReads = new Map();
function installReader(module, getter, saver) {
  wrap(getter, async (original, args) => {
    const project=getProject(window.almCurrentProjectId());
    const row=project?.[module]?.find(r=>String(r.fileId)===String(args[0]));
    if(!row?._almSupabaseStoragePath) return original.apply(window,args);
    const session=window.almSession;
    const {storage,projectId}=getCloudContext(project);
    const path=row._almSupabaseStoragePath;
    const cacheKey=JSON.stringify([session.profile.user_id,projectId,module,path]);
    const active=()=>window.almSession===session && getProject(window.almCurrentProjectId())===project &&
      row._almSupabaseStoragePath===path;
    const cached=await original.call(window,cacheKey).catch(()=>null);
    if(!active())return null;
    if(cached?.blob)return cached;
    if(!pendingReads.has(cacheKey)){
      const task=storage.downloadProjectFile({projectId,module,recordId:String(row.id),
        storagePath:path,attachmentId:String(row.fileId),fileName:row.fileName}).then(async ({file})=>{
        if(!active())return null;
        if(typeof window[saver]==='function'){
          try {await window[saver](cacheKey,file);} catch(e){console.warn('File cache unavailable',e);}
        }
        return {id:args[0],blob:file,name:row.fileName,type:file.type||row.fileType};
      }).catch(error=>{
        if(active())window.dispatchEvent(new CustomEvent('alm:sync-error',{detail:{operation:'download',message:error.message}}));
        throw error;
      }).finally(()=>pendingReads.delete(cacheKey));
      pendingReads.set(cacheKey,task);
    }
    const result=await pendingReads.get(cacheKey);
    return active()?result:null;
  });
}
function install() {
  if (!window.almSession || !window.almRuntime) return;
  for (const [name, key, table] of [
    ['createDocumentsFolder', 'documentsFolders', 'document_folders'],
    ['createDrawingsFolder', 'drawingsFolders', 'drawing_folders']
  ]) wrap(name, async (original, args) => {
    const p = projectArg(args); if (!p) return original.apply(window, args);
    const before = snapshot(p[key]); const result = original.apply(window, args);
    for (const row of (p[key] || []).filter(x => !before.has(String(x.id)) && String(x.id) !== 'root')) {
      try { await syncNew(p, table, row, cloudFolderPayload); } catch (e) { notifyCloudError(e); }
    }
    return result;
  });
  for (const [name, key, table] of [
    ['renameDocumentsFolder', 'documentsFolders', 'document_folders'],
    ['renameDrawingsFolder', 'drawingsFolders', 'drawing_folders']
  ]) wrap(name, async (original, args) => {
    const p = projectArg(args); if (!p) return original.apply(window, args);
    const result = original.apply(window, args);
    const row = (p[key] || []).find(x => String(x.id) === String(args[1]));
    if (row) try { await syncEdit(p, table, row, cloudFolderPayload); } catch (e) { notifyCloudError(e); }
    return result;
  });
  wrap('processDocumentUpload', async (original, args) => {
    const p = projectArg(args); if (!p) return original.apply(window, args);
    const before = snapshot(p.documents); const result = await original.apply(window, args);
    for (const row of changedRows(before, p.documents).filter(x => !before.has(String(x.id)))) {
      try { await syncNew(p, 'documents', row, cloudDocumentPayload); await syncFile(p, 'documents', row, args[2]); }
      catch (e) { notifyCloudError(e); }
    }
    return result;
  });
  wrap('addDrawing', async (original, args) => {
    const p = projectArg(args); if (!p) return original.apply(window, args);
    const before = snapshot(p.drawings); const result = await original.apply(window, args);
    for (const row of changedRows(before, p.drawings).filter(x => !before.has(String(x.id)))) {
      try { await syncNew(p, 'drawings', row, cloudDrawingPayload); } catch (e) { notifyCloudError(e); }
    }
    return result;
  });
  wrap('uploadDrawingFile', async (original, args) => {
    const p = projectArg(args); if (!p) return original.apply(window, args);
    const result = await original.apply(window, args);
    const row = (p.drawings || []).find(x => String(x.id) === String(args[1]));
    if (row && args[2]) try {
      if (!row._almSupabaseSynced) await syncNew(p, 'drawings', row, cloudDrawingPayload);
      await syncFile(p, 'drawings', row, args[2]);
    } catch (e) { notifyCloudError(e); }
    return result;
  });
  wrap('editDocument', async (original, args) => {
    const p = projectArg(args); if (!p) return original.apply(window, args);
    const result = original.apply(window, args);
    const row = (p.documents || []).find(x => String(x.id) === String(args[1]));
    if (row) try { await syncEdit(p, 'documents', row, cloudDocumentPayload); } catch (e) { notifyCloudError(e); }
    return result;
  });
  wrap('deleteDocument', async (original, args) => {
    const p = projectArg(args); if (!p) return original.apply(window, args);
    const row = (p.documents || []).find(x => String(x.id) === String(args[1]));
    const result = await original.apply(window, args);
    const remains = (p.documents || []).some(x => String(x.id) === String(args[1]));
    if (row && !remains) try { await syncDeletedFile(p, 'documents', row); }
    catch (error) {
      // The cloud row survived the failed delete. Keep its reference visible for a retry.
      if ((window.projects||[]).includes(p) && !p.documents.some(x=>String(x.id)===String(row.id))) {
        p.documents.push(row);
        window.saveBrowserCache?.();
        if(String(window.almCurrentProjectId?.())===String(p.id))window.renderDocumentsSection?.(p);
      }
      notifyCloudError(error);
    }
    return result;
  });
  wrap('deleteDrawing', async (original, args) => {
    const p = projectArg(args); if (!p) return original.apply(window, args);
    const row = (p.drawings || []).find(x => String(x.id) === String(args[1]));
    const result = await original.apply(window, args);
    const remains = (p.drawings || []).some(x => String(x.id) === String(args[1]));
    if (row && !remains) try { await syncDeletedFile(p, 'drawings', row); }
    catch (error) {
      // The cloud row survived the failed delete. Keep its reference visible for a retry.
      if ((window.projects||[]).includes(p) && !p.drawings.some(x=>String(x.id)===String(row.id))) {
        p.drawings.push(row);
        window.saveBrowserCache?.();
        if(String(window.almCurrentProjectId?.())===String(p.id))window.renderDrawingsSection?.(p);
      }
      notifyCloudError(error);
    }
    return result;
  });
  wrap('deleteDocumentsFolder', async (original, args) => {
    const p = projectArg(args); if (!p) return original.apply(window, args);
    const before = JSON.parse(JSON.stringify(p.documentsFolders || []));
    const beforeDocs = JSON.parse(JSON.stringify(p.documents || []));
    const result = await original.apply(window, args);
    try {
      const after = new Map((p.documents || []).map(row => [String(row.id), row]));
      for (const old of beforeDocs) {
        const row = after.get(String(old.id));
        if (row && JSON.stringify(old) !== JSON.stringify(row)) await syncEdit(p, 'documents', row, cloudDocumentPayload);
        else if (!row && old._almSupabaseSynced) await syncDeletedFile(p, 'documents', old);
      }
      await syncFolderTreeChanges(p, 'documentsFolders', 'document_folders', before);
    } catch (e) { notifyCloudError(e); }
    return result;
  });
  wrap('deleteDrawingsFolder', async (original, args) => {
    const p = projectArg(args); if (!p) return original.apply(window, args);
    const before = JSON.parse(JSON.stringify(p.drawingsFolders || []));
    const beforeDrawings = JSON.parse(JSON.stringify(p.drawings || []));
    const result = await original.apply(window, args);
    try {
      const after = new Map((p.drawings || []).map(row => [String(row.id), row]));
      for (const old of beforeDrawings) {
        const row = after.get(String(old.id));
        if (row && JSON.stringify(old) !== JSON.stringify(row)) await syncEdit(p, 'drawings', row, cloudDrawingPayload);
        else if (!row && old._almSupabaseSynced) await syncDeletedFile(p, 'drawings', old);
      }
      await syncFolderTreeChanges(p, 'drawingsFolders', 'drawing_folders', before);
    } catch (e) { notifyCloudError(e); }
    return result;
  });
  wrap('editDrawing', async (original, args) => {
    const p = projectArg(args); if (!p) return original.apply(window, args);
    const result = original.apply(window, args);
    const row = (p.drawings || []).find(x => String(x.id) === String(args[1]));
    if (row) try { await syncEdit(p, 'drawings', row, cloudDrawingPayload); } catch (e) { notifyCloudError(e); }
    return result;
  });
  if(window.almCurrentProjectId){
    installReader('documents','getDocumentFile','saveDocumentFile');
    installReader('drawings','getDrawingFile','saveDrawingFile');
  }
  hydrate().catch(notifyCloudError);
}
if (typeof window !== 'undefined') {
  window.addEventListener('alm:authenticated', install);
  window.addEventListener('alm:projects-loaded', install);
  if (window.almSession) install();
}
