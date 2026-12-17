import test from 'node:test';
import assert from 'node:assert/strict';
import {folderToDb,reportToDb,boqToDb} from './supabase-boq-reports-bridge.mjs';
test('folder mapper preserves stable text IDs and nulls the root parent',()=>{
 assert.deepEqual(folderToDb({id:'f1',name:'Civil',parentId:'root'}),{id:'f1',name:'Civil',parent_id:null});
});
test('report mapper maps its legacy identity and attachment reference',()=>{
 const r=reportToDb({id:'r1',folderId:'f1',title:'Weekly',fileName:'w.pdf',fileId:'file-1'});
 assert.equal(r.legacy_id,'r1');assert.equal(r.folder_id,'f1');assert.equal(r.legacy_file_id,'file-1');
});
test('BOQ mapper preserves UUID identity and folder relation',()=>{
 const r=boqToDb({id:'11111111-1111-4111-8111-111111111111',folderId:'f1',fileName:'boq.xlsx'});
 assert.equal(r.id,'11111111-1111-4111-8111-111111111111');assert.equal(r.folder_id,'f1');assert.equal(r.file_name,'boq.xlsx');
});

test('BOQ file fingerprint changes when file content changes even if the filename stays the same',async()=>{
 const {boqFileFingerprint}=await import('./supabase-boq-reports-bridge.mjs');
 const original='data:application/pdf;base64,QUJD';
 const replacement='data:application/pdf;base64,REVG';
 assert.notEqual(await boqFileFingerprint(original),await boqFileFingerprint(replacement));
 assert.equal(await boqFileFingerprint(original),await boqFileFingerprint(original));
});

test('report file fingerprint changes when attachment content changes',async()=>{
 const {reportFileFingerprint}=await import('./supabase-boq-reports-bridge.mjs');
 const original=new Blob(['first report']);
 const replacement=new Blob(['replacement report']);
 assert.notEqual(await reportFileFingerprint(original),await reportFileFingerprint(replacement));
 assert.equal(await reportFileFingerprint(original),await reportFileFingerprint(original));
});
