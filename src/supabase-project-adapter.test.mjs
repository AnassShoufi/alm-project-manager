import test from 'node:test';
import assert from 'node:assert/strict';
import {mapProjectFromDatabase,mapProjectToDatabase,createAlmProjectAdapter} from './supabase-project-adapter.mjs';
const dbRow={id:'uuid-1',legacy_id:12,name:'ALM Tower',code:'AT-01',client:'Client',manager:'PM',location:'Lagos',contract_value:'1200.50',currency:'NGN',start_date:'2026-01-01',completion_date:null,status:'Active',progress:'25.00',description:'',erp_go_live_date:'2026-01-15',previous_weekly_reports_archive:'Archive note'};
test('database rows preserve numeric UI ID and retain UUID separately',()=>{
 const p=mapProjectFromDatabase(dbRow);
 assert.equal(p.id,12);assert.equal(p._supabaseId,'uuid-1');assert.equal(p.contractValue,1200.5);assert.equal(p.progress,25);assert.equal(p.erpGoLiveDate,'2026-01-15');assert.equal(p.previousWeeklyReportsArchive,'Archive note');
});
test('adapter refuses rows without a legacy ID',()=>assert.throws(()=>mapProjectFromDatabase({...dbRow,legacy_id:null}),/no legacy_id/));
test('UI fields map to the database schema',()=>{
 const p=mapProjectToDatabase({id:12,name:'Tower',contractValue:'900',progress:'75',startDate:'2026-02-01',erpGoLiveDate:'2026-03-01',previousWeeklyReportsArchive:'Archive'});
 assert.deepEqual(p,{legacy_id:12,name:'Tower',contract_value:900,progress:75,start_date:'2026-02-01',erp_go_live_date:'2026-03-01',previous_weekly_reports_archive:'Archive'});
});
test('invalid project numeric fields are rejected',()=>{
 assert.throws(()=>mapProjectToDatabase({id:1,progress:120}),/between 0 and 100/);
 assert.throws(()=>mapProjectToDatabase({id:1,contractValue:'not-money'}),/must be numeric/);
});
test('adapter routes mutations through the UUID, never the legacy ID',async()=>{
 const calls=[];const repository={
  listProjects:async()=>[dbRow],
  createProject:async p=>{calls.push(['create',p]);return {...dbRow,...p,id:'uuid-created'};},
  updateProjectMaster:async(id,p)=>{calls.push(['update',id,p]);return {...dbRow,...p};},
  deleteProjectMaster:async id=>{calls.push(['delete',id]);return {id};}
 };
 const a=createAlmProjectAdapter({repository});const [p]=await a.list();await a.update({...p,name:'Updated'});await a.remove(p);
 assert.equal(calls[0][1],'uuid-1');assert.equal(calls[1][1],'uuid-1');
});
