// Separate from the replaceable project cache. Never replay edits on sign-in.
export function createRecovery({tables,retry}){
 const tab=crypto.randomUUID(),ids=new WeakMap();
 let panel;
 const uid=()=>window.almSession?.profile?.user_id;
 const prefix=()=> 'alm_recovery:'+uid()+':';
 const projectFor=id=>(window.projects||[]).find(p=>p._supabaseId===id);
 const entries=()=>{
  const found=[];
  if(!uid()||typeof localStorage==='undefined')return found;
  for(let i=0;i<localStorage.length;i++){
   const key=localStorage.key(i);
   if(!key?.startsWith(prefix()))continue;
   const raw=localStorage.getItem(key);
   let draft;
   try{draft=JSON.parse(raw);}catch{continue;}
   if(!draft?.row||typeof draft.row!=='object')continue;
   const project=projectFor(draft.pid);
   if(project&&draft.owner===uid()&&tables.includes(draft.table))found.push({key,raw,draft,project});
  }
  return found;
 };
 function stage(project,table,row,original){
  if(!uid()||!project._supabaseId||typeof localStorage==='undefined')return null;
  const id=row._almSupabaseId||row.id;
  const scope=prefix()+tab+':'+project._supabaseId+':'+table+':';
  const key=ids.get(row)?.startsWith(scope)?ids.get(row):scope+encodeURIComponent(id);
  ids.set(row,key);
  const existing=localStorage.getItem(key);
  const baseline=existing?JSON.parse(existing).baseline:original?JSON.parse(original):null;
  const raw=JSON.stringify({owner:uid(),pid:project._supabaseId,table,baseline,row,savedAt:new Date().toISOString()});
  localStorage.setItem(key,raw);
  return {key,raw,baseline,existing:!!existing};
 }
 function clear(entry){
  if(entry&&localStorage.getItem(entry.key)===entry.raw)localStorage.removeItem(entry.key);
 }
 async function recover(entry){
  const session=window.almSession;
  const {draft,raw,key,project}=entry;
  const valid=()=>session===window.almSession&&draft.owner===uid()&&projectFor(draft.pid)===project&&localStorage.getItem(key)===raw;
  const run=async()=>{
   if(!valid())throw Error('Draft or account changed. Reopen the draft.');
   if(globalThis.navigator?.onLine===false)throw Error('Reconnect before retrying.');
   await retry(project,draft,valid);
   if(!valid())throw Error('Draft changed during save. Review it again.');
   clear(entry);
  };
  if(globalThis.navigator?.locks)await navigator.locks.request(key,run);
  else await run();
 }
 function show(reason){
  if(!globalThis.document?.createElement)return;
  panel?.remove();panel=null;
  let list;
  try{list=entries();}catch(e){console.warn('Cannot read pending drafts',e);return;}
  if(!list.length)return;
  const host=document.querySelector('main')||document.body;
  panel=document.createElement('details');
  panel.style.cssText='padding:12px 16px;margin:8px;background:#fff7e6;color:#743e06;border:1px solid #dbad57;border-radius:10px;font:14px system-ui';
  const title=document.createElement('summary');
  panel.open=typeof reason==='string';
  title.textContent=(panel.open?'Cloud save failed. '+reason+' · ':'')+list.length+' pending local draft(s) · Review before saving to Supabase';
  title.style.cursor='pointer';panel.append(title);
  for(const entry of list){
   const {project,draft}=entry;
   const line=document.createElement('div'),label=document.createElement('p');
   label.textContent=project.name+' / '+draft.table.replaceAll('_',' ')+' / '+draft.row.id+' · '+new Date(draft.savedAt).toLocaleString();
   const preview=document.createElement('pre');
   preview.style.cssText='max-height:175px;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere';
   preview.textContent=JSON.stringify(draft.row,(k,v)=>k.startsWith('_alm')||/^(fileData|invoiceFileData)$/.test(k)?undefined:v,2);
   const save=document.createElement('button'),discard=document.createElement('button');
   save.textContent='Retry save';discard.textContent='Discard draft';
   for(const button of [save,discard])button.style.cssText='padding:7px 12px;margin:5px;cursor:pointer';
   save.onclick=async()=>{
    save.disabled=discard.disabled=true;
    try{await recover(entry);show();alert('Cloud save confirmed. Refresh to display the latest project data.');}
    catch(e){alert('Draft retained. '+e.message);save.disabled=discard.disabled=false;}
   };
   discard.onclick=()=>{if(confirm('Discard this local draft? No cloud record will be changed.')){clear(entry);show();}};
   line.append(label,preview,save,discard);panel.append(line);
  }
  host.prepend(panel);
  return true;
 }
 window.addEventListener('alm:signed-out',()=>{panel?.remove();panel=null;});
 window.addEventListener('online',show);
 return {stage,clear,entries,recover,show};
}
