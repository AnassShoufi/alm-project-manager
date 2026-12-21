import {passwordDialog,addChangeButton} from './alm-passwords.mjs';
// Super Admin-only in-app user and project assignment panel.
// Requires the reviewed project-manager migration and the alm-user-admin Edge Function.
const STYLE_ID='almUserAdminStyles';
const BUTTON_ID='almUserAdminButton';
const MODAL_ID='almUserAdminModal';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let busy=false;
function client(){return window.almRuntime?.auth?.client||null;}
function profile(){return window.almSession?.profile||null;}
function addStyles(){
 if(document.getElementById(STYLE_ID))return;
 const s=document.createElement('style');s.id=STYLE_ID;s.textContent=`
 #${BUTTON_ID}{position:fixed;right:112px;top:14px;z-index:2147482000;border:0;border-radius:7px;padding:8px 12px;background:#1976b8;color:#fff;font-weight:700;cursor:pointer}
 #${MODAL_ID}{position:fixed;inset:0;z-index:2147482500;background:#10182899;display:none;align-items:center;justify-content:center;padding:16px}
 #${MODAL_ID} .almua-panel{background:#fff;color:#17243a;width:min(980px,100%);max-height:92vh;overflow:auto;border-radius:12px;padding:20px;box-shadow:0 20px 60px #0003}
 #${MODAL_ID} input,#${MODAL_ID} select{padding:8px;border:1px solid #cbd5e1;border-radius:6px;max-width:100%}
 #${MODAL_ID} button{cursor:pointer;border:0;border-radius:6px;padding:8px 12px;background:#1976b8;color:#fff;font-weight:600}
 #${MODAL_ID} button.secondary{background:#e2e8f0;color:#17243a}
 #${MODAL_ID} .almua-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px}
 #${MODAL_ID} .almua-user{border:1px solid #e2e8f0;border-radius:8px;padding:12px;margin:10px 0}
 #${MODAL_ID} .almua-projects{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}
 #${MODAL_ID} .almua-projects label{background:#f1f5f9;border-radius:6px;padding:6px 8px;font-size:13px}
 #${MODAL_ID} .almua-status{white-space:pre-wrap;color:#475569;font-size:13px;margin:10px 0}
 @media(max-width:600px){#${BUTTON_ID}{right:95px;top:58px}#${MODAL_ID} .almua-panel{padding:12px}}
 `;
 document.head.appendChild(s);
}
function ensureUi(){
 if(document.getElementById(BUTTON_ID)||profile()?.role!=='super_admin')return;
 addStyles();
 const button=document.createElement('button');button.id=BUTTON_ID;button.type='button';button.textContent='Users & Projects';
 button.addEventListener('click',openPanel);document.body.appendChild(button);
 const modal=document.createElement('div');modal.id=MODAL_ID;modal.innerHTML=`
 <section class="almua-panel" role="dialog" aria-modal="true" aria-label="User and project management">
  <div style="display:flex;align-items:center;justify-content:space-between;gap:12px"><h2 style="margin:0">User & Project Management</h2><button type="button" class="secondary" data-close>Close</button></div>
  <p style="color:#64748b;font-size:13px">Only Super Admin can invite users, change roles and assign projects. Project Managers can access assigned projects only.</p>
  <div class="almua-user">
   <h3 style="margin:0 0 10px">Add a user</h3>
   <div class="almua-grid">
    <label>Full name<br><input id="almuaName" type="text" style="width:100%"></label>
    <label>Email<br><input id="almuaEmail" type="email" style="width:100%"></label>
    <label>Role<br><select id="almuaRole" style="width:100%"><option value="project_manager">Project Manager</option><option value="full_access">Full Access</option></select></label>
   </div>
   <div id="almuaInviteProjects" class="almua-projects"></div>
   <button type="button" id="almGenerateUser">Create &amp; generate password</button> <button class="secondary" id="almuaInvite" type="button">Send invitation</button>
  </div>
  <div id="almuaStatus" class="almua-status" aria-live="polite"></div>
  <h3>Existing users and assignments</h3>
  <div id="almuaUsers">Loading…</div>
 </section>`;
 modal.addEventListener('click',e=>{if(e.target===modal||e.target.closest('[data-close]'))modal.style.display='none';});
 document.body.appendChild(modal);
 document.getElementById('almGenerateUser').onclick=()=>{
  const name=document.getElementById('almuaName').value.trim(),field=document.getElementById('almuaEmail'),email=field.value.trim().toLowerCase(),role=document.getElementById('almuaRole').value;
  const projects=role==='project_manager'?selectedProjects(document.getElementById('almuaInviteProjects')):[];
  if(!name||!email||!field.checkValidity()||projects.length>1)return setStatus('Enter a valid name and email and select at most one project.');
  passwordDialog(client(),window.almSession.user.email,{action:'create',name,email,role,projects},()=>{field.value='';document.getElementById('almuaName').value='';refresh()});
 };
 document.getElementById('almuaInvite').addEventListener('click',inviteUser);
 document.getElementById('almuaRole').addEventListener('change',renderInviteProjects);
}
function setStatus(text){const el=document.getElementById('almuaStatus');if(el)el.textContent=text||'';}
function selectedProjects(container){return [...container.querySelectorAll('input[type=checkbox]:checked')].map(x=>x.value);}
function projectChecks(projects,selected=[],prefix='almua'){return projects.map(p=>`<label><input type="checkbox" value="${esc(p.id)}" ${selected.includes(p.id)?'checked':''}> ${esc(p.name)}</label>`).join('');}
let cachedProjects=[];
function renderInviteProjects(){
 const el=document.getElementById('almuaInviteProjects');if(!el)return;
 el.innerHTML=document.getElementById('almuaRole').value==='project_manager'
  ? projectChecks(cachedProjects,[],'invite')
  : '<span style="color:#64748b;font-size:13px">Full Access users do not need project assignments.</span>';
}
async function loadData(){
 const c=client();if(!c)throw new Error('ALM session is not ready.');
 const [u,p,m]=await Promise.all([
  c.from('app_users').select('user_id,display_name,email,role,is_active').order('display_name'),
  c.from('projects').select('id,name').order('name'),
  c.from('user_project_access').select('user_id,project_id,is_active,expires_at')
 ]);
 if(u.error)throw u.error;if(p.error)throw p.error;if(m.error)throw m.error;
 cachedProjects=p.data||[];
 return {users:u.data||[],projects:cachedProjects,memberships:m.data||[]};
}
function renderUsers(data){
 const host=document.getElementById('almuaUsers');if(!host)return;
 host.innerHTML=(data.users||[]).map(u=>{
  const assigned=data.memberships.filter(m=>m.user_id===u.user_id&&m.is_active).map(m=>m.project_id);
  const isSelf=u.user_id===profile()?.user_id;
  const finance=u.role==='cfo';
  return `<article class="almua-user" data-user="${esc(u.user_id)}">
   <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><strong>${esc(u.display_name)}</strong><span style="font-size:12px;color:#64748b">${esc(u.email||'Email not recorded')} · ${u.is_active?'Active':'Inactive'}</span></div>
   <div class="almua-grid" style="margin-top:10px">
    <label>Role<br><select data-role ${isSelf||finance?'disabled':''}>
     ${finance?'<option value="cfo" selected>CFO · Project finance</option>':''}
     <option value="super_admin" ${u.role==='super_admin'?'selected':''} ${u.role==='super_admin'?'':'disabled'}>Super Admin</option>
     <option value="full_access" ${u.role==='full_access'?'selected':''}>Full Access</option>
     <option value="project_manager" ${u.role==='project_manager'?'selected':''}>Project Manager</option>
    </select></label>
    <label>Account status<br><select data-active ${isSelf?'disabled':''}><option value="true" ${u.is_active?'selected':''}>Active</option><option value="false" ${!u.is_active?'selected':''}>Inactive</option></select></label>
   </div>
   <div class="almua-projects" data-projects ${u.role==='project_manager'?'':'hidden'}>${projectChecks(data.projects,assigned,u.user_id)}</div>
   <div style="display:flex;justify-content:flex-end">${!isSelf&&u.is_active&&u.role!=='super_admin'?'<button type="button" class="secondary" data-reset>Reset / Generate password</button>':''}<button type="button" data-save ${isSelf?'disabled':''}>Save user & assignments</button></div>
  </article>`;
 }).join('')||'<p>No users found.</p>';
 host.querySelectorAll('[data-user]').forEach(card=>{
  const role=card.querySelector('[data-role]'),box=card.querySelector('[data-projects]');
  role.addEventListener('change',()=>{box.hidden=role.value!=='project_manager';});
  const reset=card.querySelector('[data-reset]');
  const employee=data.users.find(x=>x.user_id===card.dataset.user);
  if(reset&&employee)reset.onclick=()=>passwordDialog(client(),window.almSession.user.email,{action:'reset',id:employee.user_id,email:employee.email},refresh);
  card.querySelector('[data-save]').addEventListener('click',()=>saveUser(card));
 });
}
async function refresh(){
 setStatus('Loading users, projects and assignments…');
 try{const data=await loadData();renderUsers(data);renderInviteProjects();setStatus('Loaded '+data.users.length+' users and '+data.projects.length+' projects.');}
 catch(e){setStatus('Could not load management data: '+(e.message||e));}
}
async function openPanel(){const m=document.getElementById(MODAL_ID);if(!m)return;m.style.display='flex';await refresh();}
async function saveUser(card){
 if(busy)return;busy=true;
 const c=client(),id=card.dataset.user,role=card.querySelector('[data-role]').value,is_active=card.querySelector('[data-active]').value==='true';
 const selected=role==='project_manager'?selectedProjects(card.querySelector('[data-projects]')):[];
 try{
  setStatus('Saving user permissions…');
  const {error}=await c.from('app_users').update({role,is_active}).eq('user_id',id);
  if(error)throw error;
  const {data:existing,error:readError}=await c.from('user_project_access').select('project_id').eq('user_id',id);
  if(readError)throw readError;
  const wanted=new Set(selected);
  for(const row of existing||[]){
   if(!wanted.has(row.project_id)){
    const r=await c.from('user_project_access').update({is_active:false}).eq('user_id',id).eq('project_id',row.project_id);
    if(r.error)throw r.error;
   }
  }
  if(selected.length){
   const rows=selected.map(project_id=>({user_id:id,project_id,access_level:'project_manager',granted_by:profile().user_id,is_active:true,expires_at:null}));
   const r=await c.from('user_project_access').upsert(rows,{onConflict:'user_id,project_id'});
   if(r.error)throw r.error;
  }
  await refresh();setStatus('User role and project assignments saved.');
 }catch(e){setStatus('Save failed: '+(e.message||e));}
 finally{busy=false;}
}
async function inviteUser(){
 if(busy)return;busy=true;
 const name=document.getElementById('almuaName').value.trim(),email=document.getElementById('almuaEmail').value.trim(),role=document.getElementById('almuaRole').value;
 const projects=role==='project_manager'?selectedProjects(document.getElementById('almuaInviteProjects')):[];
 if(!name||!email){setStatus('Enter the user name and email.');busy=false;return;}
 try{
  setStatus('Sending invitation…');
  const {data,error}=await client().functions.invoke('alm-user-admin',{body:{action:'invite',display_name:name,email,role,project_ids:projects}});
  if(error)throw error;
  if(data?.error)throw new Error(data.error);
  document.getElementById('almuaName').value='';document.getElementById('almuaEmail').value='';
  await refresh();setStatus('Invitation sent. The user profile and selected project assignments were created.');
 }catch(e){setStatus('Invitation failed: '+(e.message||e)+'. Ensure the reviewed alm-user-admin Edge Function is deployed.');}
 finally{busy=false;}
}
function install(){
 if(profile()?.role==='super_admin')ensureUi();
 if(window.almSession?.user?.email)addChangeButton(client(),window.almSession.user.email);
}
window.addEventListener('alm:authenticated',install);
window.addEventListener('alm:signed-out',()=>{document.getElementById('almPersonalPassword')?.remove();document.getElementById('almCredentialDialog')?.remove();document.getElementById(BUTTON_ID)?.remove();document.getElementById(MODAL_ID)?.remove();});
if(window.almSession)install();
