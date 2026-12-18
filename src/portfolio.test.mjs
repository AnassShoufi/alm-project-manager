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
