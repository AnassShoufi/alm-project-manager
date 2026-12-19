// Private ALM Storage adapter. No public URLs; paths are generated and scoped by project/tender UUID.
import {canAccess} from './supabase-auth-gateway.mjs';
const MODULE_BUCKETS=Object.freeze({
 documents:'documents',drawings:'drawings',boq:'boq',weekly_reports:'weekly_reports',
 payments:'payments',variations:'variations',subcontractors:'subcontractors'
});
const TENDER_MODULE='tenders';
function safeSegment(v,label){
 const s=String(v??'').trim();
 if(!s||s==='.'||s==='..'||s.includes('/')||s.includes('\\')||/[\u0000-\u001f]/.test(s))throw new Error('Invalid '+label+'.');
 return s.replace(/[^a-zA-Z0-9._-]/g,'_').slice(0,120);
}
function allowed(profile,module,action){if(!canAccess(profile,module,action))throw new Error('Permission denied: '+module+'.'+action);}
function resultOrThrow(r){if(r.error)throw r.error;return r.data;}
export function createAlmStorage({client,getProfile,bucket='alm-files'}={}){
 if(!client?.storage?.from)throw new Error('Initialized Supabase Storage client is required.');
 if(typeof getProfile!=='function')throw new Error('Live profile provider is required.');
 const store=client.storage.from(bucket);
 const profile=()=>{const p=getProfile();if(!p)throw new Error('No authenticated ALM profile.');return p;};
 function projectPath(projectId,module,recordId,fileName,attachmentId=null){
  if(!MODULE_BUCKETS[module])throw new Error('Unsupported project file module.');
  const pid=safeSegment(projectId,'project UUID'),rid=safeSegment(recordId,'record UUID'),name=safeSegment(fileName,'file name');
  const attachment=attachmentId?'/'+safeSegment(attachmentId,'attachment ID'):'';
  return 'projects/'+pid+'/'+module+'/'+rid+attachment+'/'+name;
 }
 function tenderPath(tenderId,folderId,fileName){
  const tid=safeSegment(tenderId,'tender UUID'),fid=safeSegment(folderId,'tender folder ID'),name=safeSegment(fileName,'file name');
  return 'tenders/'+tid+'/'+fid+'/'+name;
 }
 function getProjectFilePath({projectId,module,recordId,fileName}={}){return projectPath(projectId,module,recordId,fileName);}
 function getTenderFilePath({tenderId,folderId,fileName}={}){return tenderPath(tenderId,folderId,fileName);}
 async function uploadProjectFile({projectId,module,recordId,attachmentId=null,file,contentType,upsert=false,versioned=false}={}){
  const p=profile();allowed(p,module,'upload');
  if(!file||typeof file.size!=='number'||typeof file.name!=='string')throw new Error('A browser File/Blob with a name is required.');
  if(file.size<=0)throw new Error('Empty files cannot be uploaded.');
  // A replacement must not overwrite the active object before the metadata commit.
  const path=projectPath(projectId,module,recordId,file.name,versioned?crypto.randomUUID():attachmentId);
  if(versioned)upsert=false;
  let result;
  try{
   result=await store.upload(path,file,{upsert:Boolean(upsert),contentType:contentType||file.type||'application/octet-stream'});
  }catch(error){result={error};}
  const {data,error}=result;
  // A lost response can hide a successful write. Only reconcile a fresh,
  // immutable path owned by this attempt. Never accept size alone.
  if(error && versioned && file instanceof Blob && typeof store.download==='function'){
   const owner=p.user_id;
   const active=()=>owner && getProfile()?.user_id===owner && canAccess(getProfile(),module,'upload');
   const status=Number(error.statusCode||error.status);
   if(active() && (!status || status===408 || status>=500)){
    try{
     const read=await store.download(path);
     if(!read.error && read.data instanceof Blob && read.data.size===file.size){
      const chunk=1024*1024;
      for(let i=0;i<file.size;i+=chunk){
       const [a,b]=await Promise.all([file,read.data].map(x=>x.slice(i,i+chunk).arrayBuffer()));
       const bytes=new Uint8Array(b);
       if(a.byteLength!==b.byteLength || new Uint8Array(a).some((v,j)=>v!==bytes[j]))throw error;
      }
      if(active())return {path,data:{path},alreadyExists:false,verifiedAfterDisconnect:true};
     }
    }catch{ /* Preserve the original failure if the read cannot confirm the upload. */ }
   }
  }
  if(error){
   // A retry for the same immutable local attachment ID may encounter the object
   // created by the previous attempt. Treat only this exact-path conflict as success.
   const message=String(error.message||'').toLowerCase();
   if(!versioned && attachmentId && (error.statusCode===409 || error.status===409 || error.error==='Duplicate' || message.includes('resource already exists') || message.includes('already exists')))
    return {path,data:null,alreadyExists:true};
   throw error;
  }
  return {path,data,alreadyExists:false};
 }
 function existingPath(projectId,module,recordId,fileName,attachmentId,storagePath){
  if(storagePath==null)return projectPath(projectId,module,recordId,fileName,attachmentId);
  if(!['documents','drawings','weekly_reports','boq','payments','variations'].includes(module))throw new Error('Unsupported stored path module.');
  const prefix='projects/'+safeSegment(projectId,'project UUID')+'/'+module+'/'+safeSegment(recordId,'record ID')+'/';
  const parts=String(storagePath).slice(prefix.length).split('/');
  if(!String(storagePath).startsWith(prefix)||parts.length>2||parts.some(s=>!s||s==='.'||s==='..'||!/^[a-zA-Z0-9._-]+$/.test(s)))
   throw new Error('Invalid stored attachment path for this project and record.');
  return storagePath;
 }
 function readPath(args){
  const {projectId,module,recordId,fileName,attachmentId,storagePath,projectName,folderId}=args;
  const legacyModule=module==='weekly_reports'?'Reports':module==='boq'?'BOQ':null;
  if(legacyModule && storagePath && !storagePath.startsWith('projects/')){
   safeSegment(projectId,'project UUID');
   safeSegment(recordId,'record UUID');
   const parts=storagePath.split('/');
   if(parts.length!==4 || !projectName || parts[0]!==projectName || parts[1]!==legacyModule ||
      parts[2]!==String(folderId??'root') || !fileName ||
      !(parts[3]===fileName || parts[3].replace(/^\d+_/,'')===fileName) ||
      parts.some(s=>!s || s==='.' || s==='..' || /[\\%?#\x00-\x1f]/.test(s)))
     throw new Error('Invalid legacy file reference.');
   return storagePath;
  }
  return existingPath(projectId,module,recordId,fileName,attachmentId,storagePath);
 }
 async function downloadProjectFile(args={}){
  const {module}=args;
  allowed(profile(),module,'view');const path=readPath(args);
  const {data,error}=await store.download(path);if(error)throw error;return {path,file:data};
 }
 async function removeProjectFile({projectId,module,recordId,attachmentId=null,fileName,storagePath}={}){
  allowed(profile(),module,'delete');const path=existingPath(projectId,module,recordId,fileName,attachmentId,storagePath);
  return resultOrThrow(await store.remove([path]));
 }
 async function uploadTenderFile({tenderId,folderId,file,contentType,upsert=false}={}){
  allowed(profile(),TENDER_MODULE,'add');
  if(!file||typeof file.size!=='number'||typeof file.name!=='string'||file.size<=0)throw new Error('A non-empty browser File/Blob is required.');
  const path=tenderPath(tenderId,folderId,file.name);
  let result;
  try{
   result=await store.upload(path,file,{upsert:Boolean(upsert),contentType:contentType||file.type||'application/octet-stream'});
  }catch(error){result={error};}
  const {data,error}=result;
  // A lost response can hide a successful write. Only reconcile a fresh,
  // immutable path owned by this attempt. Never accept size alone.
  if(error && versioned && file instanceof Blob && typeof store.download==='function'){
   const owner=p.user_id;
   const active=()=>owner && getProfile()?.user_id===owner && canAccess(getProfile(),module,'upload');
   const status=Number(error.statusCode||error.status);
   if(active() && (!status || status===408 || status>=500)){
    try{
     const read=await store.download(path);
     if(!read.error && read.data instanceof Blob && read.data.size===file.size){
      const chunk=1024*1024;
      for(let i=0;i<file.size;i+=chunk){
       const [a,b]=await Promise.all([file,read.data].map(x=>x.slice(i,i+chunk).arrayBuffer()));
       const bytes=new Uint8Array(b);
       if(a.byteLength!==b.byteLength || new Uint8Array(a).some((v,j)=>v!==bytes[j]))throw error;
      }
      if(active())return {path,data:{path},alreadyExists:false,verifiedAfterDisconnect:true};
     }
    }catch{ /* Preserve the original failure if the read cannot confirm the upload. */ }
   }
  }
  if(error)throw error;return {path,data};
 }
 async function downloadTenderFile({tenderId,folderId,fileName}={}){
  allowed(profile(),TENDER_MODULE,'view');const path=tenderPath(tenderId,folderId,fileName);
  const {data,error}=await store.download(path);if(error)throw error;return {path,file:data};
 }
 return Object.freeze({bucket,getProjectFilePath,getTenderFilePath,uploadProjectFile,downloadProjectFile,removeProjectFile,uploadTenderFile,downloadTenderFile});
}
