import test from 'node:test';
import assert from 'node:assert/strict';
import './portfolio.js';
const {summarize}=globalThis.AlmPortfolio;
test('empty dashboard has no invented progress',()=>assert.equal(summarize([]).mean,null));
test('counts only the supplied project subset and normalizes status',()=>{
 const sample=[{status:' Active ',progress:'70'},{status:'ACTIVE',progress:11},{status:'Delayed',progress:21}];
 const result=summarize(sample.slice(0,2));
 assert.equal(result.groups.get('active'),2);
 assert.equal(result.groups.has('delayed'),false);
 assert.equal(result.mean,41);
});
test('bounds chart percentages without changing stored values',()=>{
 const sample=[{progress:-1},{progress:112},{progress:'invalid'}];
 assert.deepEqual(summarize(sample).rows.map(r=>r.pct),[0,100,0]);
 assert.equal(sample[1].progress,112);
});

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
 const load=vm.runInNewContext(code,{AlmPortfolio:globalThis.AlmPortfolio,localStorage:{getItem(k){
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
test('PM dashboard omits executive controls, unrelated records and fallback images',()=>{
 const el={querySelector:()=>({})};
 globalThis.AlmPortfolio.render(el,[rows[0]],{pm:true,name:'Manager',actions:'New Project'});
 assert.match(el.innerHTML,/One/);
 assert.doesNotMatch(el.innerHTML,/Two|New Project|Project status|<img|v-metrics/);
 assert.doesNotMatch(fs.readFileSync(new URL('./portfolio.css',import.meta.url),'utf8'),/url\(/);
});
