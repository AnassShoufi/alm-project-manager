export async function loginState(client){
 const {data,error}=await client.rpc('alm_login_state');
 if(error||!['ready','required','expired','issuing'].includes(data))throw Error('Cannot verify password status. Reconnect and try again.');
 return data;
}
async function authenticated(client,email,current,body){
 const {createClient}=await import('https://esm.sh/@supabase/supabase-js@2');
 const auth=await import('./supabase-auth-gateway.mjs');
 const temp=createClient(auth.ALM_SUPABASE_URL,auth.ALM_SUPABASE_PUBLISHABLE_KEY,{auth:{storageKey:'alm-check-'+crypto.randomUUID(),persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
 const {data,error}=await temp.auth.signInWithPassword({email,password:current});
 if(error||!data.session)throw Error('Cannot verify your current ERP password. Check your credentials and connection.');
 try{
  const session=(await client.auth.getSession()).data.session;
  if(session?.user.id!==data.user.id)throw Error('Account changed. Sign in again.');
  const r=await temp.functions.invoke('alm-staff-password',{body});
  if(r.error){
   let message;try{message=(await r.error.context.json()).error}catch{}
   throw Error(message||'Operation not confirmed. Check account status before retrying.');
  }
  if(!r.data?.ok)throw Error('Operation not confirmed.');
  return r.data;
 }finally{await temp.auth.signOut({scope:'local'}).catch(()=>{})}
}
export function passwordDialog(client,email,request=null,after=()=>{},forced=false){
 if(document.getElementById('almCredentialDialog'))return;
 const d=document.createElement('dialog');d.id='almCredentialDialog';
 d.style.cssText='visibility:visible!important;width:min(430px,92vw);max-height:93vh;border:none;padding:26px;border-radius:16px;color:#102342;background:white;font:15px/1.45 system-ui;box-shadow:0 14px 65px #10234235;margin:auto';
 d.innerHTML=`<style>
 #almCredentialDialog::backdrop{background:#061533ad}
 #almCredentialDialog label{display:block;font-weight:600;font-size:14px;margin:13px 0}
 #almCredentialDialog input:not([type=checkbox]){width:100%;padding:10px;border-radius:7px;border:1px solid #a9bbca;margin-top:5px;box-sizing:border-box}
 #almCredentialDialog button{border:0;border-radius:7px;padding:10px;margin:8px 8px 0 0;cursor:pointer;font-weight:600}
 #almCredentialDialog button:disabled{opacity:.5}
 </style><small style="color:#1664ad;font-weight:bold">ALM / ACCOUNT SECURITY</small>
 <h2 style="margin:10px 0;font-size:22px"></h2><strong style="overflow-wrap:anywhere"></strong>
 <form autocomplete="off"><p></p>
 <label><span></span><input name="current" type="password" autocomplete="current-password" required></label>
 <section></section><div role="alert" style="color:#a12c24"></div>
 <button type="button">Cancel</button><button type="submit" style="color:white;background:#1765ad"></button></form>`;
 const get=s=>d.querySelector(s),form=get('form'),err=get('[role=alert]'),cancel=get('button'),submit=get('[type=submit]');
 get('h2').textContent=request?(request.action==='create'?'Create employee':'Reset employee password'):(forced?'Set your personal password':'Change password');
 get('strong').textContent=request?.email||email;
 get('p').textContent=request?'We will show the starter password once. The employee must replace it before accessing company data.':'Choose a different password. Sign in again after saving.';
 get('span').textContent=request?'Your Super Admin password':forced?'Current or starter password':'Current password';
 get('section').innerHTML=request?'<label><input type="checkbox" required> I verified the employee’s email and authorize activation.</label>':'<label>New password · 12+ characters<input name="password" type="password" required autocomplete="new-password" minlength="12"></label><label>Confirm password<input name="again" type="password" required autocomplete="new-password"></label>';
 if(forced)cancel.textContent='Sign out';
 submit.textContent=request?'Generate password':'Save password';
 let pending=false,finished=false;
 const clear=()=>{form.reset();d.close();d.remove()};
 const hide=()=>clear();
 window.addEventListener('pagehide',hide,{once:true});
 d.onclose=()=>window.removeEventListener('pagehide',hide);
 d.oncancel=e=>{e.preventDefault();cancel.click()};
 cancel.onclick=async()=>{if(pending)return;clear();if(!request&&(forced||finished)){try{await client.auth.signOut({scope:'local'})}finally{location.replace('./')}}};
 form.onsubmit=async e=>{
  e.preventDefault();if(pending||finished)return;
  const {current,password,again}=Object.fromEntries(new FormData(form));
  if(!request&&(password!==again||password===current)){err.textContent='Use a different password and enter it identically twice.';return}
  pending=cancel.disabled=submit.disabled=true;err.textContent='Verifying…';
  try{
   const r=await authenticated(client,email,current,request?{...request,verified:true}:{action:'change',password,current});
   finished=true;form.reset();form.replaceChildren();
   const note=document.createElement('p');note.textContent=request?'Password set. Share it privately with this employee only.':'Password changed. Sign in with the new password.';form.append(note);
   if(request){
    const secret=document.createElement('input');secret.readOnly=true;secret.value=r.password;secret.setAttribute('aria-label','Starter password');secret.onclick=()=>secret.select();
    const copy=document.createElement('button');copy.type='button';copy.textContent='Copy password';
    copy.onclick=async()=>{try{await navigator.clipboard.writeText(secret.value);copy.textContent='Copied'}catch{secret.select();copy.textContent='Press Ctrl+C'}};
    form.append(secret,copy);after();
   }
   cancel.textContent=request?'Clear and close':'Sign in';form.append(cancel);
  }catch(e){err.textContent=e.message;if(form.elements.current)form.elements.current.value=''}
  finally{pending=cancel.disabled=submit.disabled=false}
 };
 document.body.append(d);d.showModal();
}
export function addChangeButton(client,email,anchor){
 if(document.getElementById('almPersonalPassword'))return;
 const b=document.createElement('button');b.id='almPersonalPassword';b.type='button';b.textContent='Change password';
 if(anchor)anchor.before(b);
 else{
  const admin=!!document.getElementById('almUserAdminButton');
  b.style.cssText='position:fixed;right:'+(admin?263:111)+'px;top:14px;z-index:1500;cursor:pointer;border:none;border-radius:7px;background:#e1edfa;color:#13355a;padding:8px 12px;font-weight:600';
  if(innerWidth<700){b.style.top='58px';b.style.right='12px';b.textContent='Password'}
  document.body.append(b);
 }
 b.onclick=()=>passwordDialog(client,email);
}
