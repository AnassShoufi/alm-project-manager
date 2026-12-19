// Supabase data access boundary for ALM ERP.
// All operations remain subject to database RLS; this module adds client-side deny-by-default checks.
import {canAccess} from './supabase-auth-gateway.mjs?v=classic-14';

const PROJECT_TABLES=Object.freeze({
 drawings:{module:'drawings',key:'id'},
 drawing_folders:{module:'drawings',key:'id'},
 documents:{module:'documents',key:'id'},
 document_folders:{module:'documents',key:'id'},
 boq_files:{module:'boq',key:'id'},
 boq_folders:{module:'boq',key:'id'},
 report_files:{module:'weekly_reports',key:'id'},
 report_folders:{module:'weekly_reports',key:'id'},
 weekly_reports:{module:'weekly_reports',key:'id'},
 equipment:{module:'equipment',key:'id'},
 manpower_records:{module:'manpower',key:'id'},
 payments:{module:'payments',key:'id'},
 variations:{module:'variations',key:'id'},
 variation_payment_stages:{module:'variations',key:'id'},
 subcontractors:{module:'subcontractors',key:'id'},
 project_todos:{module:'project_todos',key:'id'},
 project_progress_picture_links:{module:'progress_pictures',key:'id'}
});
const TENDER_TABLES=new Set(['tenders','tender_folders','tender_documents']);
function requireProjectId(id){if(typeof id!=='string'||!id.trim())throw new Error('A confirmed project UUID is required.');return id;}
function assertAllowed(profile,module,action){if(!canAccess(profile,module,action))throw new Error('Permission denied: '+module+'.'+action);}
function unwrap(result){if(result.error)throw result.error;return result.data;}
export function createAlmRepository({client,getProfile}={}){
 if(!client||typeof client.from!=='function')throw new Error('Initialized Supabase client is required.');
 if(typeof getProfile!=='function')throw new Error('A live authenticated profile provider is required.');
 const profile=()=>{const p=getProfile();if(!p)throw new Error('No authenticated ALM profile.');return p;};
 function tableConfig(table){const c=PROJECT_TABLES[table];if(!c)throw new Error('Table is not enabled in the ALM repository: '+table);return c;}
 // Keep the first observed version. Background reads must not silently rebase
 // an edit onto a newer row. Only a successful write advances its version.
 const versions=new Map();
 const rowKey=(table,id)=>JSON.stringify([table,String(id)]);
 // These tables lack updated_at. Match the original editable columns in the
 // UPDATE/DELETE statement itself, including null folder and attachment paths.
 const folderFields=['name','parent_id','created_at'];
 const fileFields=['file_name','file_type','folder_id','storage_path','uploaded_by','uploaded_date','created_at'];
 const compareFields=new Map([
  ...['document_folders','drawing_folders','boq_folders','report_folders'].map(name=>[name,folderFields]),
  ['boq_files',fileFields],['report_files',[...fileFields,'title','legacy_file_id','legacy_id']]
 ]);
 function remember(table,row,advance=false){
  if(row?.id==null)return row;
  const key=rowKey(table,row.id);
  if(!advance&&versions.has(key))return row;
  const fields=row.updated_at?['updated_at']:compareFields.get(table);
  if(fields?.every(field=>row[field]!==undefined)){
   versions.set(key,fields.map(field=>[field,row[field]]));
  }
  return row;
 }
 function online(){
  if(globalThis.navigator?.onLine===false)throw new Error('Offline. Cloud changes have not been saved. Reconnect before retrying.');
 }
 async function readPages(table,build,orderBy,ascending=true,limit=null){
  const out=[],seen=new Set();
  const cap=Number.isInteger(limit)&&limit>0?limit:Infinity;
  let total;
  while(out.length<cap){
   const size=Math.min(250,cap-out.length);
   let q=build(out.length===0?{count:'exact'}:{});
   if(orderBy)q=q.order(orderBy,{ascending});
   if(orderBy!=='id')q=q.order('id',{ascending:true});
   const paged=typeof q.range==='function';
   if(paged)q=q.range(out.length,out.length+size-1);
   else if(Number.isFinite(cap))q=q.limit(cap);
   const response=await q;
   const rows=unwrap(response);
   if(!Array.isArray(rows))throw Error('Invalid list response for '+table);
   if(Number.isInteger(response.count))total=response.count;
   for(const row of rows){
    if(row.id!=null && seen.has(row.id))throw Error('Records changed during loading. Refresh '+table+'.');
    if(row.id!=null)seen.add(row.id);
    out.push(row);
   }
   if(!paged || out.length>=total || (!rows.length && total==null) || (total==null && rows.length<size))break;
   if(!rows.length)throw Error('Incomplete result for '+table+'. Refresh before editing.');
  }
  return out.map(row=>remember(table,row));
 }
 async function change(table,id,query,remove=false){
  online();
  const key=rowKey(table,id),stamp=versions.get(key);
  if(!stamp&&compareFields.has(table))throw Error('Load this record before changing it. Refresh and retry.');
  for(const [field,value] of stamp||[]){
   query=value===null?query.is(field,null):query.eq(field,value);
  }
  const response=await query.select(remove?'id':'*').single();
  if(stamp && (response.error?.code==='PGRST116' || (!response.data && !response.error))){
   const error=Error('This record changed or is no longer accessible. Your change was not applied. Copy your edits and refresh before retrying.');
   if(response.error?.code==='PGRST116')error.code='ALM_WRITE_CONFLICT';
   throw error;
  }
  const row=unwrap(response);
  if(remove)versions.delete(key);
  else remember(table,row,true);
  return row;
 }
 async function insert(table,query){
  online();
  return remember(table,unwrap(await query.select('*').single()),true);
 }
 async function listProject(table,projectId,{columns='*',orderBy=null,ascending=true,limit=null}={}){
  const c=tableConfig(table),pid=requireProjectId(projectId);assertAllowed(profile(),c.module,'view');
  return readPages(table,opts=>client.from(table).select(columns,opts).eq('project_id',pid),orderBy,ascending,limit);
 }
 async function insertProject(table,projectId,payload){
  const c=tableConfig(table),pid=requireProjectId(projectId);assertAllowed(profile(),c.module,'add');
  if(!payload||typeof payload!=='object'||Array.isArray(payload))throw new Error('A record object is required.');
  if(payload.project_id&&payload.project_id!==pid)throw new Error('Payload project_id does not match the selected project.');
  const row={...payload,project_id:pid};
  return await insert(table,client.from(table).insert(row));
 }
 async function updateProject(table,projectId,rowId,patch){
  const c=tableConfig(table),pid=requireProjectId(projectId);assertAllowed(profile(),c.module,'edit');
  if(!rowId)throw new Error('Record UUID is required.');
  if(!patch||typeof patch!=='object'||Array.isArray(patch)||'id'in patch||'project_id'in patch)throw new Error('Patch must not change id or project_id.');
  return await change(table,rowId,client.from(table).update(patch).eq(c.key,rowId).eq('project_id',pid));
 }
 async function deleteProject(table,projectId,rowId){
  const c=tableConfig(table),pid=requireProjectId(projectId);assertAllowed(profile(),c.module,'delete');
  if(!rowId)throw new Error('Record UUID is required.');
  return change(table,rowId,client.from(table).delete().eq(c.key,rowId).eq('project_id',pid),true);
 }
 async function verifyParent(table,parentId,projectId){
  const pid=requireProjectId(projectId);if(!parentId)throw new Error('Parent UUID is required.');
  const row=unwrap(await client.from(table).select('id').eq('id',parentId).eq('project_id',pid).maybeSingle());
  if(!row)throw new Error('Parent record does not belong to the selected project.');
  return row;
 }
 async function listSubcontractorWorkItems(projectId,subcontractorId){
  const pid=requireProjectId(projectId);assertAllowed(profile(),'subcontractors','view');await verifyParent('subcontractors',subcontractorId,pid);
  return readPages('subcontractor_work_items',opts=>client.from('subcontractor_work_items').select('*',opts).eq('subcontractor_id',subcontractorId),'created_at',true);
 }
 async function createSubcontractorWorkItem(projectId,subcontractorId,payload){
  const pid=requireProjectId(projectId);assertAllowed(profile(),'subcontractors','add');await verifyParent('subcontractors',subcontractorId,pid);
  if(!payload||typeof payload!=='object'||Array.isArray(payload)||'id'in payload||'subcontractor_id'in payload)throw new Error('Work item payload must not override identity or parent.');
  return await insert('subcontractor_work_items',client.from('subcontractor_work_items').insert({...payload,subcontractor_id:subcontractorId}));
 }
 async function listSubcontractorStages(projectId,workItemId){
  const pid=requireProjectId(projectId);assertAllowed(profile(),'subcontractors','view');
  const wi=unwrap(await client.from('subcontractor_work_items').select('id,subcontractor_id').eq('id',workItemId).maybeSingle());
  if(!wi)throw new Error('Work item not found.');
  await verifyParent('subcontractors',wi.subcontractor_id,pid);
  return readPages('subcontractor_progress_stages',opts=>client.from('subcontractor_progress_stages').select('*',opts).eq('work_item_id',workItemId),'stage_no',true);
 }
 async function createSubcontractorStage(projectId,workItemId,payload){
  const pid=requireProjectId(projectId);assertAllowed(profile(),'subcontractors','add');
  const wi=unwrap(await client.from('subcontractor_work_items').select('id,subcontractor_id').eq('id',workItemId).maybeSingle());
  if(!wi)throw new Error('Work item not found.');
  await verifyParent('subcontractors',wi.subcontractor_id,pid);
  if(!payload||typeof payload!=='object'||Array.isArray(payload)||'id'in payload||'work_item_id'in payload)throw new Error('Stage payload must not override identity or parent.');
  return await insert('subcontractor_progress_stages',client.from('subcontractor_progress_stages').insert({...payload,work_item_id:workItemId}));
 }
 async function updateSubcontractorWorkItem(projectId,subcontractorId,itemId,patch){
  const pid=requireProjectId(projectId);assertAllowed(profile(),'subcontractors','edit');await verifyParent('subcontractors',subcontractorId,pid);
  if(!itemId||!patch||typeof patch!=='object'||Array.isArray(patch)||'id'in patch||'subcontractor_id'in patch)throw new Error('Valid work-item UUID and immutable patch are required.');
  return await change('subcontractor_work_items',itemId,client.from('subcontractor_work_items').update(patch).eq('id',itemId).eq('subcontractor_id',subcontractorId));
 }
 async function deleteSubcontractorWorkItem(projectId,subcontractorId,itemId){
  const pid=requireProjectId(projectId);assertAllowed(profile(),'subcontractors','delete');await verifyParent('subcontractors',subcontractorId,pid);
  if(!itemId)throw new Error('Work-item UUID is required.');
  return await change('subcontractor_work_items',itemId,client.from('subcontractor_work_items').delete().eq('id',itemId).eq('subcontractor_id',subcontractorId),true);
 }
 async function updateSubcontractorStage(projectId,workItemId,stageId,patch){
  const pid=requireProjectId(projectId);assertAllowed(profile(),'subcontractors','edit');
  if(!workItemId||!stageId||!patch||typeof patch!=='object'||Array.isArray(patch)||'id'in patch||'work_item_id'in patch)throw new Error('Valid stage UUID and immutable patch are required.');
  const wi=unwrap(await client.from('subcontractor_work_items').select('id,subcontractor_id').eq('id',workItemId).maybeSingle());
  if(!wi)throw new Error('Work item not found.');await verifyParent('subcontractors',wi.subcontractor_id,pid);
  return await change('subcontractor_progress_stages',stageId,client.from('subcontractor_progress_stages').update(patch).eq('id',stageId).eq('work_item_id',workItemId));
 }
 async function deleteSubcontractorStage(projectId,workItemId,stageId){
  const pid=requireProjectId(projectId);assertAllowed(profile(),'subcontractors','delete');
  const wi=unwrap(await client.from('subcontractor_work_items').select('id,subcontractor_id').eq('id',workItemId).maybeSingle());
  if(!wi)throw new Error('Work item not found.');await verifyParent('subcontractors',wi.subcontractor_id,pid);
  if(!stageId)throw new Error('Stage UUID is required.');
  return await change('subcontractor_progress_stages',stageId,client.from('subcontractor_progress_stages').delete().eq('id',stageId).eq('work_item_id',workItemId),true);
 }
 async function listVariationPaymentStages(projectId,variationId){
  const pid=requireProjectId(projectId);assertAllowed(profile(),'variations','view');await verifyParent('variations',variationId,pid);
  return readPages('variation_payment_stages',opts=>client.from('variation_payment_stages').select('*',opts).eq('variation_id',variationId),'created_at',true);
 }
 async function createVariationPaymentStage(projectId,variationId,payload){
  const pid=requireProjectId(projectId);assertAllowed(profile(),'variations','add');await verifyParent('variations',variationId,pid);
  if(!payload||typeof payload!=='object'||Array.isArray(payload)||'id'in payload||'variation_id'in payload)throw new Error('Payment-stage payload must not override identity or parent.');
  return await insert('variation_payment_stages',client.from('variation_payment_stages').insert({...payload,variation_id:variationId}));
 }
 async function updateVariationPaymentStage(projectId,variationId,stageId,patch){
  const pid=requireProjectId(projectId);assertAllowed(profile(),'variations','edit');await verifyParent('variations',variationId,pid);
  if(!stageId||!patch||typeof patch!=='object'||Array.isArray(patch)||'id'in patch||'variation_id'in patch)throw new Error('Valid stage UUID and patch are required.');
  const stage=await change('variation_payment_stages',stageId,client.from('variation_payment_stages').update(patch).eq('id',stageId).eq('variation_id',variationId));
  return stage;
 }
 async function deleteVariationPaymentStage(projectId,variationId,stageId){
  const pid=requireProjectId(projectId);assertAllowed(profile(),'variations','delete');await verifyParent('variations',variationId,pid);
  if(!stageId)throw new Error('Stage UUID is required.');
  return await change('variation_payment_stages',stageId,client.from('variation_payment_stages').delete().eq('id',stageId).eq('variation_id',variationId),true);
 }
 async function listProjects({columns='*',orderBy='created_at',ascending=false}={}){
  assertAllowed(profile(),'projects','view');
  return readPages('projects',opts=>client.from('projects').select(columns,opts),orderBy,ascending);
 }
 async function createProject(payload){
  assertAllowed(profile(),'projects','add');
  if(!payload||typeof payload!=='object'||Array.isArray(payload))throw new Error('Project record object is required.');
  return await insert('projects',client.from('projects').insert(payload));
 }
 async function updateProjectMaster(projectId,patch){
  assertAllowed(profile(),'projects','edit');
  if(!projectId||!patch||typeof patch!=='object'||Array.isArray(patch)||'id'in patch)throw new Error('Valid project UUID and patch are required.');
  return await change('projects',projectId,client.from('projects').update(patch).eq('id',projectId));
 }
 async function deleteProjectMaster(projectId){
  assertAllowed(profile(),'projects','delete');
  if(!projectId)throw new Error('Project UUID is required.');
  return await change('projects',projectId,client.from('projects').delete().eq('id',projectId),true);
 }
 async function listTenders({columns='*'}={}){
  assertAllowed(profile(),'tenders','view');
  return readPages('tenders',opts=>client.from('tenders').select(columns,opts),'created_at',false);
 }
 async function createTender(payload){
  assertAllowed(profile(),'tenders','add');
  if(!payload||typeof payload!=='object'||Array.isArray(payload))throw new Error('Tender record object is required.');
  return await insert('tenders',client.from('tenders').insert(payload));
 }
 return Object.freeze({listProjects,createProject,updateProjectMaster,deleteProjectMaster,listProject,insertProject,updateProject,deleteProject,listSubcontractorWorkItems,createSubcontractorWorkItem,updateSubcontractorWorkItem,deleteSubcontractorWorkItem,listSubcontractorStages,createSubcontractorStage,updateSubcontractorStage,deleteSubcontractorStage,listVariationPaymentStages,createVariationPaymentStage,updateVariationPaymentStage,deleteVariationPaymentStage,listTenders,createTender,enabledProjectTables:Object.keys(PROJECT_TABLES),enabledTenderTables:[...TENDER_TABLES]});
}
