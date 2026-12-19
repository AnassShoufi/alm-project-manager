import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createAlmStorage} from './supabase-storage.mjs';

test('cut TCP during upload and after storage accepts the file',async t=>{
 const bytes=Buffer.alloc(2**21,123), file=new File([bytes],'new.pdf');
 const objects=new Map();
 let partial=true;
 const server=createServer((req,res)=>{
  const key=req.url.slice(1);
  if(req.method==='GET'){
   if(!objects.has(key))res.writeHead(404);
   return res.end(objects.get(key));
  }
  req.on('error',()=>{});
  const chunks=[];
  req.on('data',chunk=>{
   if(partial)return req.socket.destroy();
   chunks.push(chunk);
  });
  req.on('end',()=>{
   if(!partial)objects.set(key,Buffer.concat(chunks));
   req.socket.destroy();
  });
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 t.after(()=>{server.closeAllConnections();server.close()});
 const url='http://127.0.0.1:'+server.address().port+'/';
 const store={
  async upload(path,body){await fetch(url+path,{method:'POST',body});throw Error('Expected disconnect')},
  async download(path){const r=await fetch(url+path);return r.ok?{data:await r.blob()}:{error:Error('Missing')}}
 };
 const storage=createAlmStorage({client:{storage:{from:()=>store}},
  getProfile:()=>({user_id:'qa',role:'super_admin',is_active:true})});
 for(const module of ['documents','drawings','weekly_reports','boq','payments','variations']){
  objects.clear();
  const options={projectId:'qa',module,recordId:'r',file,versioned:true};
  partial=true;
  await assert.rejects(storage.uploadProjectFile(options),/fetch failed/);
  assert.equal(objects.size,0);
  partial=false;
  const result=await storage.uploadProjectFile(options);
  assert.equal(result.verifiedAfterDisconnect,true);
  assert.deepEqual(objects.get(result.path),bytes);
  assert.equal(objects.size,1);
 }
});
