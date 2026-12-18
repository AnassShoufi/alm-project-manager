import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cloudFolderPayload, cloudDocumentPayload, cloudDrawingPayload,
  localDocumentFromCloud, localDrawingFromCloud
} from './supabase-documents-drawings-bridge.mjs';

test('folder IDs remain stable and root folder references become null', () => {
  assert.deepEqual(cloudFolderPayload({id:'folder-1',name:'Drawings',parentId:'root'}),
    {id:'folder-1',name:'Drawings',parent_id:null});
  assert.equal(cloudFolderPayload({id:'folder-2',name:'Sub',parentId:'folder-1'}).parent_id,'folder-1');
});
test('document metadata uses the local text ID and matching folder foreign key', () => {
  const row=cloudDocumentPayload({id:'doc-1',fileId:'file-1',folderId:'folder-1',title:'Spec',fileName:'spec.pdf'});
  assert.equal(row.id,'doc-1'); assert.equal(row.legacy_file_id,'file-1'); assert.equal(row.folder_id,'folder-1');
});
test('drawing metadata uses stable IDs and retains its folder relationship', () => {
  const row=cloudDrawingPayload({id:'drawing-1',folderId:'folder-2',drawingNo:'S-01',title:'Slab'});
  assert.equal(row.id,'drawing-1'); assert.equal(row.folder_id,'folder-2'); assert.equal(row.drawing_no,'S-01');
});
test('cloud documents and drawings hydrate without discarding local-only fields', () => {
  const doc=localDocumentFromCloud({id:'d1',folder_id:'f1',title:'Spec',file_name:'a.pdf',legacy_file_id:'blob1',storage_path:'p'}, {custom:'keep'});
  assert.equal(doc.custom,'keep'); assert.equal(doc._almSupabaseId,'d1'); assert.equal(doc._almSupabaseStoragePath,'p');
  const drawing=localDrawingFromCloud({id:'x1',folder_id:null,drawing_no:'A1',title:'Plan',discipline:'STR'}, {custom:'keep'});
  assert.equal(drawing.custom,'keep'); assert.equal(drawing.drawingNo,'A1'); assert.equal(drawing._almSupabaseSynced,true);
});
