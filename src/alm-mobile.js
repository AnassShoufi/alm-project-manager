// Adapt the existing controls. Keep each field and its event handlers in place.
(function(){
'use strict';
const mobile = matchMedia('(max-width: 960px)');
const id = key => document.getElementById(key);
const rail = document.querySelector('.app > .sidebar');
const main = document.querySelector('.app > .main');
const bar = main?.querySelector('.topbar');
if (!rail || !bar || !id('pageContent')) return;
const make = (tag, name, text) => {
  const el = document.createElement(tag);
  el.className = 'alm-phone ' + name;
  if (text) el.textContent = text;
  if (tag === 'button') el.type = 'button';
  return el;
};
const toggle = make('button','phone-menu','☰ Menu');
const close = make('button','phone-close','Close ×');
const shade = make('div','phone-shade');
const actions = make('div','phone-account');
const modules = make('button','phone-jump','Modules ↑');
rail.id ||= 'almPhoneNavigation';
toggle.setAttribute('aria-label','Menu');
modules.setAttribute('aria-label','Back to modules');
toggle.setAttribute('aria-controls',rail.id);
toggle.setAttribute('aria-expanded','false');
shade.setAttribute('aria-hidden','true');
bar.prepend(toggle);
bar.append(modules);
// Scale the work area, keeping navigation reachable and print output unchanged.
function zoomControls(doc,host,target){
  const group=doc.createElement('div');
  group.className='alm-zoom';
  group.setAttribute('role','group');
  group.setAttribute('aria-label','View size');
  let percent=100;
  function control(label,text,delta){
    const button=doc.createElement('button');
    button.type='button';
    button.setAttribute('aria-label',label);
    button.title=label;
    button.textContent=text;
    button.onclick=()=>{
      percent=delta===0?100:Math.max(80,Math.min(150,percent+delta));
      reset.textContent=percent+'%';
      target.style.setProperty('--alm-scale',String(percent/100));
      target.classList.toggle('phone-large',percent>=120);
      smaller.disabled=percent===80;
      larger.disabled=percent===150;
    };
    group.append(button);
    return button;
  }
  const smaller=control('Zoom out','−',-10);
  const reset=control('Reset zoom to 100%','100%',0);
  reset.setAttribute('aria-live','polite');
  const larger=control('Zoom in','+',10);
  host.append(group);
}
zoomControls(document,bar,id('pageContent'));
window.almReportZoom=doc=>{
  const host=doc.querySelector('nav'),target=doc.querySelector('main');
  if(!host||!target)return;
  const style=doc.createElement('style');
  style.textContent='.alm-zoom{display:none}@media screen and (max-width:960px){nav{flex-wrap:wrap;gap:5px;padding:6px}nav strong{width:100%}nav button{padding:6px 9px;min-height:44px}.alm-zoom{margin-left:auto;display:flex;gap:3px}.alm-zoom button{min-width:42px;font-size:15px;background:#deebfa}main{zoom:var(--alm-scale,1)}main.phone-large .wr-grid,main.phone-large .stats,main.phone-large .strip{grid-template-columns:minmax(0,1fr)}main.phone-large header{flex-wrap:wrap}main.phone-large .week{flex:auto}main.phone-large .scroll{overflow-x:auto}}';
  doc.head.append(style);
  zoomControls(doc,host,target);
};
rail.prepend(close);
rail.append(actions);
rail.after(shade);
let expanded = false;
function drawer(open, focus=true){
  expanded = open && mobile.matches;
  document.body.classList.toggle('alm-menu-open',expanded);
  main.inert = expanded;
  rail.inert = mobile.matches && !expanded;
  toggle.setAttribute('aria-expanded',String(expanded));
  if (focus) (expanded?close:toggle).focus({preventScroll:true});
}
toggle.onclick=()=>drawer(true);
shade.onclick=close.onclick=()=>drawer(false);
document.addEventListener('keydown',event=>{
  if(expanded && event.key==='Escape')drawer(false);
});
rail.addEventListener('click',event=>{
  const button=event.target.closest('button');
  if(!expanded || !button || button===close || button.closest('#almDataSafetyPanel'))return;
  drawer(false,false);
  if(button.closest('.menu'))window.scrollTo(0,0);
});
window.addEventListener('alm:signed-out',()=>drawer(false,false));

// Keep the exact account controls granted by the authenticated user's role.
const origins = new Map();
function accountControls(){
  for(const [key,entry] of origins){
    if(!entry.node.isConnected || !mobile.matches){
      if(entry.node.isConnected)entry.marker.replaceWith(entry.node);
      else entry.marker.remove();
      origins.delete(key);
    }
  }
  if(!mobile.matches)return;
  for(const key of ['almUserAdminButton','almPersonalPassword','almDataSafetyPanel','almAuthSignOut']){
    const node=id(key);
    if(!node || origins.has(key))continue;
    const marker=document.createComment(key);
    node.before(marker);
    origins.set(key,{node,marker});
    actions.insertBefore(node,key==='almAuthSignOut'?null:actions.querySelector('#almAuthSignOut'));
  }
}
const accountObserver = new MutationObserver(accountControls);
accountObserver.observe(document.body,{childList:true});
accountObserver.observe(actions,{childList:true});

// Use header text for card labels only when a simple table can be mapped safely.
function labelTable(table){
  if(!table.tHead || table.tHead.rows.length!==1 || !table.tBodies.length)return;
  const headers=Array.from(table.tHead.rows[0].cells);
  if(headers.length<3 || headers.some(h=>h.colSpan!==1 || h.rowSpan!==1))return;
  const labels=headers.map(h=>h.textContent.trim().replace(/\s+/g,' '));
  const rows=Array.from(table.tBodies).flatMap(body=>Array.from(body.rows));
  const simple=rows.every(row=>{
    const cells=Array.from(row.cells);
    return (cells.length===1 && cells[0].colSpan>=labels.length) ||
      (cells.length===labels.length && cells.every(c=>c.colSpan===1 && c.rowSpan===1));
  });
  table.classList.toggle('phone-records',simple);
  if(!simple)return;
  for(const row of rows){
    if(row.cells.length!==labels.length)continue;
    Array.from(row.cells).forEach((cell,i)=>{
      if(cell.dataset.phoneLabel!==labels[i])cell.dataset.phoneLabel=labels[i];
    });
  }
}
function updateModules(){
  const first=id('pageContent').querySelector('.panel-header + div > button[onclick*="showProjectSection"]');
  first?.parentElement.classList.add('phone-modules');
  modules.hidden=!first;
}
modules.onclick=()=>id('pageContent').querySelector('.phone-modules')?.scrollIntoView({block:'start'});
id('pageContent').addEventListener('click',event=>{
  if(!mobile.matches)return;
  const button=event.target.closest('button[onclick*="showProjectSection"]');
  if(button?.closest('.phone-modules')){
    for(const sibling of button.parentElement.children)sibling.classList.toggle('phone-selected',button===sibling);
    requestAnimationFrame(()=>{
      const panel=button.closest('.panel')?.nextElementSibling;
      if(panel?.getClientRects().length)panel.scrollIntoView({block:'start'});
    });
  }else if(event.target.closest('[onclick*="openProject("],[onclick*="showProjects("]')){
    requestAnimationFrame(()=>window.scrollTo(0,0));
  }
});
const scope='#pageContent, #weeklyReportModal, .project-details-modal';
function adapt(root){
  if(root.matches('table') && root.closest(scope))labelTable(root);
  for(const table of root.querySelectorAll('table'))if(table.closest(scope))labelTable(table);
}
const observer=new MutationObserver(changes=>{
  const touched=new Set();
  for(const change of changes){
    if(change.target===id('pageContent'))updateModules();
    if(change.target.matches('tbody,thead,table,tr') && change.target.closest(scope)){
      touched.add(change.target.closest('table'));
    }
    for(const node of change.addedNodes)if(node.nodeType===1 && node.isConnected)adapt(node);
  }
  for(const table of touched)if(table?.isConnected)labelTable(table);
});
function resize(){
  drawer(false,false);
  accountControls();
  observer.disconnect();
  if(!mobile.matches)return;
  updateModules();
  adapt(document.body);
  observer.observe(document.body,{childList:true,subtree:true});
}
mobile.addEventListener('change',resize);
resize();
})();
