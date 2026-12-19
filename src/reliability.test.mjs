import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import {createAlmRepository} from './supabase-repository.mjs';
import {createAlmStorage} from './supabase-storage.mjs';
const profile={role:'super_admin',is_active:true,user_id:'admin'};
const getProfile=()=>profile;
function fixture(rows){
 const calls=[];
 const client={from(table){
  const f={}, order=[];
  let patch,remove=false,start=0,end=99;
  const q={
   insert(){return q},select(){return q},eq(k,v){f[k]=v;return q},
   order(col){order.push(col);return q},range(a,b){start=a;end=Math.min(a+99,b);return q},
   update(p){patch=p;return q},delete(){remove=true;return q},single(){return q},
   then(resolve){
    calls.push({table,f,order,start,end});
    const hits=rows.filter(r=>Object.entries(f).every(([k,v])=>r[k]===v));
    if(!patch&&!remove)return resolve({data:structuredClone(hits.slice(start,end+1)),count:hits.length});
    if(hits.length!==1)return resolve({error:{code:'PGRST116'}});
    const row=hits[0];
    if(remove)rows.splice(rows.indexOf(row),1);
    else Object.assign(row,patch,{updated_at:String(Number(row.updated_at)+1)});
    resolve({data:{...row}});
   }
  };return q;
 }};
 return {calls,session:()=>createAlmRepository({client,getProfile})};
}
test('pagination respects small server caps, deterministic order, project and explicit limits',async()=>{
 const db=fixture(Array.from({length:517},(_,id)=>({id,project_id:id===3?'x':'p'})));
 const r=db.session();
 const list=await r.listProject('equipment','p',{orderBy:'created_at'});
 assert.equal(list.length,516);
 assert.equal(db.calls.length,6);
 assert.deepEqual(db.calls[0].order,['created_at','id']);
 assert.equal((await r.listProjects()).length,517);
 assert.equal((await r.listProject('equipment','p',{limit:133})).length,133);
});
test('two sessions cannot silently overwrite the same master record',async()=>{
 const rows=[{id:'p',updated_at:'1',name:'initial'}];
 const db=fixture(rows),a=db.session(),b=db.session();
 await Promise.all([a.listProjects(),b.listProjects()]);
 await a.updateProjectMaster('p',{name:'first'});
 await a.updateProjectMaster('p',{name:'second'});
 await b.listProjects();
 await assert.rejects(b.updateProjectMaster('p',{name:'stale'}),/not applied/);
 assert.equal(rows[0].name,'second');
});
test('stale update and delete fail on a payment while current deletion succeeds',async()=>{
 const rows=[{id:'r',project_id:'p',updated_at:'1'}];
 const db=fixture(rows),a=db.session(),b=db.session();
 await Promise.all([a.listProject('payments','p'),b.listProject('payments','p')]);
 await a.updateProject('payments','p','r',{amount:100});
 await assert.rejects(b.updateProject('payments','p','r',{amount:12}),/not applied/);
 await assert.rejects(b.deleteProject('payments','p','r'),/not applied/);
 assert.equal(rows.length,1);
 await a.deleteProject('payments','p','r');
 assert.equal(rows.length,0);
});
test('offline writes stop before submission',async()=>{
 const d=Object.getOwnPropertyDescriptor(globalThis,'navigator'),db=fixture([]);
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{onLine:false}});
 try{
  await assert.rejects(db.session().createProject({name:'offline'}),/Offline/);
  assert.equal(db.calls.length,0);
 }finally{if(d)Object.defineProperty(globalThis,'navigator',d);else delete globalThis.navigator;}
});
test('identical filenames use independent paths during replacement',async()=>{
 const store={upload:async(path,file,options)=>{assert.equal(options.upsert,false);return {data:{path}}}};
 const s=createAlmStorage({client:{storage:{from:()=>store}},getProfile});
 const opts={module:'drawings',projectId:'p',recordId:'r',file:{name:'a.pdf',size:9},versioned:true,upsert:true};
 const first=await s.uploadProjectFile(opts),next=await s.uploadProjectFile(opts);
 assert.notEqual(first.path,next.path);
});
function backupFixture(){
 const map=new Map([['alm_projects:admin','[1]'],['alm_projects:other','[2]'],['other','private']]);
 const code=fs.readFileSync(new URL('./alm-browser-backup.js',import.meta.url),'utf8');
 const scope={window:{almSession:{profile}},crypto,TextEncoder,Blob,File,atob,btoa,
  document:{getElementById:()=>({addEventListener(){}})},indexedDB:{databases:async()=>[]},
  localStorage:{get length(){return map.size},key:i=>[...map.keys()][i],getItem:k=>map.get(k)??null,
   setItem(k,v){if(k==='alm_fail')throw Error('Quota');map.set(k,v)},removeItem:k=>map.delete(k)}};
 vm.runInNewContext(code.slice(0,code.lastIndexOf('})();'))+'window.api={createBackupObject,verifyBackup,applyRestore,packValue,unpackValue};})();',scope);
 return {map,...scope.window.api};
}
test('browser export verifies integrity, omits other project caches and preserves unrelated keys',async()=>{
 const b=backupFixture(),data=await b.createBackupObject();
 assert.deepEqual(Object.keys(data.localStorage),['alm_projects:admin']);
 b.map.set('alm_new','new');b.map.set('alm_projects:admin','changed');
 await b.applyRestore(JSON.parse(JSON.stringify(data)));
 assert.equal(b.map.get('alm_new'),'new');
 assert.equal(b.map.get('alm_projects:admin'),'[1]');
 data.localStorage['alm_projects:admin']='bad';
 await assert.rejects(b.applyRestore(data),/checksum/);
 assert.equal(b.map.get('alm_projects:admin'),'[1]');
});
test('local rollback preserves prior values on quota failure',async()=>{
 const b=backupFixture();
 const data={format:'ALM_ERP_FULL_BACKUP',formatVersion:1,indexedDB:[],localStorage:{alm_added:'ok','alm_projects:admin':'bad',alm_fail:'err'}};
 await assert.rejects(b.applyRestore(data),/Quota/);
 assert.equal(b.map.get('alm_projects:admin'),'[1]');
 assert.equal(b.map.has('alm_added'),false);
});
test('binary browser backup round trip preserves file bytes and filename',async()=>{
 const b=backupFixture(),file=new File([new Uint8Array([0,255,31])],'plan.pdf',{type:'application/pdf'});
 const restored=await b.unpackValue(JSON.parse(JSON.stringify(await b.packValue(file,new WeakSet()))));
 assert.equal(restored.name,file.name);
 assert.deepEqual([...new Uint8Array(await restored.arrayBuffer())],[0,255,31]);
});
test('files load once on demand, failed deletes retain cloud bytes and restore the row',async()=>{
 const calls=[],doc={id:'d',file_name:'plan.pdf',legacy_file_id:'f',storage_path:'projects/p/documents/d/f/plan.pdf'};
 const p={id:1,_supabaseId:'p'};
 let fail=true;
 const repo={listProject:async t=>t==='documents'?[doc]:[],async deleteProject(){
   calls.push('metadata');if(fail)throw Error('concurrent edit');
 }};
 const storage={async downloadProjectFile(){calls.push('read');return {file:new Blob(['file'])}},
  async removeProjectFile(){calls.push('remove')}};
 const listeners={};
 globalThis.window={almCurrentProjectId:()=>1,projects:[p],almSession:{profile},
   addEventListener:(n,f)=>listeners[n]=f,dispatchEvent(){},
   getDocumentFile:async()=>null,saveDocumentFile:async()=>{},
   deleteDocument:async()=>{p.documents=[]},
   almRuntime:{getStorage:()=>storage,getRepository:()=>repo}};
 try{
  await import('./supabase-documents-drawings-bridge.mjs?test=demand');
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(p.documents.length,1);assert.deepEqual(calls,[]);
  const results=await Promise.all([window.getDocumentFile('f'),window.getDocumentFile('f')]);
  assert.equal(await results[0].blob.text(),'file');
  assert.deepEqual(calls,['read']);
  await window.deleteDocument(1,'d');
  assert.deepEqual(calls,['read','metadata']);assert.equal(p.documents.length,1);
  fail=false;await window.deleteDocument(1,'d');
  assert.deepEqual(calls,['read','metadata','metadata','remove']);
  assert.equal(p.documents.length,0);
 }finally{delete globalThis.window;}
});
test('backup excludes foreign drafts and tenders without access and protects newer local drafts',async()=>{
 const b=backupFixture(),own='alm_recovery:admin:x';
 b.map.set(own,'old');
 b.map.set('alm_recovery:other:x','private');
 b.map.set('alm_tenders','restricted');
 const data=await b.createBackupObject();
 assert.deepEqual(Object.keys(data.localStorage),['alm_projects:admin',own]);
 b.map.set(own,'new');
 await assert.rejects(b.applyRestore(data),/different pending draft/);
 assert.equal(b.map.get(own),'new');
});
