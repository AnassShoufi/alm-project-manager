import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, mkdtempSync, writeFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import vm from 'node:vm';

const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const app=read('../index.html'), script=read('alm-mobile.js'), css=read('alm-mobile.css');
const slice=(from,to)=>app.slice(app.indexOf(from),app.indexOf(to,app.indexOf(from)));
test('Mobile layout uses the existing role controls and preserves payment fields',()=>{
  assert.match(app,/defer src="\.\/src\/alm-mobile\.js/);
  assert.match(app,/href="\.\/src\/alm-mobile\.css/);
  assert.doesNotMatch(script,/innerHTML|cloneNode|localStorage|fetch\(/);
  assert.equal(css.split('{').length,css.split('}').length);
  const labelTable=vm.runInNewContext('('+script.slice(script.indexOf('function labelTable'),script.indexOf('function updateModules'))+')');
  const headers=slice('<th style="padding:10px;text-align:center;">\n                                Payment No.', '<tbody id="payments-table-body">');
  const cols=Array.from(headers.matchAll(/<th[^>]*>([^<]+)<\/th>/g),m=>({textContent:m[1],colSpan:1,rowSpan:1}));
  assert.equal(cols.length,12);
  const cells=cols.map(()=>({colSpan:1,rowSpan:1,dataset:{},value:15}));
  const t={tHead:{rows:[{cells:cols}]},tBodies:[{rows:[{cells}]}],classList:{toggle(_,v){this.on=v}}};
  labelTable(t);
  assert.equal(t.classList.on,true);
  assert.equal(cells[6].dataset.phoneLabel,'Payment Received');
  assert.ok(cells.every(c=>c.value===15));
  t.tBodies[0].rows.push({cells:cells.slice(0,2)});
  labelTable(t);
  assert.equal(t.classList.on,false);
});

// Offline Chrome fixture using only the app shell, portfolio renderer, module grid
// and synthetic records. It never loads authentication or calls Supabase.
const chrome=['google-chrome','chromium'].find(exe=>spawnSync(exe,['--version']).status===0);
test('Phone navigation, project cards, editable rows and desktop at real viewport widths',{skip:!chrome},()=>{
  const temp=mkdtempSync(join(tmpdir(),'alm-layout-'));
  try{
    const styles=Array.from(app.slice(0,app.indexOf('</head>')).matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g),m=>m[1]).join('\n');
    const shell=slice('<div class="app">','<!-- DRAWING MODAL -->');
    const portfolio=slice('function showProjects(){','function filterALMProjects(){');
    const grid=slice('<h2>Project Modules</h2>','<div style="margin-top:20px">').replaceAll('${project.id}','1');
    const fixture='<!doctype html><meta charset="utf-8"><style>'+styles+read('alm-marine.css')+css+'</style>'+shell+
      '<button id="almAuthSignOut">Sign out</button><script>const projects=[{id:1,name:"Sample tower",status:"Active",progress:15,client:"Sample client",manager:"Site manager"}];const almIsProjectManager=()=>true,escapeHTML=String;'+portfolio+
      'showProjects();</script><script>'+script+'</script><script>('+function check(grid){
        const q=s=>document.querySelector(s), fits=()=>document.documentElement.scrollWidth<=innerWidth+1;
        const checks={width:innerWidth,portfolio:fits()};
        if(innerWidth<=960){
          q('.phone-menu').click();
          checks.menu=q('.sidebar').getBoundingClientRect().width>200 && !q('.sidebar').inert;
          q('.phone-close').click();
          checks.card=!!q('.phone-records td[data-phone-label="Status"]');
          checks.rail=q('.sidebar').inert;
          const page=q('#pageContent');
          const plus=q('[aria-label="Zoom in"]'),minus=q('[aria-label="Zoom out"]'),reset=q('[aria-label="Reset zoom to 100%"]');
          plus.click();
          checks.zoomIn=reset.textContent==='110%' && Math.abs(Number(getComputedStyle(page).zoom)-1.1)<0.001;
          minus.click();minus.click();
          checks.zoomOut=reset.textContent==='90%' && Math.abs(Number(getComputedStyle(page).zoom)-0.9)<0.001;
          reset.click();
          checks.reset=reset.textContent==='100%' && Number(getComputedStyle(page).zoom)===1;
          page.innerHTML='<div class="panel"><div class="panel-header">'+grid+
            '<div class="panel"><div id="projectSectionContent"><table style="min-width:1500px"><thead><tr><th>Invoice</th><th>Paid</th><th>Balance</th></tr></thead><tbody><tr><td>100</td><td><input value="90"></td><td>10</td></tr></tbody></table></div></div>';
          setTimeout(()=>{
            checks.modules=!!q('.phone-modules') && q('.phone-jump').getBoundingClientRect().width>0;
            checks.fields=!!q('[data-phone-label="Paid"] input') && fits() && q('table').getBoundingClientRect().width<=innerWidth;
            for(let i=0;i<6;i++)plus.click();
            checks.limit=plus.disabled && reset.textContent==='150%' && fits();
            reset.click();
            finish();
          },60);
        }else{
          checks.desktop=!q('.phone-menu').getBoundingClientRect().width && !q('.sidebar').inert && !q('.phone-records');
          finish();
        }
        function finish(){parent.document.body.textContent='ALM_RESULT'+JSON.stringify(checks)+'END_RESULT';}
      }.toString()+')('+JSON.stringify(grid)+')</script>';

    for(const width of [360,412,768,1280]){
      writeFileSync(join(temp,'test.html'),'<iframe style="border:0;width:'+width+'px;height:850px" srcdoc="'+fixture.replaceAll('&','&amp;').replaceAll('"','&quot;')+'"></iframe>');
      const res=spawnSync(chrome,['--headless','--disable-gpu','--no-first-run','--user-data-dir='+join(temp,'profile'), '--window-size=1400,960','--virtual-time-budget=1500','--dump-dom','file://'+join(temp,'test.html')],{encoding:'utf8',timeout:18000,maxBuffer:5000000});
      const match=res.stdout?.match(/ALM_RESULT(\{[^<]+?\})END_RESULT/);
      assert.ok(match,'No mobile layout result '+width+' '+res.stderr?.slice(-300));
      const result=JSON.parse(match[1]);
      console.log('Viewport',width,JSON.stringify(result));
      assert.ok(Object.values(result).every(Boolean),JSON.stringify(result));
      assert.equal(result.width,width);
    }
  }finally{rmSync(temp,{recursive:true,force:true})}
});

test('PM dashboard opens the numeric project by its string ID within the assigned list',()=>{
  const start=app.lastIndexOf('function openProject(id){');
  const body=app.slice(start,app.indexOf('const overviewData',start))+'}';
  const context={projects:[{id:42}],currentProjectId:null};
  vm.runInNewContext(body+";openProject('17');",context);
  assert.equal(context.currentProjectId,null);
  vm.runInNewContext("openProject('42')",context);
  assert.equal(context.currentProjectId,42);
});
