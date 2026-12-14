import fs from 'node:fs';
import crypto from 'node:crypto';
const blank=v=>v===undefined||v===null||v==='';
const hash=v=>crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0,16);
export function parseMoney(v,path,issues){
 if(blank(v)){issues.push({severity:'blocking',code:'MONEY_BLANK',path,value:v});return null}
 if(typeof v==='number')return Number.isFinite(v)?v:null;
 const s=String(v).trim();
 if(!/^-?(?:\\d+|\\d{1,3}(?:,\\d{3})+)(?:\\.\\d{1,2})?$/.test(s)){issues.push({severity:'blocking',code:'MONEY_INVALID',path,value:v});return null}
 return Number(s.replaceAll(',',''));
}
export function build(backup,uuidByLegacyId={}){
 const rows={},issues=[],stats={};const add=(t,x)=>(rows[t]??=[]).push(x);
 let projects=[];try{projects=JSON.parse(backup.localStorage.alm_projects||'[]')}catch{issues.push({severity:'blocking',code:'PROJECTS_JSON_INVALID'})}
 for(const p of projects){
  const legacy=String(p.id),project_id=uuidByLegacyId[legacy]??null;
  if(!project_id)issues.push({severity:'blocking',code:'PROJECT_UUID_MAPPING_MISSING',projectLegacyId:legacy,projectName:p.name});
  for(const [k,t] of [['documentsFolders','document_folders'],['drawingsFolders','drawing_folders'],['boqFolders','boq_folders'],['reportsFolders','report_folders']])for(const f of p[k]||[])add(t,{project_id,legacy_project_id:legacy,id:String(f.id),name:f.name,parent_id:f.parentId||null});
  for(const [arr,key] of [[p.documents,'documentsFolders'],[p.drawings,'drawingsFolders'],[p.boqs,'boqFolders'],[p.reports,'reportsFolders']])for(const x of arr||[])if(x.folderId&&x.folderId!=='root'&&!(p[key]||[]).some(f=>String(f.id)===String(x.folderId)))issues.push({severity:'blocking',code:'FOLDER_NOT_FOUND',project:legacy,folderId:x.folderId});
  for(const s of p.subcontractors||[]){
   const sid=String(s.id??'sub:'+legacy+':'+hash(s));
   add('subcontractors',{legacy_id:sid,project_id,legacy_project_id:legacy,trade:s.trade||null,name:s.name,contract_no:s.contractNo||null,contact_person:s.contactPerson||null,phone:s.phone||null,contract_amount:parseMoney(s.contractAmount??0,sid+'.contractAmount',issues),start_date:s.startDate||null,completion_date:s.completionDate||null,status:s.status||null,notes:s.notes||null});
   for(const [i,w] of (s.workItems||[]).entries()){
    const wid=String(w.id??'work:'+sid+':'+i);
    add('subcontractor_work_items',{legacy_id:wid,legacy_parent_id:sid,name:w.name,expected_qty:Number(w.expectedQty??0),unit:w.unit||null,rate:parseMoney(w.rate??0,wid+'.rate',issues)});
    for(const [j,st] of (w.stages||[]).entries())add('subcontractor_progress_stages',{legacy_id:String(st.id??'stage:'+wid+':'+j),legacy_parent_id:wid,stage_no:Number(st.stageNo??j+1),stage_date:st.date||null,executed_qty:Number(st.executedQty??0),paid:parseMoney(st.paid??0,wid+'.stage'+j+'.paid',issues),invoice_no:st.invoiceNo||null,invoice_file_name:st.invoiceFileName||null,invoice_file_type:st.invoiceFileType||null,embedded_invoice:Boolean(st.invoiceFileData)});
   }
  }
  for(const [i,v] of (p.variations||[]).entries()){
   const id=v.id?String(v.id):'migration-only:variation:'+legacy+':'+i+':'+hash(v);
   const submitted=parseMoney(v.submittedValue,id+'.submittedValue',issues),wht=parseMoney(v.whtAmount??0,id+'.whtAmount',issues);
   add('variations',{legacy_id:id,project_id,legacy_project_id:legacy,variation_number:String(v.variationNumber||''),variation_type:v.variationType||null,description:v.description||null,contractor:v.contractor||null,submitted_value:submitted,wht_amount:wht,payable_amount:submitted===null||wht===null?null:Math.max(0,submitted-wht),source_approved_value:parseMoney(v.approvedValue,id+'.approvedValue',issues),source_payable_amount:parseMoney(v.payableAmount??0,id+'.payableAmount',issues),source_payment_received:parseMoney(v.paymentReceived??0,id+'.paymentReceived',issues),status:v.status||'Draft'});
   for(const [j,s] of (v.paymentStages||[]).entries())add('variation_payment_stages',{legacy_stage_id:s.stageId||'migration-only:'+id+':'+j+':'+hash(s),legacy_parent_id:id,invoice_value:parseMoney(s.invoiceValue,id+'.stage'+j+'.invoiceValue',issues),wht_amount:parseMoney(s.whtAmount??0,id+'.stage'+j+'.whtAmount',issues),payment_received:parseMoney(s.paymentReceived??s.receivedValue,id+'.stage'+j+'.paymentReceived',issues),invoice_date:s.invoiceDate||null,received_date:s.receivedDate||null,file_id:s.fileId||null,file_name:s.fileName||null,file_type:s.fileType||null,missing_binary:Boolean(s.fileId&&!s.fileData)});
  }
  for(const [i,w] of (p.weeklyReports||[]).entries()){
   const n=Number(w.weekNumber),rain=Number(w.rainStoppageHours??0);if(!Number.isInteger(n)||n<=0)issues.push({severity:'blocking',code:'WEEK_NUMBER_INVALID',project:legacy,index:i});if(!Number.isFinite(rain)||rain<0)issues.push({severity:'blocking',code:'RAIN_HOURS_INVALID',project:legacy,index:i});
   add('weekly_reports',{legacy_id:w.id||'weekly:'+legacy+':'+i,project_id,legacy_project_id:legacy,week_number:n,report_date:w.reportDate,start_date:w.startDate,end_date:w.endDate,project_manager:w.projectManager||null,project_start_date:w.projectStartDate||null,rain_stoppage_hours:rain,overall_weather:w.overallWeather||null,weather:w.weather??{},work_progress:w.workProgress??[],manpower:w.manpower??[],equipment:w.equipment??[],materials:w.materials??[],site_issues:w.siteIssues??[],hse:w.hse??{},review_approval:w.reviewApproval??{},progress_photos:Array.isArray(w.progressPhotos)?w.progressPhotos:[],status:w.status||'Draft',source_null_fields:['hse','reviewApproval','progressPhotos'].filter(k=>w[k]===null)});
  }
  for(const x of p.todoList||[])add('project_todos',{legacy_id:String(x.id),project_id,legacy_project_id:legacy,title:x.title,description:x.description||null,assigned_to:x.assignedTo||null,due_date:x.dueDate||null,status:x.status||'Pending',notes:x.notes||null,completed_at:x.completedAt||null});
  for(const x of p.documents||[])add('documents',{legacy_id:String(x.id),project_id,legacy_project_id:legacy,folder_id:x.folderId==='root'?null:x.folderId||null,title:x.title,file_name:x.fileName||null,file_type:x.fileType||null,uploaded_by:x.uploadedBy||null,document_date:x.date||null,legacy_file_id:x.fileId||null});
  for(const x of p.drawings||[])add('drawings',{id:String(x.id),project_id,legacy_project_id:legacy,folder_id:x.folderId==='root'?null:x.folderId||null,drawing_no:String(x.drawingNo||''),title:String(x.title||''),discipline:String(x.discipline||''),revision:x.revision||null,drawing_date:x.date||null,notes:x.notes||null,file_name:x.fileName||null,file_type:x.fileType||null,legacy_file_id:x.fileId||null,embedded_file:Boolean(x.fileData)});
  for(const x of p.boqs||[])add('boq_files',{project_id,legacy_project_id:legacy,folder_id:x.folderId==='root'?null:x.folderId||null,file_name:x.fileName,file_type:x.fileType||null,uploaded_by:x.uploadedBy||null,uploaded_date:x.date||null,embedded_file:Boolean(x.fileData)});
  for(const x of p.reports||[])add('report_files',{legacy_id:String(x.id),project_id,legacy_project_id:legacy,folder_id:x.folderId==='root'?null:x.folderId||null,title:x.title,file_name:x.fileName,file_type:x.fileType||null,uploaded_by:x.uploadedBy||null,uploaded_date:x.date||null,legacy_file_id:x.fileId||null,embedded_file:Boolean(x.fileData)});
  for(const x of p.payments||[]){
   if(x.count!==undefined&&x.manpower!==undefined&&String(x.count)!==String(x.manpower))issues.push({severity:'blocking',code:'MANPOWER_COUNT_CONFLICT',project:legacy,legacyId:x.id,count:x.count,manpower:x.manpower});
   const a=parseMoney(x.invoiceValue??0,'payment.'+x.id+'.invoiceValue',issues),b=parseMoney(x.whtAmount??0,'payment.'+x.id+'.whtAmount',issues),c=parseMoney(x.paymentReceived??0,'payment.'+x.id+'.paymentReceived',issues);
   add('payments',{legacy_id:String(x.id),project_id,legacy_project_id:legacy,payment_number:x.paymentNumber??x.paymentNo??null,payment_type:x.paymentType??x.type??null,contractor:x.contractor||null,invoice_value:a,wht_amount:b,payment_received:c,payable_amount:a===null||b===null?null:Math.max(0,a-b),balance:a===null||b===null||c===null?null:Math.max(0,a-b)-c,payment_date:x.paymentDate??x.paymentReceivedDate??null,file_name:x.invoiceFileName||null,file_type:x.invoiceFileType||null,embedded_invoice:Boolean(x.invoiceFileData)});
  }
 }
 const stats={project_count:projects.length,mapped_project_count:projects.filter(p=>uuidByLegacyId[String(p.id)]).length,blocking_issue_count:issues.length};for(const [k,v]of Object.entries(rows))stats[k]=v.length;
 return {format:'ALM_ERP_MIGRATION_PAYLOAD_PREVIEW',version:1,sourceCreatedAt:backup.createdAt,stats,requiresProjectUuidMapping:stats.mapped_project_count!==stats.project_count,rows,issues};
}
if(process.argv[1]&&import.meta.url==='file://'+process.argv[1]){const b=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));const r=build(b,{});fs.writeFileSync(process.argv[3],JSON.stringify(r,null,2));console.log(JSON.stringify(r.stats,null,2));}
