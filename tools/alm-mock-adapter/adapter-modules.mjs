// Offline-only mappings for ALM module records. No Supabase client or network calls.
const txt=v=>v==null||v===''?null:String(v);
const date=v=>v==null||v===''?null:(/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v+'T00:00:00Z'))?v:(()=>{throw Error('Invalid date: '+v)})());
function money(v,ctx,issues){if(v===null||v===undefined||v===''){issues.push({severity:'BLOCKER',context:ctx,reason:'Required numeric value missing; not defaulted.'});return null;}let s=v;if(typeof s==='string'){s=s.trim();if(!/^-?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(s)){issues.push({severity:'BLOCKER',context:ctx,reason:'Invalid numeric value: '+v});return null;}s=s.replace(/,/g,'');}const n=Number(s);if(!Number.isFinite(n)){issues.push({severity:'BLOCKER',context:ctx,reason:'Non-finite numeric value'});return null;}return n;}
const clone=v=>v==null?v:JSON.parse(JSON.stringify(v));
export function transformProjectModules(project,projectUuid){
 if(!projectUuid)throw Error('Confirmed project UUID required');
 const issues=[],out={subcontractors:[],subcontractor_work_items:[],subcontractor_progress_stages:[],weekly_reports:[],project_todos:[],weekly_report_photo_candidates:[],issues};
 for(const [i,s] of (project.subcontractors||[]).entries()){
  const sid=String(s.id??'subcontractor-index-'+i);
  out.subcontractors.push({legacy_id:sid,project_id:projectUuid,trade:txt(s.trade),name:String(s.name??''),contract_no:txt(s.contractNo),contact_person:txt(s.contactPerson),phone:txt(s.phone),contract_amount:money(s.contractAmount,'subcontractor:'+sid+'/contractAmount',issues),start_date:date(s.startDate),completion_date:date(s.completionDate),status:txt(s.status),notes:txt(s.notes)});
  for(const [j,w] of (s.workItems||[]).entries()){
   const wid=String(w.id??sid+'-work-'+j);
   out.subcontractor_work_items.push({legacy_id:wid,subcontractor_legacy_id:sid,name:String(w.name??''),expected_qty:money(w.expectedQty,'workItem:'+wid+'/expectedQty',issues),unit:txt(w.unit),rate:money(w.rate,'workItem:'+wid+'/rate',issues)});
   for(const [k,st] of (w.stages||[]).entries()){
    const stid=String(st.id??wid+'-stage-'+k);
    out.subcontractor_progress_stages.push({legacy_id:stid,work_item_legacy_id:wid,stage_no:Number(st.stageNo??k+1),stage_date:date(st.date),executed_qty:money(st.executedQty,'stage:'+stid+'/executedQty',issues),paid:money(st.paid,'stage:'+stid+'/paid',issues),invoice_no:txt(st.invoiceNo),invoice_file_name:txt(st.invoiceFileName),invoice_file_type:txt(st.invoiceFileType),has_invoice_file_data:Boolean(st.invoiceFileData)});
    if(st.invoiceFileData)out.weekly_report_photo_candidates.push({kind:'subcontractor-invoice',legacy_id:stid,file_name:txt(st.invoiceFileName),mime_type:txt(st.invoiceFileType),data_url:st.invoiceFileData,upload:false});
   }
  }
 }
 for(const [i,r] of (project.weeklyReports||[]).entries()){
  const id=String(r.id??'weekly-report-index-'+i);
  const photos=(r.progressPhotos||[]).map((p,j)=>{const data=p.image??p.dataUrl??p.fileData??null;if(data)out.weekly_report_photo_candidates.push({kind:'weekly-report-photo',legacy_id:id,index:j,file_name:txt(p.fileName),mime_type:txt(p.mimeType),data_url:data,upload:false});return {...p,image:undefined,dataUrl:undefined,fileData:undefined,storage_pending:Boolean(data)};});
  out.weekly_reports.push({legacy_id:id,project_id:projectUuid,week_number:Number(r.weekNumber),report_date:date(r.reportDate),start_date:date(r.startDate),end_date:date(r.endDate),project_manager:txt(r.projectManager),project_start_date:date(r.projectStartDate),rain_stoppage_hours:money(r.rainStoppageHours??0,'weeklyReport:'+id+'/rainStoppageHours',issues),overall_weather:txt(r.overallWeather),weather:clone(r.weather??{}),work_progress:clone(r.workProgress??[]),manpower:clone(r.manpower??[]),equipment:clone(r.equipment??[]),materials:clone(r.materials??[]),site_issues:clone(r.siteIssues??[]),hse:clone(r.hse??{}),review_approval:clone(r.reviewApproval??{}),progress_photos:photos,status:txt(r.status)||'Draft'});
  if(!Number.isInteger(Number(r.weekNumber))||Number(r.weekNumber)<=0)issues.push({severity:'BLOCKER',context:'weeklyReport:'+id,reason:'weekNumber must be a positive integer'});
  if(r.startDate&&r.endDate&&r.endDate<r.startDate)issues.push({severity:'BLOCKER',context:'weeklyReport:'+id,reason:'endDate precedes startDate'});
 }
 for(const [i,t] of (project.todoList||[]).entries()){
  const id=String(t.id??'todo-index-'+i);if(!t.title)issues.push({severity:'BLOCKER',context:'todo:'+id,reason:'title is required'});
  out.project_todos.push({legacy_id:id,project_id:projectUuid,title:String(t.title??''),description:txt(t.description),assigned_to:txt(t.assignedTo),due_date:date(t.dueDate),status:String(t.status??'Pending'),notes:txt(t.notes),completed_at:t.completedAt?new Date(t.completedAt).toISOString():null,source_created_at:t.createdAt??null});
 }
 return out;
}
export function validateProjectModules(m){const e=[...m.issues];for(const s of m.subcontractors)if(!s.name)e.push({severity:'BLOCKER',context:'subcontractor:'+s.legacy_id,reason:'name required'});for(const w of m.subcontractor_work_items)if(!w.name)e.push({severity:'BLOCKER',context:'workItem:'+w.legacy_id,reason:'name required'});for(const s of m.subcontractor_progress_stages)if(!Number.isInteger(s.stage_no)||s.stage_no<=0)e.push({severity:'BLOCKER',context:'stage:'+s.legacy_id,reason:'stage_no must be positive integer'});return e;}

/**
 * Resolve module payloads to the actual live FK columns. Maps must be built
 * from confirmed DB rows or deterministic IDs; this function never invents UUIDs.
 */
export function resolveModuleForeignKeys(mapped,{subcontractorIds={},workItemIds={}}={}){
 const issues=[],rows={subcontractors:[],subcontractor_work_items:[],subcontractor_progress_stages:[],weekly_reports:[],project_todos:[]};
 for(const s of mapped.subcontractors){
  const id=subcontractorIds[s.legacy_id];
  if(!id){issues.push({severity:'BLOCKER',context:'subcontractor:'+s.legacy_id,reason:'Missing confirmed subcontractor UUID'});continue;}
  rows.subcontractors.push({...s,id});
 }
 for(const w of mapped.subcontractor_work_items){
  const parent=subcontractorIds[w.subcontractor_legacy_id],id=workItemIds[w.legacy_id];
  if(!parent||!id){issues.push({severity:'BLOCKER',context:'workItem:'+w.legacy_id,reason:'Missing confirmed subcontractor/work-item UUID'});continue;}
  rows.subcontractor_work_items.push({id,legacy_id:w.legacy_id,subcontractor_id:parent,name:w.name,expected_qty:w.expected_qty,unit:w.unit,rate:w.rate});
 }
 for(const s of mapped.subcontractor_progress_stages){
  const parent=workItemIds[s.work_item_legacy_id];
  if(!parent){issues.push({severity:'BLOCKER',context:'stage:'+s.legacy_id,reason:'Missing confirmed work_item_id UUID'});continue;}
  rows.subcontractor_progress_stages.push({legacy_id:s.legacy_id,work_item_id:parent,stage_no:s.stage_no,stage_date:s.stage_date,executed_qty:s.executed_qty,paid:s.paid,invoice_no:s.invoice_no,invoice_file_name:s.invoice_file_name,invoice_file_type:s.invoice_file_type});
 }
 for(const r of mapped.weekly_reports){
  if(!r.report_date||!r.start_date||!r.end_date){issues.push({severity:'BLOCKER',context:'weeklyReport:'+r.legacy_id,reason:'Live schema requires report_date, start_date and end_date'});continue;}
  rows.weekly_reports.push(r);
 }
 rows.project_todos=mapped.project_todos;
 return {rows,issues,ready:issues.length===0};
}
