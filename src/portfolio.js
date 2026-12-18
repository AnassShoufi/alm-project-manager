/* Presentation only. All mutations remain in the existing ERP handlers. */
(function (root) {
  const paths = [
    'M3 21V7l10-4v18M13 9h8v12M1 21h22M7 9h2m-2 4h2m-2 4h2m7-4h2m-2 4h2',
    'M2 12h5l3-8 4 16 3-8h5',
    'M12 8v5l3 2M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0',
    'M3 19V5M3 19h18M7 15l5-6 3 3 6-8M16 4h5v5',
    'M9 6l6 6-6 6'
  ];
  const icon = n => '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.7"><path d="'+paths[n]+'"/></svg>';
  const esc = v => String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function summarize(list) {
    const rows = list.map(p => ({
      p, state:String(p.status||'Unspecified').trim().toLowerCase() || 'unspecified',
      pct:Math.min(100,Math.max(0,Number(p.progress)||0))
    }));
    const groups = new Map();
    for(const r of rows) groups.set(r.state,(groups.get(r.state)||0)+1);
    return {rows,groups,mean:rows.length? Math.round(rows.reduce((a,b)=>a+b.pct,0)/rows.length):null};
  }
  function render(el, list, {name,pm,open,photo,actions='',portfolio=false}) {
    const {rows,groups,mean} = summarize(list);
    const colors = new Map([['active','#098578'],['delayed','#d46734'],['completed','#3666bf'],['on hold','#9462be']]);
    const color = s=>colors.get(s)||'#687892';
    const hour=new Date().getHours();
    const greeting=hour<12?'Good morning':hour<18?'Good afternoon':'Good evening';
    const metrics=[
      [pm?'Assigned projects':'Total projects',rows.length,'','#3263bc'],
      ['Active projects',groups.get('active')||0,'active',color('active')],
      ['Delayed projects',groups.get('delayed')||0,'delayed',color('delayed')],
      ['Average progress',mean===null?'—':mean+'%',null,'#7054ad']
    ];
    let offset=0;
    const gradient=Array.from(groups,([s,n])=>{
      const start=offset;
      offset+=100*n/rows.length;
      return color(s)+' '+start+'% '+offset+'%';
    }).join(', ');
    el.innerHTML=`<section class="v2">
      <header class="v-banner">
        ${photo?'<img alt="" src="'+esc(photo)+'">':''}
        <div>${pm?'Assigned projects':'Executive overview'} &nbsp; / &nbsp; ${new Date().toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})}</div>
        <h1>${portfolio?'Project portfolio':greeting+(name?', '+esc(name):'')}</h1>
        <p>ALM Engineering &amp; Contracting</p>
      </header>
      <div class="v-metrics">${metrics.map(([label,value,state,tint],i)=>{
        const tag=state===null?'div':'button';
        return `<${tag} class="v-card" style="--ink:${tint}" ${state===null?'':'data-metric="'+state+'"'}><i>${icon(i)}</i><span>${label}<b>${value}</b></span></${tag}>`;
      }).join('')}</div>
      <div class="v-grid">
        <section class="v-box">
          <header><h2>Project performance</h2><select aria-label="Filter by status"><option value="">All statuses</option>
          ${[...new Set([...groups.keys(),'active','delayed'])].map(s=>'<option value="'+esc(s)+'">'+esc(s[0].toUpperCase()+s.slice(1))+'</option>').join('')}</select></header>
          <div class="v-controls"><input type="search" placeholder="Find project, client or manager" aria-label="Search portfolio"><select aria-label="Sort projects"><option>Default order</option><option>Lowest progress</option><option>Highest progress</option><option>Project name</option></select></div>
          <div class="v-results"></div>
        </section>
        <aside class="v-box"><header><h2>Project status</h2></header>
          <div class="v-ring" style="background:conic-gradient(${gradient||'#edf1f5 0% 100%'})"><div><b>${rows.length}</b>Projects</div></div>
          ${Array.from(groups,([s,n])=>`<button class="v-key" data-state="${esc(s)}" style="--ink:${color(s)}"><span>${esc(s)}</span><b>${n}</b><small>${Math.round(100*n/rows.length)}%</small></button>`).join('')}
        </aside>
      </div>${actions}
    </section>`;
    const [filter,sort]=el.querySelectorAll('.v2 select');
    const search=el.querySelector('.v-controls input'), results=el.querySelector('.v-results');
    function update() {
      const q=search.value.trim().toLowerCase();
      const matches=rows.filter(({p,state})=>(!filter.value||state===filter.value)&&
        [p.name,p.code,p.manager,p.client,p.location].some(v=>String(v??'').toLowerCase().includes(q)));
      if(sort.selectedIndex) matches.sort((a,b)=>sort.selectedIndex===3?String(a.p.name).localeCompare(String(b.p.name)):(a.pct-b.pct)*(sort.selectedIndex===1?1:-1));
      results.innerHTML=matches.map(({p,pct,state},i)=>`
        <button class="v-project" data-index="${i}" style="--ink:${color(state)}">
          <span><strong>${esc(p.name||'Unnamed project')}</strong><small>${esc([p.code,p.client].filter(Boolean).join(' · '))}</small></span>
          <span class="v-meter"><span><i style="width:${pct}%"></i></span>${pct}%</span>
          <span class="v-state">${esc(state)}</span>${icon(4)}
        </button>`).join('') || '<p role="status">No matching projects</p>';
      results.onclick=e=>{
        const button=e.target.closest('[data-index]');
        if(button) open(matches[Number(button.dataset.index)].p);
      };
      el.querySelectorAll('[data-metric]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.metric===filter.value)));
    }
    filter.onchange=sort.onchange=search.oninput=update;
    el.querySelectorAll('[data-metric],[data-state]').forEach(b=>b.onclick=()=>{
      filter.value=b.dataset.metric??b.dataset.state;
      search.value='';
      update();
    });
    update();
  }
  root.AlmPortfolio={render,summarize};
})(globalThis);
