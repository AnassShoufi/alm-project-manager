import crypto from 'node:crypto';
const NS=Buffer.from('7b6f1c2a9d4e5f6081728394a5b6c7d8','hex');
export function stableUuid(name){
 const b=crypto.createHash('sha1').update(Buffer.concat([NS,Buffer.from(name)])).digest().subarray(0,16);
 b[6]=(b[6]&15)|80;b[8]=(b[8]&63)|128;const h=b.toString('hex');
 return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`;
}
const k=(t,p,l)=>`${t}|${p}|${l}`;
export function resolveNested(rows,projectMap){
 const issues=[],ids={};
 for(const t of ['document_folders','drawing_folders','boq_folders','report_folders'])for(const r of rows[t]||[]){
  r.project_id=projectMap[r.legacy_project_id]||null;
  if(!r.project_id)issues.push({severity:'blocking',code:'PROJECT_UUID_MAPPING_MISSING',legacyProjectId:r.legacy_project_id,table:t});
  if(r.parent_id&&!rows[t].some(x=>x.legacy_project_id===r.legacy_project_id&&x.id===r.parent_id))issues.push({severity:'blocking',code:'FOLDER_PARENT_MISSING',table:t,folderId:r.id,parentId:r.parent_id});
 }
 for(const r of rows.subcontractors||[]){r.id=stableUuid(k('subcontractors',r.legacy_project_id,r.legacy_id));ids[k('subcontractors',r.legacy_project_id,r.legacy_id)]=r.id;r.project_id=projectMap[r.legacy_project_id]||null;}
 for(const r of rows.subcontractor_work_items||[]){
  const p=(rows.subcontractors||[]).find(x=>x.legacy_id===r.legacy_parent_id);
  if(!p){issues.push({severity:'blocking',code:'SUBCONTRACTOR_PARENT_UNRESOLVED',legacyId:r.legacy_id});continue;}
  r.subcontractor_id=p.id;r.id=stableUuid(k('subcontractor_work_items',r.legacy_parent_id,r.legacy_id));
 }
 for(const r of rows.subcontractor_progress_stages||[]){
  const p=(rows.subcontractor_work_items||[]).find(x=>x.legacy_id===r.legacy_parent_id);
  if(!p?.id){issues.push({severity:'blocking',code:'WORK_ITEM_PARENT_UNRESOLVED',legacyId:r.legacy_id});continue;}
  r.work_item_id=p.id;r.id=stableUuid(k('subcontractor_progress_stages',r.legacy_parent_id,r.legacy_id));
 }
 for(const r of rows.variations||[]){r.id=stableUuid(k('variations',r.legacy_project_id,r.legacy_id));}
 for(const r of rows.variation_payment_stages||[]){
  const p=(rows.variations||[]).find(x=>x.legacy_id===r.legacy_parent_id);
  if(!p){issues.push({severity:'blocking',code:'VARIATION_PARENT_UNRESOLVED',legacyId:r.legacy_stage_id});continue;}
  r.variation_id=p.id;r.id=stableUuid(k('variation_payment_stages',r.legacy_parent_id,r.legacy_stage_id));
 }
 for(const t of ['weekly_reports','project_todos','documents','drawings','boq_files','report_files','payments'])for(const r of rows[t]||[]){
  r.project_id=projectMap[r.legacy_project_id]||null;
  if(!r.project_id)issues.push({severity:'blocking',code:'PROJECT_UUID_MAPPING_MISSING',legacyProjectId:r.legacy_project_id,table:t});
  if(t!=='drawings')r.id=stableUuid(k(t,r.legacy_project_id,r.legacy_id||r.file_name||r.title||JSON.stringify(r)));
 }
 for(const [t,arr] of Object.entries(rows))for(const r of arr)for(const f of ['project_id','subcontractor_id','work_item_id','variation_id'])if(r[f]!==undefined&&r[f]!==null&&!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(r[f]))issues.push({severity:'blocking',code:'INVALID_UUID',table:t,field:f});
 return {rows,issues,blockingIssueCount:issues.filter(x=>x.severity==='blocking').length};
}