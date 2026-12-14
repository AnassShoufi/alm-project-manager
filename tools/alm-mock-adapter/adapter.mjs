// Offline-only ALM backup transformer. No network, Supabase client, or writes.
export function validateBackup(b){
 if(!b||b.format!=="ALM_ERP_FULL_BACKUP"||b.formatVersion!==1)throw Error("Unsupported ALM backup format/version");
 if(!b.localStorage||!Array.isArray(b.indexedDB))throw Error("Incomplete backup");
 for(const k of Object.keys(b.localStorage))if(!k.startsWith("alm_"))throw Error("Unexpected localStorage key: "+k);
 const known=["ALM_Documents_Files","ALM_Drawings_Files","ALM_Reports_Files","ALM_Variation_Files","ALM_Tenders_Files"];
 for(const d of b.indexedDB)if(!known.includes(d.name)||!Array.isArray(d.stores))throw Error("Unknown/invalid IndexedDB database");
 return true;
}
const arr=(v,k)=>{if(v==null)return[];const a=Array.isArray(v)?v:JSON.parse(v);if(!Array.isArray(a))throw Error(k+" must be array");return a;};
const n=(v,k)=>{const x=Number(v??0);if(!Number.isFinite(x))throw Error(k+" must be numeric");return x;};
const d=(v,k)=>{if(v==null||v==="")return null;if(!/^\\d{4}-\\d{2}-\\d{2}$/.test(v)||Number.isNaN(Date.parse(v+"T00:00:00Z")))throw Error(k+" invalid date");return v;};
const t=v=>v==null||v===""?null:String(v);
export function transformBackup(b,uuidByLegacyId){
 validateBackup(b);const ls=b.localStorage,out={projects:[],equipment:[],manpower_records:[],payments:[],variations:[],tenders:[],unmapped:[],fileInventory:[],warnings:[]};
 for(const p of arr(ls.alm_projects,"alm_projects")){
  const id=String(p.id),uuid=uuidByLegacyId[id];if(!uuid){out.unmapped.push({entity:"project",legacy_id:id});continue;}
  const status=p.status||"Active";if(!["Active","Delayed","On Hold","Completed"].includes(status))throw Error("Invalid project status "+status);
  out.projects.push({id:uuid,legacy_id:n(p.id,"project.id"),name:String(p.name||""),code:t(p.code),client:t(p.client),manager:t(p.manager),location:t(p.location),contract_value:p.contractValue==null?null:n(p.contractValue,"contractValue"),start_date:d(p.startDate,"startDate"),completion_date:d(p.completionDate,"completionDate"),status,progress:n(p.progress,"progress"),description:t(p.description),erp_go_live_date:d(p.erpGoLiveDate,"erpGoLiveDate"),previous_weekly_reports_archive:t(p.previousWeeklyReportsArchive)});
  for(const e of p.equipment||[])out.equipment.push({project_id:uuid,legacy_equipment_id:String(e.id),name:String(e.name||""),type:t(e.type),brand_model:t(e.brandModel),ownership:t(e.ownership),location:t(e.location),status:t(e.status),mobilization_date:d(e.mobilizationDate,"equipment.mobilizationDate"),deployment_status:t(e.deploymentStatus),demobilization_date:d(e.demobilizationDate,"equipment.demobilizationDate"),notes:t(e.notes)});
  for(const m of p.manpowerRecords||[])out.manpower_records.push({project_id:uuid,legacy_id:String(m.id),start_date:d(m.startDate,"manpower.startDate"),end_date:d(m.endDate,"manpower.endDate"),work_stage:t(m.workStage),scope:t(m.scope),manpower_type:t(m.type)||"Direct",trade:t(m.trade),company:t(m.company),manpower:n(m.manpower,"manpower"),remarks:t(m.remarks)});
  for(const x of p.payments||[]){const invoice=n(x.invoiceValue,"invoiceValue"),wht=n(x.whtAmount,"whtAmount"),received=n(x.paymentReceived,"paymentReceived");if(invoice<0||wht<0||received<0)throw Error("Negative payment amount");out.payments.push({project_id:uuid,legacy_id:String(x.id),payment_number:t(x.paymentNumber),payment_type:t(x.paymentType),contractor:t(x.contractor),invoice_value:invoice,wht_amount:wht,payment_received:received,payment_date:d(x.paymentDate,"paymentDate"),file_name:t(x.fileName),file_type:t(x.fileType)});}
  for(const v of p.variations||[])out.variations.push({project_id:uuid,legacy_id:String(v.id),variation_number:String(v.variationNumber||""),variation_type:t(v.variationType),description:t(v.description),contractor:t(v.contractor),submitted_value:n(v.submittedValue,"submittedValue"),wht_amount:n(v.whtAmount,"variation.whtAmount"),status:t(v.status)||"Draft"});
  for(const r of p.weeklyReports||[])out.warnings.push({entity:"weekly_report",legacy_id:String(r.id??""),reason:"Exact submitted payload not yet verified; no transformation attempted."});
 }
 for(const x of arr(ls.alm_tenders,"alm_tenders"))out.tenders.push({legacy_id:String(x.id),name:String(x.name||""),reference:t(x.reference),client:t(x.client),submission_deadline:d(x.submissionDeadline,"tender.deadline"),status:t(x.status)||"New",created_date:d(x.createdDate,"tender.createdDate"),technical_submission_link:t(x.technicalSubmissionLink),client_drive_link:t(x.clientDriveLink)});
 for(const db of b.indexedDB)for(const s of db.stores||[])for(const r of s.records||[])out.fileInventory.push({database:db.name,store:s.name,key:r.key,action:"inventory only; no upload"});
 return out;
}
export function validatePayloads(p){
 const errors=[];for(const x of p.projects)if(x.progress<0||x.progress>100)errors.push("project progress outside 0..100");
 for(const e of p.equipment){if(e.status&&!["Operational","Under Maintenance","Out of Service","Available"].includes(e.status))errors.push("invalid equipment status");if(e.deployment_status&&!["On Site","In Transit","Standby","Demobilized"].includes(e.deployment_status))errors.push("invalid deployment status");}
 for(const m of p.manpower_records)if(!Number.isInteger(m.manpower)||m.manpower<0)errors.push("invalid manpower count");
 return errors;
}