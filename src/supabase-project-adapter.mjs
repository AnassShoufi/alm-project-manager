// Compatibility adapter between the legacy ALM Projects UI and Supabase UUID records.
// Keeps numeric legacy IDs for existing UI handlers while retaining the database UUID separately.
const FIELD_MAP=Object.freeze({
 name:'name',code:'code',client:'client',manager:'manager',location:'location',
 contractValue:'contract_value',currency:'currency',startDate:'start_date',
 completionDate:'completion_date',status:'status',progress:'progress',description:'description',
 erpGoLiveDate:'erp_go_live_date',previousWeeklyReportsArchive:'previous_weekly_reports_archive'
});
export function mapProjectFromDatabase(row){
 if(!row||typeof row!=='object'||!row.id)throw new Error('A Supabase project row with a UUID is required.');
 if(row.legacy_id===null||row.legacy_id===undefined)throw new Error('Project has no legacy_id; refusing to expose a UUID as the legacy UI identifier.');
 const project={id:Number(row.legacy_id),_supabaseId:row.id};
 if(!Number.isSafeInteger(project.id))throw new Error('Project legacy_id is not a safe integer.');
 for(const [ui,db] of Object.entries(FIELD_MAP))project[ui]=row[db]??(ui==='progress'?0:'');
 if(project.contractValue!==''&&project.contractValue!==null)project.contractValue=Number(project.contractValue);
 project.progress=Number(project.progress||0);
 return project;
}
export function mapProjectToDatabase(project,{includeLegacyId=true}={}){
 if(!project||typeof project!=='object'||Array.isArray(project))throw new Error('A project object is required.');
 const payload={};
 if(includeLegacyId){
  const id=project.id??project.legacy_id;
  if(id===undefined||id===null||!Number.isSafeInteger(Number(id)))throw new Error('A numeric legacy project ID is required.');
  payload.legacy_id=Number(id);
 }
 for(const [ui,db] of Object.entries(FIELD_MAP)){
  if(Object.prototype.hasOwnProperty.call(project,ui)){
   let value=project[ui];
   if(ui==='contractValue'&&value!==''&&value!==null&&value!==undefined){
    value=Number(value);if(!Number.isFinite(value))throw new Error('Project contract value must be numeric.');
   }
   if(ui==='progress'){
    value=Number(value);if(!Number.isFinite(value)||value<0||value>100)throw new Error('Project progress must be between 0 and 100.');
   }
   payload[db]=value===''?null:value;
  }
 }
 return payload;
}
export function createAlmProjectAdapter({repository}={}){
 if(!repository||typeof repository.listProjects!=='function')throw new Error('An initialized ALM repository is required.');
 return Object.freeze({
  async list(){return (await repository.listProjects()).map(mapProjectFromDatabase);},
  async create(project){return mapProjectFromDatabase(await repository.createProject(mapProjectToDatabase(project)));},
  async update(project){
   if(!project?._supabaseId)throw new Error('Project database UUID is required for update.');
   return mapProjectFromDatabase(await repository.updateProjectMaster(project._supabaseId,mapProjectToDatabase(project,{includeLegacyId:false})));
  },
  async remove(project){
   if(!project?._supabaseId)throw new Error('Project database UUID is required for deletion.');
   return repository.deleteProjectMaster(project._supabaseId);
  }
 });
}
