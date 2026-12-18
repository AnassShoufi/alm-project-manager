import test from 'node:test';
import assert from 'node:assert/strict';

const listeners = new Map();
globalThis.CustomEvent = class CustomEvent {
  constructor(type, init = {}) { this.type = type; this.detail = init.detail; }
};
const calls = [];
const previous = {
  id: 'drawing-row-1',
  legacy_file_id: 'attachment-old',
  storage_path: 'projects/project-1/drawings/drawing-row-1/attachment-old/old.pdf',
  file_name: 'old.pdf',
  file_type: 'application/pdf'
};
const repo = {
  async listProject(table, projectId) {
    calls.push(['list', table, projectId]);
    return table === 'drawings' ? [{ ...previous }] : [];
  },
  async insertProject() { throw new Error('Unexpected insert'); },
  async updateProject(table, projectId, id, patch) {
    calls.push(['update', table, projectId, id, patch]);
    return { id, ...patch };
  },
  async deleteProject(table, projectId, id) {
    calls.push(['delete', table, projectId, id]);
  }
};
let cleanupFails = false;
const storage = {
  async uploadProjectFile(args) {
    calls.push(['upload', args]);
    return { path: 'projects/project-1/drawings/drawing-row-1/attachment-new/new.pdf' };
  },
  async removeProjectFile(args) {
    calls.push(['remove', args]);
    if (cleanupFails) throw new Error('Storage cleanup unavailable');
    return [];
  }
};
const project = {
  id: 'local-project-1',
  _supabaseId: 'project-1',
  drawings: [{
    id: 'drawing-row-1', fileId: 'attachment-old', fileName: 'old.pdf',
    fileType: 'application/pdf', _almSupabaseId: 'drawing-row-1',
    _almSupabaseSynced: true
  }],
  drawingsFolders: []
};

globalThis.window = {
  projects: [],
  almSession: null,
  almRuntime: { getRepository: () => repo, getStorage: () => storage },
  addEventListener(type, fn) {
    const rows = listeners.get(type) || [];
    rows.push(fn); listeners.set(type, rows);
  },
  dispatchEvent(event) {
    for (const fn of listeners.get(event.type) || []) fn(event);
  },
  persist() { calls.push(['persist']); },
  uploadDrawingFile: async (projectId, drawingId, file) => {
    const row = project.drawings.find(x => x.id === drawingId);
    row.fileId = 'attachment-new';
    row.fileName = file.name;
    row.fileType = file.type;
    return true;
  }
};

await import('./supabase-documents-drawings-bridge.mjs');
window.almSession = { user: { id: 'test-user' } };
window.dispatchEvent(new CustomEvent('alm:authenticated'));
window.dispatchEvent(new CustomEvent('alm:projects-loaded'));
window.projects.push(project);

test('drawing replacement activates new cloud attachment before deleting old attachment', async () => {
  calls.length = 0;
  cleanupFails = false;
  const file = { name: 'new.pdf', type: 'application/pdf', size: 20 };
  await window.uploadDrawingFile(project.id, 'drawing-row-1', file);

  for (const action of ['upload', 'update', 'remove']) {
    assert.equal(calls.filter(c => c[0] === action).length, 1, action + ' must run once after both startup events');
  }
  const uploadIndex = calls.findIndex(x => x[0] === 'upload');
  const updateIndex = calls.findIndex(x => x[0] === 'update');
  const removeIndex = calls.findIndex(x => x[0] === 'remove');
  assert.ok(uploadIndex >= 0, 'new file should upload');
  assert.ok(updateIndex > uploadIndex, 'database reference should update after upload');
  assert.ok(removeIndex > updateIndex, 'old file should be removed only after DB update');
  assert.equal(calls[updateIndex][4].storage_path,
    'projects/project-1/drawings/drawing-row-1/attachment-new/new.pdf');
  assert.equal(calls[removeIndex][1].attachmentId, 'attachment-old');
  assert.equal(project.drawings[0]._almSupabaseStoragePath,
    'projects/project-1/drawings/drawing-row-1/attachment-new/new.pdf');
});

test('failed old-file cleanup does not roll back the active new attachment', async () => {
  calls.length = 0;
  cleanupFails = true;
  const file = { name: 'replacement.pdf', type: 'application/pdf', size: 30 };
  await window.uploadDrawingFile(project.id, 'drawing-row-1', file);

  const update = calls.find(x => x[0] === 'update');
  const remove = calls.find(x => x[0] === 'remove');
  assert.ok(update, 'new cloud reference should remain committed');
  assert.ok(remove, 'cleanup should be attempted');
  assert.equal(project.drawings[0]._almSupabaseStoragePath,
    'projects/project-1/drawings/drawing-row-1/attachment-new/new.pdf');
});

test('refresh drops deleted cloud rows while retaining unsynced local work', async () => {
  const cached = () => [{id:'gone',_almSupabaseId:'cloud-gone',_almSupabaseSynced:true}, {id:'draft',name:'Draft',title:'Draft'}];
  const keys=['documents','documentsFolders','drawings','drawingsFolders','boqFolders','reportsFolders','boqs','reports','todoList','subcontractors','equipment','payments','manpowerRecords','weeklyReports','variations'];
  const p={id:'qa',_supabaseId:'project-qa',...Object.fromEntries(keys.map(k=>[k,cached()]))};
  const writes=[];
  window.projects=[p];
  window.almSession={profile:{is_active:true}};
  window.almRuntime.getRepository=()=>({
    listProject:async()=>[],
    insertProject:async(table,pid,payload)=>{writes.push(JSON.stringify(payload));return {id:'new-'+table,...payload}},
    listSubcontractorWorkItems:async()=>[],listVariationPaymentStages:async()=>[]
  });
  window.persist=()=>{};
  window.dispatchEvent(new CustomEvent('alm:projects-loaded'));
  await import('./supabase-boq-reports-bridge.mjs');
  await import('./supabase-todos-subcontractors-bridge.mjs');
  await import('./supabase-operational-modules-bridge.mjs');
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(keys.filter(k=>p[k].some(r=>r.id==='gone')),[]);
  assert.deepEqual(keys.filter(k=>!p[k].some(r=>r.id==='draft')),[]);
  assert.equal(writes.some(w=>w.includes('gone')),false);
});
