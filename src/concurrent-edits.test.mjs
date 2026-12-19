import test from 'node:test';
import assert from 'node:assert/strict';
import {createAlmRepository} from './supabase-repository.mjs';
import {commitUpload} from './attachment-commit.mjs';

const session=(db,role)=>createAlmRepository({
 getProfile:()=>({role,is_active:true,user_id:role}),
 client:{from(table){
  const match={};
  let patch,remove=false;
  const q={
   select(){return q},eq(k,v){assert.notEqual(v,null);match[k]=v;return q},
   is(k,v){assert.equal(v,null);match[k]=v;return q},
   order(){return q},range(){return q},single(){return q},
   update(value){patch=value;return q},delete(){remove=true;return q},
   then(resolve){
    const rows=(db[table]||[]).filter(r=>Object.entries(match).every(([k,v])=>r[k]===v));
    if(!patch&&!remove)return resolve({data:structuredClone(rows),count:rows.length});
    if(rows.length!==1)return resolve({error:{code:'PGRST116'}});
    const [row]=rows;
    if(remove)db[table].splice(db[table].indexOf(row),1);
    else Object.assign(row,patch);
    resolve({data:structuredClone(row)});
   }
  };
  return q;
 }}
});
const common={id:'r',project_id:'p',created_at:'2026-12-19T12:00:00Z'};
const file={...common,file_name:'quote.pdf',file_type:'application/pdf',folder_id:null,storage_path:null,
 uploaded_by:null,uploaded_date:null};
const folder={...common,name:'Initial',parent_id:null};
for(const table of ['boq_files','report_files','document_folders','drawing_folders','report_folders','boq_folders']){
 test(table+' allows only one of two writes from the same snapshot',async()=>{
  const isFile=table.endsWith('_files'),key=isFile?'storage_path':'name';
  const row=isFile?{...file,title:'Report',legacy_id:null,legacy_file_id:null}:{...folder};
  const db={[table]:[row]},a=session(db,'project_manager'),b=session(db,'full_access');
  await Promise.all([a,b].map(s=>s.listProject(table,'p')));
  const writes=await Promise.allSettled([a,b].map((s,i)=>s.updateProject(table,'p','r',{[key]:'new'+i})));
  const winner=writes.findIndex(r=>r.status==='fulfilled');
  assert.equal(writes.filter(r=>r.status==='fulfilled').length,1);
  assert.equal(row[key],'new'+winner);
  const loser=[b,a][winner];
  await loser.listProject(table,'p');
  await assert.rejects(loser.deleteProject(table,'p','r'),{code:'ALM_WRITE_CONFLICT'});
  await [a,b][winner].updateProject(table,'p','r',{[key]:'again'});
  assert.equal(row[key],'again');
 });
}
test('a blind BOQ deletion without an original snapshot is rejected',async()=>{
 const db={boq_files:[{...file}]};
 await assert.rejects(session(db,'project_manager').deleteProject('boq_files','p','r'),/Load this record/);
 assert.equal(db.boq_files.length,1);
});
test('same-name upload conflict removes only the losing object',async()=>{
 const db={boq_files:[{...file}]},a=session(db,'project_manager'),b=session(db,'full_access');
 await Promise.all([a,b].map(s=>s.listProject('boq_files','p')));
 const target={module:'boq',projectId:'p',recordId:'r'};
 const removed=[],storage={removeProjectFile:async args=>removed.push(args)};
 const paths=['A','B'].map(id=>'projects/p/boq/r/'+id+'/quote.pdf');
 const results=await Promise.allSettled([a,b].map((r,i)=>commitUpload(storage,target,paths[i],
  ()=>r.updateProject('boq_files','p','r',{storage_path:paths[i]}))));
 const winner=results.findIndex(r=>r.status==='fulfilled');
 assert.equal(db.boq_files[0].storage_path,paths[winner]);
 assert.deepEqual(removed,[{...target,storagePath:paths[1-winner]}]);
});
test('a lost response must never trigger an object delete',async()=>{
 const storage={removeProjectFile:()=>assert.fail('unexpected cleanup')};
 await assert.rejects(commitUpload(storage,{},'new',async()=>{throw Error('timeout')}),/timeout/);
});
test('renaming a document folder excludes its immutable id and keeps the parent',async()=>{
 const db={document_folders:[{...folder,parent_id:'parent'}]},repo=session(db,'project_manager');
 const p={id:1,_supabaseId:'p'},errors=[];
 globalThis.window={almRuntime:{getRepository:()=>repo,getStorage:()=>({})},almSession:{},projects:[p],
  addEventListener(){},dispatchEvent:e=>errors.push(e.detail),
  renameDocumentsFolder(){p.documentsFolders[0].name='Renamed'}};
 await import('./supabase-documents-drawings-bridge.mjs');
 await new Promise(resolve=>setImmediate(resolve));
 await window.renameDocumentsFolder(1,'r');
 assert.deepEqual(errors,[]);
 assert.deepEqual(db.document_folders[0],{...folder,name:'Renamed',parent_id:'parent'});
});
