import {build as buildBase} from './migration-payload-preview.mjs';
import {transformProjectModules,resolveModuleForeignKeys,validateProjectModules} from './adapter-modules.mjs';
import {auditFinancialRecords} from './strict-financial-audit.mjs';
export const PROJECT_UUIDS=Object.freeze({
 '1':'ce8b1b1c-2ea9-4880-93da-a9cff9f28661',
 '2':'a6c3cd61-4e2d-424e-a026-4a4bac71ca4b',
 '3':'0036daaf-166a-46fe-8a3b-531845199b80',
 '1787655886538':'e7909e35-de20-4d74-9d4d-95de6655257e'
});
export function buildUnifiedPreview(backup){
 const base=buildBase(backup,PROJECT_UUIDS), projects=JSON.parse(backup.localStorage.alm_projects||'[]');
 const issues=[...base.issues], moduleRows={};
 for(const p of projects){
  const uuid=PROJECT_UUIDS[String(p.id)];
  if(!uuid)continue;
  const mapped=transformProjectModules(p,uuid);
  const finance=auditFinancialRecords(p);
  issues.push(...validateProjectModules(mapped),...finance.issues);
  for(const k of ['subcontractors','subcontractor_work_items','subcontractor_progress_stages','weekly_reports','project_todos']){
   moduleRows[k]??=[];moduleRows[k].push(...mapped[k]);
  }
  moduleRows.weekly_report_photo_candidates??=[];moduleRows.weekly_report_photo_candidates.push(...mapped.weekly_report_photo_candidates);
 }
 // The original preview uses legacy parent keys; keep those payloads separate
 // until UUID maps have been generated from confirmed inserted/existing rows.
 return {format:'ALM_ERP_UNIFIED_DRY_RUN',version:1,stats:{projects:projects.length,modules:Object.fromEntries(Object.entries(moduleRows).map(([k,v])=>[k,v.length])),blockers:issues.filter(x=>String(x.severity).toLowerCase().includes('block')).length,issues:issues.length},rows:{...base.rows,...moduleRows},issues,productionWrites:false,storageUploads:false};
}
