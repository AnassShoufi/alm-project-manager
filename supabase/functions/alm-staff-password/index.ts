import {createClient} from 'npm:@supabase/supabase-js@2';
const owner='683b4481-f0bf-4752-b3bf-a846c0d0617b';
const roles=['project_manager','full_access','cfo'];
const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
function generate(){
 const alphabet='ABCDEFGHJKMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
 return 'Aa7!'+Array.from(crypto.getRandomValues(new Uint8Array(22)),n=>alphabet[n%alphabet.length]).join('');
}
Deno.serve(async (req:Request)=>{
 const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,apikey,content-type,x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'};
 const respond=(status:number,body:Record<string,unknown>)=>Response.json(body,{status,headers});
 const fail=(message:string,status=400)=>respond(status,{error:message});
 if(req.method==='OPTIONS')return respond(200,{});
 if(req.method!=='POST')return fail('POST required',405);
 try{
  const token=req.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if(!token)return fail('Sign in again.',401);
  const url=Deno.env.get('SUPABASE_URL')!,key=Deno.env.get('SUPABASE_ANON_KEY')!;
  const admin=createClient(url,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,options);
  const auth=await admin.auth.getUser(token),user=auth.data.user;
  if(auth.error||!user)return fail('Sign in again.',401);
  const caller=createClient(url,key,{...options,global:{headers:{Authorization:'Bearer '+token}}});
  const state=await caller.rpc('alm_login_state');
  if(state.error||!['required','ready'].includes(state.data))return fail('Sign out and sign in again.',403);
  const profile=async(id:string)=>{
   const {data,error}=await admin.from('app_users').select('user_id,role,is_active,email').eq('user_id',id).maybeSingle();
   return !error&&data?.is_active===true?data:null;
  };
  const actor=await profile(user.id);
  if(!actor||actor.email?.toLowerCase()!==user.email?.toLowerCase())return fail('Account unavailable.',403);
  const body=await req.json();
  const isAdmin=actor.role==='super_admin'&&actor.user_id===owner&&state.data==='ready';
  if(body.action==='list'&&isAdmin){
   const r=await admin.from('alm_password_state').select('user_id,phase');
   if(r.error)return fail('Cannot load password status.');
   return respond(200,{states:r.data});
  }
  const claims=JSON.parse(atob(token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));
  const now=Date.now()/1000;
  if(claims.sub!==user.id||!claims.amr?.some((a:{method:string,timestamp:number})=>a.method==='password'&&a.timestamp>=now-180&&a.timestamp<=now+30))return fail('Confirm your current password again.',403);
  const complete=async(target:string,gen:string,previous:string)=>{
   const done=await admin.rpc('alm_complete_password',{target,gen,previous});
   return !done.error&&done.data===true;
  };
  if(body.action==='change'){
   const password=body.password;
   if(typeof password!=='string'||password.length<12||new TextEncoder().encode(password).length>72||password===body.current)return fail('Use a different password of at least 12 characters (maximum 72 bytes).');
   const flag=await admin.from('alm_password_state').select('generation,phase').eq('user_id',user.id).maybeSingle();
   if(flag.error||(flag.data?.phase??'ready')!==state.data)return fail('Account changed. Sign in again.');
   const res=await fetch(url+'/auth/v1/user',{method:'PUT',headers:{Authorization:'Bearer '+token,apikey:key,'Content-Type':'application/json'},body:JSON.stringify({password,current_password:body.current})});
   if(!res.ok)return fail('Password rejected. Check the current password and use a new, strong password.');
   const changed=await res.json();
   if(changed.id!==user.id)return fail('Update not confirmed.');
   if(state.data==='required'&&!await complete(user.id,flag.data.generation,'required'))return fail('Password changed but access is still locked. Contact the administrator.');
   return respond(200,{ok:true});
  }
  if(!isAdmin||!['reset','create'].includes(body.action)||body.verified!==true)return fail('Super Admin and verified employee address required.',403);
  const email=String(body.email||'').trim().toLowerCase();
  if(!email||email===user.email.toLowerCase())return fail('Choose another employee.');
  let id=body.id;
  if(body.action==='create'){
   const role=body.role,name=String(body.name||'').trim(),projects=body.projects;
   if(!['project_manager','full_access'].includes(role)||!name||name.length>100||!Array.isArray(projects)||projects.length>(role==='project_manager'?1:0))return fail('Check name, role and project.');
   if(projects.length){
    const p=await admin.from('projects').select('id').eq('id',projects[0]).maybeSingle();
    if(p.error||!p.data)return fail('Project not found.');
   }
   const created=await admin.auth.admin.createUser({email,email_confirm:false,user_metadata:{display_name:name}});
   if(created.error||!created.data.user)return fail('Could not create account. For an existing user use Reset password.');
   id=created.data.user.id;
   const insert=await admin.from('app_users').insert({user_id:id,email,display_name:name,role,is_active:true});
   if(insert.error)return fail('Account created but profile setup failed. Contact administrator.');
   if(projects.length){
    const grant=await admin.from('user_project_access').insert({user_id:id,project_id:projects[0],access_level:'project_manager',is_active:true,granted_by:user.id});
    if(grant.error)return fail('Account created. Assign the project and reset password manually.');
   }
  }
  if(typeof id!=='string'||id===user.id||id===owner)return fail('Invalid employee.',403);
  const target=await profile(id);
  if(!target||!roles.includes(target.role)||target.email?.toLowerCase()!==email)return fail('Inactive or protected account.',403);
  const account=await admin.auth.admin.getUserById(id);
  if(account.error||account.data.user?.email?.toLowerCase()!==email)return fail('Email does not match the Auth account.');
  const start=await admin.rpc('alm_begin_issue',{target:id});
  if(start.error||!start.data)return fail('Another reset is in progress. Try again in two minutes.');
  const password=generate();
  const reset=await admin.auth.admin.updateUserById(id,{password,email_confirm:true});
  if(reset.error||reset.data.user?.id!==id||!await complete(id,start.data,'issuing'))return fail('Reset not confirmed. Access locked. Retry in two minutes.');
  return respond(200,{ok:true,email,password});
 }catch{return fail('Operation not confirmed. Check account status before retrying.',500)}
});
