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

const {reviewFor,reviewError}=globalThis.almWeekly;
const activity={work:'Cast pile caps',target:'Eight in Zone A'};
const prior={weekNumber:4,reviewApproval:{workPlan:{next:[activity]}}};
test('Only the preceding week of this project contributes planned activities',()=>{
  const project={weeklyReports:[prior]};
  assert.equal(reviewFor(project,{},5)[0].work,activity.work);
  assert.deepEqual(reviewFor(project,{},6),[]);
  assert.deepEqual(reviewFor({weeklyReports:[]},{},5),[]);
  assert.deepEqual(reviewFor(project,{},5,prior),[]);
  assert.match(html(project,prior),/Planning for next week/);
  assert.match(html(project,{weekNumber:5}),/1 pending/);
});
test('No requires both a reason and a time recovery strategy',()=>{
  assert.equal(reviewError({})[0],'answer');
  assert.equal(reviewError({answer:'No',reason:' '})[0],'reason');
  assert.equal(reviewError({answer:'No',reason:'Rain'})[0],'recovery');
  assert.equal(reviewError({answer:'No',reason:'Rain',recovery:'Extra shift on Tuesday'}),undefined);
  assert.equal(reviewError({answer:'Yes'}),undefined);
});
test('Saved review survives edits to prior plan and prints both decisions',()=>{
  const plan={sourceWeek:4,review:[{...activity,answer:'No',reason:'Rain <3h',recovery:'Add a shift'},{work:'Survey',answer:'Yes'}],next:[{work:'Backfill'}]};
  const r={weekNumber:5,reviewApproval:{workPlan:plan}};
  const page=html({weeklyReports:[{weekNumber:4,reviewApproval:{workPlan:{next:[{work:'Changed task'}]}}}]},r);
  for(const s of ['1 of 2 achieved','Cast pile caps','Rain &lt;3h','Add a shift','Backfill','>Yes<','>No<'])assert.ok(page.includes(s),s);
  assert.ok(!page.includes('Changed task'));
  assert.deepEqual(reviewFor({weeklyReports:[]},r,6),[]);
});
test('Operational mapper round trip preserves approval, plan and review',async()=>{
  globalThis.window={addEventListener(){},projects:[]};
  const {mapToDb,mapFromDb}=await import('./supabase-operational-modules-bridge.mjs');
  const reviewApproval={preparedBy:{name:'Engineer'},workPlan:{sourceWeek:4,review:[{...activity,answer:'Yes'}],next:[activity]}};
  const db=mapToDb('weekly_reports',{id:'demo',weekNumber:5,reviewApproval});
  assert.deepEqual(mapFromDb('weekly_reports',JSON.parse(JSON.stringify(db))).reviewApproval,reviewApproval);
});
test('Both planning headings appear on legacy reports, first week and explicit no-work reports',()=>{
  for(const r of [{weekNumber:1},{weekNumber:3,reviewApproval:{}},{weekNumber:4,reviewApproval:{workPlan:{noWork:true}}}]){
    const page=html({},r);
    for(const heading of ['Previous week’s plan · Activities accomplished','Planning for next week']){
      assert.equal(page.split(heading).length,2);
      assert.ok(page.indexOf(heading)<page.indexOf('Site conditions'));
    }
    assert.ok(!page.includes('>No</span>'));
    assert.ok(page.includes(r.weekNumber===4?'No work scheduled.':'No plan recorded for next week.'));
  }
});

test('Marine is the default and shows the same weekly content, totals and controls',async()=>{
  const {readFileSync}=await import('node:fs');
  const {runInNewContext}=await import('node:vm');
  const code=readFileSync(new URL('./alm-weekly.js',import.meta.url),'utf8');
  const page=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const start=page.indexOf('if(new URLSearchParams(location.search)');
  const setup=page.slice(start,page.indexOf('</script>',start));
  const r={weekNumber:3,manpower:[{planned:8,actual:6}],equipment:[{planned:2,actual:2}],reviewApproval:{workPlan:{next:[activity]}}};
  for(const [search,enabled] of [['',true],['?theme=other',true],['?theme=classic',false],['?type=recovery',true],['?theme=marine',true]]){
    const links=[];
    const context={location:{search},URLSearchParams,document:{documentElement:{dataset:{}},createElement:()=>({}),head:{appendChild:link=>links.push(link)}}};
    runInNewContext(setup,context);
    runInNewContext(code,context);
    const view=context.almWeekly.html({},r);
    assert.equal(links.length,Number(enabled));
    if(enabled)assert.match(links[0].href,/alm-marine\.css/);
    assert.equal(view.includes('#63f1cd'),enabled);
    assert.match(view,/75%/);
    assert.equal(view.split('<body>')[1].replace(/<[^>]+>/g,''),html({},r).split('<body>')[1].replace(/<[^>]+>/g,''));
  }
});
