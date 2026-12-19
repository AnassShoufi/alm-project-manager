import test from 'node:test';
import assert from 'node:assert/strict';
import {createRecovery} from './alm-recovery.mjs';

function fixture(retry=async()=>{}){
 const project={_supabaseId:'p'},map=new Map();
 globalThis.localStorage={get length(){return map.size},key:i=>[...map.keys()][i],
  getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
 globalThis.window={projects:[project],addEventListener(){},almSession:{profile:{user_id:'u'}}};
 const open=()=>createRecovery({tables:['payments'],retry});
 const api=open(),row={id:'new',invoiceValue:4400};
 return {api,open,project,map,row,stage:prior=>api.stage(project,'payments',row,prior)};
}
test('new record survives reopening, no automatic write, retry clears only on confirmation',async()=>{
 let calls=0;
 const f=fixture(async(p,d)=>{assert.equal(d.row.invoiceValue,4400);if(++calls===1)throw Error('Disconnected')});
 f.stage();
 const reopened=f.open();
 assert.equal(calls,0);
 await assert.rejects(reopened.recover(reopened.entries()[0]),/Disconnected/);
 assert.equal(reopened.entries().length,1);
 await reopened.recover(reopened.entries()[0]);
 assert.equal(f.map.size,0);
});
test('stale confirmation cannot remove a subsequent edit or change original baseline',()=>{
 const f=fixture(),first=f.stage('{"invoiceValue":120}');
 f.row.invoiceValue=5500;
 f.stage('{"invoiceValue":4400}');
 f.api.clear(first);
 const [{draft}]=f.api.entries();
 assert.equal(draft.baseline.invoiceValue,120);
 assert.equal(draft.row.invoiceValue,5500);
});
test('account or assigned project change blocks replay and hides pending data',async()=>{
 const f=fixture();f.stage();
 const [entry]=f.api.entries();
 window.projects=[];
 assert.deepEqual(f.api.entries(),[]);
 await assert.rejects(f.api.recover(entry),/changed/);
 window.projects=[f.project];window.almSession.profile.user_id='different';
 assert.deepEqual(f.api.entries(),[]);
 await assert.rejects(f.api.recover(entry),/changed/);
 assert.equal(f.map.size,1);
});
test('concurrent tabs retain separate drafts even if one record is unreadable',()=>{
 const f=fixture();f.stage();
 f.open().stage(f.project,'payments',{...f.row,invoiceValue:6100});
 f.map.set('alm_recovery:u:bad','{');
 assert.deepEqual(f.api.entries().map(e=>e.draft.row.invoiceValue),[4400,6100]);
});
test('failed local write leaves the previously saved draft intact',()=>{
 const f=fixture();f.stage();f.row.invoiceValue=6200;
 localStorage.setItem=()=>{throw Error('Quota')};
 assert.throws(()=>f.stage(),/Quota/);
 assert.equal(f.api.entries()[0].draft.row.invoiceValue,4400);
});
