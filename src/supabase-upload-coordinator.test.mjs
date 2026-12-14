import test from 'node:test';
import assert from 'node:assert/strict';
import {createMetadataFirstUpload} from './supabase-upload-coordinator.mjs';

test('creates metadata with exact storage_path before uploading',async()=>{
 const calls=[];
 const run=createMetadataFirstUpload({
  createMetadata:async row=>{calls.push(['metadata',row]);return {id:'r1',...row};},
  uploadFile:async args=>{calls.push(['upload',args]);return {path:args.storagePath};}
 });
 const result=await run({metadata:{title:'Drawing A'},storagePath:'projects/p1/drawings/r1/a.pdf',file:{name:'a.pdf'}});
 assert.deepEqual(calls.map(x=>x[0]),['metadata','upload']);
 assert.equal(calls[0][1].storage_path,'projects/p1/drawings/r1/a.pdf');
 assert.equal(result.status,'uploaded');
});

test('does not upload if metadata creation fails or returns no identity',async()=>{
 let uploads=0;
 const run=createMetadataFirstUpload({createMetadata:async()=>({}),uploadFile:async()=>{uploads++;}});
 await assert.rejects(()=>run({metadata:{},storagePath:'x'}),/no record identity/);
 assert.equal(uploads,0);
});

test('retains metadata identity and invokes reconciliation callback on storage failure',async()=>{
 let reconciliation;
 const failure=new Error('storage unavailable');
 const run=createMetadataFirstUpload({
  createMetadata:async row=>({id:'r2',...row}),
  uploadFile:async()=>{throw failure;},
  onUploadFailure:async context=>{reconciliation=context;}
 });
 await assert.rejects(()=>run({metadata:{title:'Report'},storagePath:'projects/p1/weekly_reports/r2/a.pdf'}),error=>{
  assert.equal(error.metadataRecord.id,'r2');
  assert.equal(error.storagePath,'projects/p1/weekly_reports/r2/a.pdf');
  return error===failure;
 });
 assert.equal(reconciliation.metadata.id,'r2');
});
