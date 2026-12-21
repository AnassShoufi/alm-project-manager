import test from 'node:test';
import assert from 'node:assert/strict';
import './alm-weekly.js';
const {html,summary}=globalThis.almWeekly;
test('Actual vs plan and individual work progress are distinct',()=>{
  const report={manpower:[{planned:10,actual:9},{planned:10,actual:6}],equipment:[{planned:4,actual:5}],workProgress:[{activity:'Casting',progress:42.5}]};
  const page=html({},report);
  assert.match(page,/>75%/);assert.match(page,/>125%/);assert.match(page,/42.5%/);
  assert.match(page,/stroke-dasharray="100 100"/);
});
test('Missing or zero plan cannot generate a performance percentage',()=>{
  const page=html({},{equipment:[{planned:0,actual:2}],manpower:[{planned:4,actual:''}]}).split('<body>')[1];
  assert.doesNotMatch(page,/NaN|Infinity|>0%|Rain stoppage \/ site condition|<figure>/);
  assert.match(page,/No entries recorded/);
  assert.match(summary({},[],0),/0 reports/);
});
test('Six-week history respects selected report and leaves saved data intact',()=>{
  const weeklyReports=Array.from({length:10},(_,i)=>({weekNumber:i+1,manpower:[{planned:5,actual:i}]})).reverse();
  const original=JSON.stringify(weeklyReports);
  const page=html({weeklyReports},weeklyReports[2]);
  assert.deepEqual(page.match(/>W\d+</g),['>W3<','>W4<','>W5<','>W6<','>W7<','>W8<']);
  assert.equal(original,JSON.stringify(weeklyReports));
});
test('Weather, materials, photos, approval and safety fields are escaped and preserved',()=>{
  const page=html({name:'<script>bad</script>'},{weather:{Monday:'Rainy'},materials:[{name:'Cement',balance:0}],progressPhotos:[{image:'data:image/png;base64,AA==',remarks:'A & B'},{image:'https://example.invalid/'}],hse:{incidents:[{incident:'Near miss'}],observations:[{riskFinding:'Wet slab'}],correctiveActions:[{correctiveAction:'Barrier'}]},reviewApproval:{approvedBy:{name:'Engineer'}}});
  for(const s of ['Rainy','Cement','>0<','A &amp; B','Near miss','Wet slab','Barrier','Engineer','&lt;script&gt;','data:image/png']) assert.ok(page.includes(s),s);
  assert.doesNotMatch(page,/<script>|example.invalid/);
});
