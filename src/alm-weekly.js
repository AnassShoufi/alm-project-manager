// Presentation only. Render saved weekly values without changing report records.
(function (root) {
'use strict';
const rows = a => Array.isArray(a) ? a.filter(x => x && typeof x === 'object' && Object.values(x).some(present)) : [];
function present(v) { return v != null && String(v).trim() !== ''; }
const esc = v => String(present(v) ? v : '—').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num = v => present(v) && Number.isFinite(Number(v)) ? Number(v) : null;
const fmt = v => v == null ? '—' : v.toLocaleString('en-US',{maximumFractionDigits:3});
const img = s => /^data:image\/(?:png|jpe?g|webp|gif);base64,[a-z0-9+/=\s]+$/i.test(s) ? s : '';
function date(v) {
  if (!/^\d{4}-\d\d-\d\d$/.test(v)) return esc(v);
  const d = new Date(v+'T00:00:00Z');
  return isNaN(d) ? esc(v) : d.toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric',timeZone:'UTC'});
}
function totals(a) {
  const items = rows(a);
  return ['planned','actual'].map(k=>items.length && items.every(x=>num(x[k])!=null)
    ? items.reduce((t,x)=>t+num(x[k]),0) : null);
}
function ratio(p,a) { return p>0 && a!=null && a>=0 ? Math.round(a/p*100) : null; }
function ring(label,data,color) {
  const [p,a]=totals(data), value=ratio(p,a);
  return '<div class="wr-ring"><svg aria-hidden="true" viewBox="0 0 80 80"><circle cx="40" cy="40" r="34" fill="none" stroke="#e3eaf2" stroke-width="8"/>'+
    (value>0?'<circle cx="40" cy="40" r="34" fill="none" stroke="'+color+'" stroke-width="8" pathLength="100" stroke-dasharray="'+Math.min(value,100)+' 100" transform="rotate(-90 40 40)"/>':'')+
    '</svg><b style="font-size:'+(value>=1000?12:16)+'px">'+(value==null?'—':value+'%')+'</b><div><strong>'+label+'</strong><span>Actual <b>'+fmt(a)+'</b></span><span>Plan <b>'+fmt(p)+'</b></span></div></div>';
}
function trend(project,r) {
  const history=rows(project.weeklyReports).filter(x=>x!==r && num(x.weekNumber)!=null && num(x.weekNumber)<num(r.weekNumber))
    .sort((a,b)=>a.weekNumber-b.weekNumber).slice(-5).concat(r);
  const series=history.map(x=>totals(x.manpower));
  const max=Math.max(1,...series.flat().filter(v=>v!=null));
  return '<div class="wr-trend"><strong>Workforce by week</strong><small>Plan <i></i> Actual <i></i></small><div class="wr-bars">'+
    series.map((pair,i)=>'<div>'+pair.map((n,j)=>'<span data-n="'+fmt(n)+'" style="height:'+Math.max(0,Math.round(n/max*37))+'px;background:'+(j?'#008579':'#a4b8d3')+'">'+fmt(n)+'</span>').join('')+
    '<b>W'+esc(history[i].weekNumber)+'</b></div>').join('')+'</div></div>';
}
const shared = `
.wr-grid,.wr-grid *{box-sizing:border-box}
.wr-grid{display:grid;grid-template-columns:1fr 1fr 1.85fr;gap:8px;color:#102747;font:13px/1.4 Arial,sans-serif;break-inside:avoid}
.wr-ring,.wr-trend{border:1px solid #dae3ed;background:white;border-radius:10px;padding:10px;min-width:0}
.wr-ring{display:grid;grid-template-columns:auto 1fr;align-items:center;position:relative;gap:9px}
.wr-ring svg{grid-area:1/1;width:70px}.wr-ring>b{grid-area:1/1;position:relative;width:70px;text-align:center}
.wr-ring span{display:block;color:#53657c;font-size:12px}.wr-ring span b{color:#102747}
.wr-trend small{float:right;color:#52637a}.wr-trend i{display:inline-block;width:8px;height:8px;background:#a4b8d3;border-radius:50%;margin-right:4px}.wr-trend i+i{background:#008579}
.wr-bars{display:flex;justify-content:space-around;margin:18px 0 14px;height:37px;border-bottom:1px solid #c7d2e1;background:linear-gradient(#e6edf5 1px,transparent 1px) 0 0/100% 50%}
.wr-bars>div{flex:1;display:flex;position:relative;align-items:end;justify-content:center;gap:2px}
.wr-bars span{display:flex;justify-content:center;width:42%;max-width:24px;border-radius:3px 3px 0 0;font:10px/1 Arial;position:relative;align-items:flex-start;text-indent:0;white-space:nowrap;line-height:0;transform:translateY(0);color:transparent}
.wr-bars span:before{content:attr(data-n);position:absolute;top:-8px;color:#183657}
.wr-bars b{position:absolute;top:100%;font-size:10px}
@media screen and (max-width:800px){.wr-grid{grid-template-columns:1fr 1fr}.wr-trend{grid-column:1/-1}.wr-ring{padding:6px;gap:4px;grid-template-columns:1fr;justify-items:center}.wr-ring svg,.wr-ring>b{width:58px}}
`;
function dashboard(p,r) {
  return '<div class="wr-grid">'+ring('Manpower',r.manpower,'#008579')+ring('Equipment',r.equipment,'#2765d5')+trend(p,r)+'</div>';
}
function summary(p,sorted,drafts) {
  const r=sorted[0]?.report;
  return '<style>'+shared+'</style><div style="border-radius:12px;padding:14px;background:linear-gradient(110deg,#102443,#174783);margin:10px 0;color:white;font-size:14px">'+
    '<div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px"><strong style="color:white;border-left:4px solid #ffb331;padding-left:9px">'+
    (r?'Week '+esc(r.weekNumber)+' &nbsp; · &nbsp; '+date(r.startDate)+' – '+date(r.endDate)+' &nbsp; · &nbsp; '+esc(r.status||'Draft'):'Weekly reports')+
    '</strong><span>'+sorted.length+' reports &nbsp; / &nbsp; '+drafts+' drafts</span></div>'+
    (r?'<div style="margin-top:10px">'+dashboard(p,r)+'</div>':'')+'</div>';
}
function badge(v) {
  const tone=/^(closed|resolved|completed|approved|safe|good|excellent)$/i.test(v)?'ok':/^(open|pending|draft|in progress)$/i.test(v)?'warn':'';
  return '<span class="chip '+tone+'">'+esc(v)+'</span>';
}
function bar(n) {
  if(n==null)return '—';
  return '<div class="meter"><div><div style="width:'+Math.min(100,Math.max(0,n))+'%"></div></div>'+fmt(n)+'%</div>';
}
function table(a,columns) {
  return '<table><thead><tr>'+columns.map(([name])=>'<th>'+name+'</th>').join('')+'</tr></thead><tbody>'+
    rows(a).map(x=>'<tr>'+columns.map(([,key,render=esc])=>'<td>'+(typeof key==='function'?key(x):render(x[key]))+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
}
function resources(a,label,key) {
  return table(a,[[label,key],['Planned','planned'],['Actual','actual'],['Actual / plan',x=>bar(ratio(num(x.planned),num(x.actual)))],['Remarks','remarks']]);
}
const styles = `
@page{size:A4 portrait;margin:10mm 10mm 13mm;@bottom-right{content:counter(page) " / " counter(pages);font:9px Arial;color:#526781}}
*{box-sizing:border-box;print-color-adjust:exact;-webkit-print-color-adjust:exact}
body{margin:0;background:#e6edf4;font:12px/1.45 Arial,sans-serif;color:#142b4b;overflow-wrap:anywhere}
main,nav{max-width:940px;margin:auto}
nav{position:sticky;top:0;z-index:2;background:#102646;color:white;display:flex;align-items:center;padding:9px 16px;gap:8px}
nav strong{margin-right:auto}button{border:0;border-radius:6px;padding:10px 14px;font-weight:bold;color:#102646;cursor:pointer}#print{background:#ffbb43}
main{background:white;padding:22px;box-shadow:0 6px 24px #1531541c}
header{display:flex;align-items:center;gap:15px;padding:17px;background:linear-gradient(112deg,#0a1b34,#153f7a 76%,#205495);color:white;border-radius:10px 10px 0 0;border-left:6px solid #ffb332}
.logo{width:60px;height:60px;flex:none;display:grid;place-items:center;background:white;color:#132c55;border-radius:8px;font:bold 22px Arial}
.logo img{width:56px;height:56px;object-fit:contain}
header small{color:#ffd28a;letter-spacing:1.7px;font-weight:bold}
h1{margin:2px 0;font-size:25px;line-height:1.15}
.week{margin-left:auto;text-align:right;flex:none}.week b{display:block;font-size:21px}
.strip,.stats,.sign,.days,.photos{display:grid;gap:7px}
.strip,.stats{grid-template-columns:repeat(4,minmax(0,1fr));margin-bottom:9px}
.strip{padding:9px 12px;background:#edf3fa;border-radius:0 0 8px 8px}
.strip small,.stats small,.sign small{display:block;text-transform:uppercase;letter-spacing:.7px;color:#526581;font-size:9px;font-weight:bold}
.stats{margin-top:8px}.stats div{padding:7px 10px;background:#e8f6f3;border-left:3px solid #008579;border-radius:5px}
.stats div:nth-child(2){background:#fff4db;border-color:#e7a020}.stats div:nth-child(3){background:#edf0ff;border-color:#5867d9}.stats div:last-child{background:#e6f5ff;border-color:#289ddd}
.stats b{font-size:15px}
h2{display:flex;align-items:center;gap:8px;font-size:14px;margin:14px 0 5px;break-after:avoid;border-bottom:1px solid #d4dfed;padding-bottom:4px}
h2 b{background:#13335f;color:white;font-size:11px;padding:3px 7px;border-radius:4px}h2 small{margin-left:auto;color:#546883;font-size:11px}
.days{grid-template-columns:repeat(7,1fr);gap:4px}.days div{padding:5px 1px;border-radius:5px;background:#eef2f7;text-align:center}
.days b{display:block}.days .sunny{background:#ffefc5;color:#805100}.days .rainy,.days .stormy{background:#dceaff;color:#174789}.days .windy{background:#cef2e9}
table{border-collapse:collapse;width:100%;font-size:11px;line-height:1.35;overflow-wrap:anywhere}
thead{display:table-header-group}th{text-align:left;background:#1a3c68;color:white;font-size:10px}
td,th{padding:6px;vertical-align:top}td{border-bottom:1px solid #dce5f0;white-space:pre-line}
td:first-child{font-weight:bold}tr:nth-child(even){background:#f2f6fb}
tr,figure,.stats,.days,.strip,header,.sign,footer{break-inside:avoid}
.meter{display:flex;gap:5px;align-items:center;min-width:87px;font-weight:bold}.meter>div{flex:1;background:#dfe8f2;height:6px;border-radius:6px;overflow:hidden}.meter>div div{background:#058d81;height:100%}
.chip{display:inline-block;background:#e4edfb;color:#194890;padding:2px 7px;border-radius:10px;font-weight:bold;font-size:10px}
.ok{background:#cdf4e6;color:#065b49}.warn{background:#fff0cc;color:#834806}
.photos{grid-template-columns:1fr 1fr}figure{margin:0;border:1px solid #cfdae9;border-radius:7px;overflow:hidden;background:#f6f9fc}
figure img{width:100%;height:52mm;object-fit:contain;display:block;background:#e8eef6}
figcaption{padding:7px;white-space:pre-line}
.sign{grid-template-columns:repeat(3,1fr)}.sign div{border-top:3px solid #25887c;padding:8px;background:#f2f6fb}.sign b{display:block;margin:4px 0}
footer,.missing{margin-top:11px;color:#55677e;font-size:10px}footer{border-top:1px solid #d5e1ee;padding-top:6px;letter-spacing:.5px}
@media print{body{background:white;font-size:11px}nav{display:none}main{padding:0;box-shadow:none}td,th{padding:5px}table{font-size:10px}header{padding:12px}.wr-grid{grid-template-columns:1fr 1fr 1.7fr}.wr-ring{padding:7px;gap:6px}.wr-ring svg,.wr-ring>b{width:62px}}
@media screen and (max-width:720px){main{padding:9px}header{flex-wrap:wrap;padding:10px;gap:8px}.strip,.stats{grid-template-columns:1fr 1fr}.photos{grid-template-columns:1fr}.days{grid-template-columns:repeat(4,1fr)}.scroll{overflow:auto}table{min-width:580px}.sign{grid-template-columns:1fr}}
`;
function html(p,r,logo) {
  const h=r.hse||{}, review=r.reviewApproval||{}, missing=[];
  let count=0;
  function title(label,sub='') {
    return '<h2><b>'+String(++count).padStart(2,'0')+'</b>'+label+'<small>'+sub+'</small></h2>';
  }
  function section(label,a,render) {
    if(!rows(a).length){missing.push(label);return '';}
    return title(label)+'<div class="scroll">'+render(a)+'</div>';
  }
  const grid=(cls,pairs)=>'<div class="'+cls+'">'+pairs.map(([key,value])=>'<div><small>'+key+'</small><b>'+value+'</b></div>').join('')+'</div>';
  const days=['Saturday','Sunday','Monday','Tuesday','Wednesday','Thursday','Friday'];
  const issues=rows(r.siteIssues);
  const photos=rows(r.progressPhotos);
  const page=esc(p.name)+' · Week '+esc(r.weekNumber);
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+page+' · Weekly progress</title><style>'+shared+styles+'</style></head><body>'+
    '<nav><strong>Weekly report preview</strong><button id="close">Close</button><button id="print">Print / Save PDF</button></nav><main>'+
    '<header><div class="logo">'+(img(logo)?'<img alt="ALM" src="'+img(logo)+'">':'ALM')+'</div><div><small>WEEKLY PROGRESS REPORT</small><h1>'+esc(p.name)+'</h1>'+esc(p.code)+' &nbsp; · &nbsp; '+esc(p.location)+'</div>'+
    '<div class="week">'+badge(r.status||'Draft')+'<b>Week '+esc(r.weekNumber)+'</b>'+date(r.startDate)+' – '+date(r.endDate)+'</div></header>'+
    grid('strip',[['Client',esc(p.client)],['Project manager',esc(r.projectManager||p.manager)],['Project start',date(r.projectStartDate)],['Report date',date(r.reportDate)]])+
    dashboard(p,r)+grid('stats',[['Work activities',rows(r.workProgress).length],['Issues logged',issues.length],['HSE status',esc(h.status)],['Rain stoppage',present(r.rainStoppageHours)?esc(r.rainStoppageHours)+' h':'—']])+
    title('Site conditions',esc(r.overallWeather))+'<div class="days">'+days.map(d=>'<div class="'+(/^(sunny|rainy|stormy|windy)$/i.test(r.weather?.[d])?r.weather[d].toLowerCase():'')+'"><b>'+d.slice(0,3)+'</b>'+esc(r.weather?.[d])+'</div>').join('')+'</div>'+
    section('Work progress',r.workProgress,a=>table(a,[['Activity','activity'],['Location','location'],['This week','progress',v=>bar(num(v))],['Remarks','remarks']]))+
    section('Manpower',r.manpower,a=>resources(a,'Trade','trade'))+
    section('Equipment',r.equipment,a=>resources(a,'Equipment','name'))+
    section('Materials',r.materials,a=>table(a,[['Material','name'],['Unit','unit'],['Previous','availableFromPreviousWeek'],['Planned','planned'],['Delivered','delivered'],['Used','used'],['Balance','balance'],['Remarks','remarks']]))+
    section('Site issues &amp; delays',issues,a=>table(a,[['Activity','activity'],['Description','description'],['Impact','impact'],['Owner','responsibleParty'],['Action','requiredAction'],['Target','targetDate',date],['Status','status',badge]]))+
    section('HSE incidents',h.incidents,a=>table(a,[['Incident','incident'],['Date','date',date],['Location','location'],['Description','description'],['Immediate action','immediateAction'],['Status','status',badge]]))+
    section('HSE observations',h.observations,a=>table(a,[['Observation','observation'],['Date','date',date],['Location','location'],['Risk / finding','riskFinding'],['Recommendation','recommendedAction'],['Status','status',badge]]))+
    section('Corrective actions',h.correctiveActions,a=>table(a,[['Related to','relatedTo'],['Action','correctiveAction'],['Owner','responsibleParty'],['Target','targetDate',date],['Status','status',badge]]))+
    section('Site photographs',photos,a=>'<div class="photos">'+a.map((x,i)=>{
      const src=img(x.image||x.src);
      return '<figure>'+(src?'<img alt="Site photograph '+(i+1)+'" src="'+src+'">':'Image unavailable')+
      '<figcaption><b>'+(i+1)+' · '+esc(x.activity)+'</b> &nbsp; '+date(x.date)+'<br>'+esc(x.location)+(present(x.remarks)?' · '+esc(x.remarks):'')+'</figcaption></figure>';
    }).join('')+'</div>')+
    (missing.length?'<p class="missing">No entries recorded · '+missing.join(' · ')+'</p>':'')+
    title('Review &amp; approval')+'<div class="sign">'+['preparedBy','reviewedBy','approvedBy'].map((key,i)=>{
      const x=review[key]||{};
      return '<div><small>'+['Prepared by','Reviewed by','Approved by'][i]+'</small><b>'+esc(x.name)+'</b>'+esc(x.role)+'<br>'+date(x.date)+'</div>';
    }).join('')+'</div><footer>AL-MANSOUR ENGINEERING &amp; CONTRACTING LTD &nbsp; / &nbsp; '+page+' &nbsp; / &nbsp; CONFIDENTIAL</footer></main></body></html>';
}
root.almWeekly={html,summary};
})(globalThis);
