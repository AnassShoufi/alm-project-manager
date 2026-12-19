import test from 'node:test';import assert from 'node:assert/strict';
import {createAlmStorage} from './supabase-storage.mjs';
const wael={user_id:'3146d9b3-9613-4a1a-bc39-b1d50774c0c9',role:'full_access',is_active:true};
const shadi={user_id:'0ef84f74-59d4-49d2-a4cb-8f1971ae609c',role:'full_access',is_active:true};
function mockStorage(){const calls=[];const store={upload:async(...a)=>{calls.push(['upload',...a]);return {data:{path:a[0]},error:null}},download:async(...a)=>{calls.push(['download',...a]);return {data:{blob:true},error:null}},remove:async(...a)=>{calls.push(['remove',...a]);return {data:[],error:null}}};return {calls,client:{storage:{from:(bucket)=>{calls.push(['bucket',bucket]);return store}}}}}
test('project file uploads use a generated project-scoped private path',async()=>{const m=mockStorage();const s=createAlmStorage({client:m.client,getProfile:()=>wael});const r=await s.uploadProjectFile({projectId:'project-uuid',module:'drawings',recordId:'drawing-uuid',file:{name:'A-101.pdf',size:10,type:'application/pdf'}});assert.equal(r.path,'projects/project-uuid/drawings/drawing-uuid/A-101.pdf');assert.equal(s.getProjectFilePath({projectId:'project-uuid',module:'drawings',recordId:'drawing-uuid',fileName:'A-101.pdf'}),r.path);assert.equal(m.calls[0][1],'alm-files')});
test('new attachment IDs isolate files with identical names and duplicate retries are idempotent',async()=>{const calls=[];const store={upload:async(path,file,options)=>{calls.push({path,options});if(calls.length===3)return {data:null,error:{statusCode:409,message:'The resource already exists'}};return {data:{path},error:null}}};const client={storage:{from:()=>store}};const s=createAlmStorage({client,getProfile:()=>wael});const file={name:'same.pdf',size:10,type:'application/pdf'};const first=await s.uploadProjectFile({projectId:'p1',module:'documents',recordId:'r1',attachmentId:'att-1',file});const second=await s.uploadProjectFile({projectId:'p1',module:'documents',recordId:'r1',attachmentId:'att-2',file});const retry=await s.uploadProjectFile({projectId:'p1',module:'documents',recordId:'r1',attachmentId:'att-2',file});assert.notEqual(first.path,second.path);assert.equal(retry.path,second.path);assert.equal(retry.alreadyExists,true);assert.equal(calls[0].options.upsert,false)});
test('unsafe path segments are rejected before storage access',async()=>{const m=mockStorage();const s=createAlmStorage({client:m.client,getProfile:()=>wael});await assert.rejects(()=>s.uploadProjectFile({projectId:'../escape',module:'drawings',recordId:'d1',file:{name:'x.pdf',size:1}}),/Invalid project UUID/);assert.equal(m.calls.length,1)});
test('Shadi cannot access tender files',async()=>{const m=mockStorage();const s=createAlmStorage({client:m.client,getProfile:()=>shadi});await assert.rejects(()=>s.downloadTenderFile({tenderId:'t1',folderId:'f1',fileName:'x.pdf'}),/Permission denied/);assert.equal(m.calls.length,1)});
test('tender file deletion is not exposed',()=>{const m=mockStorage();const s=createAlmStorage({client:m.client,getProfile:()=>wael});assert.equal(s.removeTenderFile,undefined)});
test('project file deletion is subject to module delete permission',async()=>{const m=mockStorage();const s=createAlmStorage({client:m.client,getProfile:()=>wael});const r=await s.removeProjectFile({projectId:'p1',module:'drawings',recordId:'d1',fileName:'a.pdf'});assert.deepEqual(r,[]);assert.ok(m.calls.some(x=>x[0]==='remove'))});

test('attachment-scoped project files can be downloaded and removed using the same generated path',async()=>{const m=mockStorage();const s=createAlmStorage({client:m.client,getProfile:()=>wael});const args={projectId:'p1',module:'documents',recordId:'r1',attachmentId:'att-9',fileName:'spec.pdf'};const expected='projects/p1/documents/r1/att-9/spec.pdf';const downloaded=await s.downloadProjectFile(args);assert.equal(downloaded.path,expected);await s.removeProjectFile(args);assert.deepEqual(m.calls.filter(x=>x[0]==='download'||x[0]==='remove').map(x=>x[1]),[expected, [expected]]);});
test('attachment path segments are validated for download and removal',async()=>{const m=mockStorage();const s=createAlmStorage({client:m.client,getProfile:()=>wael});await assert.rejects(()=>s.downloadProjectFile({projectId:'p1',module:'documents',recordId:'r1',attachmentId:'../other',fileName:'x.pdf'}),/Invalid attachment ID/);await assert.rejects(()=>s.removeProjectFile({projectId:'p1',module:'documents',recordId:'r1',attachmentId:'../other',fileName:'x.pdf'}),/Invalid attachment ID/);assert.equal(m.calls.filter(x=>x[0]==='download'||x[0]==='remove').length,0);});

test('resolve both stored layouts and reject paths outside the selected record',async()=>{
 const m=mockStorage(),s=createAlmStorage({client:m.client,getProfile:()=>wael});
 for(const module of ['documents','drawings']){
  const args={projectId:'p',module,recordId:'r',attachmentId:'r',fileName:'renamed.pdf'};
  for(const suffix of ['file.pdf','old-id/file.pdf']){
   const storagePath='projects/p/'+module+'/r/'+suffix;
   await s.downloadProjectFile({...args,storagePath});
   assert.equal(m.calls.at(-1)[1],storagePath);
   await s.removeProjectFile({...args,storagePath});
   assert.deepEqual(m.calls.at(-1)[1],[storagePath]);
  }
  for(const storagePath of ['projects/q/'+module+'/r/file.pdf','projects/p/'+module+'/r2/file.pdf','projects/p/'+module+'/r/../file.pdf','projects/p/'+module+'/r/%2e%2e/file.pdf','projects/p/boq/r/file.pdf']){
   const before=m.calls.length;
   await assert.rejects(s.downloadProjectFile({...args,storagePath}));
   await assert.rejects(s.removeProjectFile({...args,storagePath}));
   assert.equal(m.calls.length,before);
  }
 }
});

test('legacy report and BOQ downloads preserve the original object key and validate its scope',async()=>{
 const m=mockStorage(),s=createAlmStorage({client:m.client,getProfile:()=>wael});
 for(const [module,folder] of [['weekly_reports','Reports'],['boq','BOQ']]){
  const storagePath='Project A/'+folder+'/root/01_File (1).pdf';
  const args={projectId:'p',projectName:'Project A',recordId:'r',folderId:null,module,storagePath,fileName:'File (1).pdf'};
  await s.downloadProjectFile(args);
  assert.equal(m.calls.at(-1)[1],storagePath);
  for(const override of [{projectName:'Other'},{folderId:'private'},{fileName:'other.pdf'},{storagePath:'Project A/'+folder+'/root/../file.pdf'}]){
   await assert.rejects(s.downloadProjectFile({...args,...override}));
  }
  await assert.rejects(s.removeProjectFile(args));
 }
});

test('a lost response is recovered only after a byte-for-byte read of this version',async()=>{
 const file=new File([new Uint8Array(1048577)],'report.pdf');
 const args={projectId:'p',module:'documents',recordId:'r',file,versioned:true};
 let sent,remote=file,profile=wael,reads=0;
 const error=new TypeError('network lost');
 const store={async upload(path){sent=path;throw error},async download(path){
  reads++;assert.equal(path,sent);return {data:remote};
 }};
 const adapter=createAlmStorage({client:{storage:{from:()=>store}},getProfile:()=>profile});
 const result=await adapter.uploadProjectFile(args);
 assert.equal(result.path,sent);assert.equal(result.verifiedAfterDisconnect,true);
 remote=new Blob([file.slice(0,-1),'x']);
 await assert.rejects(adapter.uploadProjectFile(args),e=>e===error);
 store.download=async()=>{throw Error('still offline')};
 await assert.rejects(adapter.uploadProjectFile(args),e=>e===error);
 store.download=async()=>{profile=shadi;return {data:file}};
 await assert.rejects(adapter.uploadProjectFile(args),e=>e===error);
 store.upload=async()=>({error:{status:403,message:'denied'}});
 store.download=async()=>{reads++;return {data:file}};
 await assert.rejects(adapter.uploadProjectFile(args),e=>e.status===403);
 assert.equal(reads,2);
});
test('tender upload errors propagate unchanged outside project recovery',async()=>{
 const error=Error('offline');
 const client={storage:{from:()=>({upload:async()=>({error})})}};
 const adapter=createAlmStorage({client,getProfile:()=>wael});
 await assert.rejects(adapter.uploadTenderFile({tenderId:'t',folderId:'f',file:new File(['x'],'x.pdf')}),e=>e===error);
});
