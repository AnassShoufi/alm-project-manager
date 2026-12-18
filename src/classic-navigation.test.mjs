import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const rows=[{_supabaseId:'a',name:'One',manager:'Same'},{_supabaseId:'b',name:'Two',manager:'Same'}];
const grant={user_id:'pm',project_id:'a',is_active:true,expires_at:null};
const profile={user_id:'pm',role:'project_manager',is_active:true};
async function request(data,{error=null,offline=false,role='project_manager'}={}){
 const query={select(){return this},eq(){return this},data,error};
 const runtime={auth:{client:{from:()=>query}},getProjectAdapter:()=>({list:async()=>{
   if(offline)throw Error('offline');
   return rows;
 }})};
 const code=html.slice(html.indexOf('async function loadSupabaseProjectsReadOnly'),html.indexOf('\n}',html.indexOf('async function loadSupabaseProjectsReadOnly'))+2)+'\nloadSupabaseProjectsReadOnly';
 const load=vm.runInNewContext(code,{assignedProjects:vm.runInNewContext(html.slice(html.indexOf("function assignedProjects("),html.indexOf("function renderProjectManagerDashboard("))+" assignedProjects"),localStorage:{getItem(k){
   assert.equal(k,'alm_projects:pm');return JSON.stringify([{_supabaseId:'z',name:'Stale'}]);
 }}});
 return load(runtime,{user:{id:'pm'},profile:{...profile,role}});
}
test('PM matches the UUID, never the manager name or cached list',async()=>{
 assert.deepEqual((await request([grant])).map(p=>p.name),['One']);
});
test('foreign, revoked, expired and missing assignments reveal zero projects',async()=>{
 for(const g of [[],[{...grant,is_active:false}],[{...grant,user_id:'other'}],[{...grant,expires_at:'2001-01-01'}]]){
   assert.equal((await request(g)).length,0);
 }
});
test('ambiguous or unavailable assignments do not expose a portfolio',async()=>{
 await assert.rejects(request([grant,{...grant,project_id:'b'}]),/Multiple/);
 await assert.rejects(request(null,{error:Error('denied')}),/verify/);
 await assert.rejects(request([grant],{offline:true}),/offline/);
});
test('executive retains the cloud portfolio',async()=>{
 assert.equal((await request([],{role:'super_admin'})).length,2);
});
test('no shadowed global definitions for workspace and report folders',()=>{
 for(const name of ['openProject','ensureReportsFolders']) assert.equal(html.split('function '+name+'(').length,2);
});
test('dashboard text and numeric IDs resolve to the same authorized row',()=>{
 const fn=html.slice(html.indexOf('function openProject(id){'),html.indexOf('const overviewData =',html.indexOf('function openProject(id){')))+'}';
 for(const id of [42,'42','43']){
  const context={projects:[{id:42}],currentProjectId:null,alert:()=>{}};
  vm.runInNewContext(fn+';openProject('+JSON.stringify(id)+')',context);
  assert.equal(context.currentProjectId,id==='43'?null:42);
 }
});
test('initial workspace includes overview and the original document and drawing routes',()=>{
 assert.match(html,/showProjectSection\("overview", project.id/);
 for(const section of ['documents','drawings','weeklyReports','boq','payments','variations','manpower','equipment']){
  assert.ok(html.includes("showProjectSection('"+section+"',"));
 }
});
test('classic interface contains no sample switch or mock portfolio',()=>{
 assert.doesNotMatch(html,/AlmPortfolio|Harbour Heights|Preview role|const defaultProjects/);
 assert.ok(html.includes('getFlagshipImage()'));
});
