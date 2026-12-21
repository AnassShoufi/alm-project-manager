// Browser-only Supabase Auth gateway. Uses the publishable key only; never place service_role here.
export const ALM_SUPABASE_URL='https://wzgwpzzdurccghdudedi.supabase.co';
export const ALM_SUPABASE_PUBLISHABLE_KEY='sb_publishable_AVRUKSk26_46AmbWlV7WRw_orv9Q5RW';
const TENDER_USER_IDS=new Set([
 '683b4481-f0bf-4752-b3bf-a846c0d0617b', // Anass
 '3146d9b3-9613-4a1a-bc39-b1d50774c0c9', // Wael
 '02e677b3-1b2e-43a5-9393-c29ef2acbd01'  // Karim
]);
const ACTIONS=new Set(['view','add','edit','delete','upload']);
const OPERATIONAL_MODULES=new Set([
 'projects','documents','drawings','boq','boq_files','reports','weekly_reports',
 'equipment','manpower','manpower_records','payments','variations',
 'subcontractors','subcontractor_work_items','subcontractor_progress_stages',
 'project_todos','progress_pictures'
]);
const ADMIN_MODULES=new Set(['user_management','system_settings','security','role_management','project_permissions','management']);
export function createAlmAuth({createClient,uiClient}={}){
 if(!uiClient&&typeof createClient!=='function')throw new Error('Provide Supabase JS createClient or an initialized uiClient.');
 const client=uiClient||createClient(ALM_SUPABASE_URL,ALM_SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
 async function signIn(email,password){
  const {data,error}=await client.auth.signInWithPassword({email:String(email||'').trim(),password});
  if(error)throw error;
  const user=data?.user;if(!user)throw new Error('Authentication returned no user.');
  const profile=await loadProfile(user.id,user.email);
  return {user,profile};
 }
 async function loadProfile(userId,email){
  const {loginState,passwordDialog}=await import('./alm-passwords.mjs');
  const state=await loginState(client);
  if(state==='required'){
   passwordDialog(client,email,null,()=>{},true);
   throw Error('Set a personal password to continue.');
  }
  if(state!=='ready'){
   await client.auth.signOut({scope:'local'});
   throw Error('Account updated. Sign in again with the latest password.');
  }
  const {data,error}=await client.from('app_users').select('user_id,display_name,role,is_active').eq('user_id',userId).maybeSingle();
  if(error)throw error;
  if(!data||!data.is_active){await client.auth.signOut();throw new Error('This account is not an active ALM ERP user.');}
  if(data.role==='cfo'){
   window.location.replace(new URL('./finance.html',window.location.href).href);
   throw new Error('Opening project finance…');
  }
  if(!['super_admin','full_access','project_manager'].includes(data.role)){await client.auth.signOut();throw new Error('This account has no supported ALM ERP role.');}
  return data;
 }
 async function restoreSession(){
  // A first visit has no persisted session; treat that as a normal signed-out state.
  const {data:sessionData,error:sessionError}=await client.auth.getSession();
  if(sessionError)throw sessionError;
  const storedSession=sessionData?.session;
  if(!storedSession?.user)return null;
  // Verify the stored session with Auth only after confirming one exists.
  const {data,error}=await client.auth.getUser();
  if(error){
   // A persisted token can exist without a valid Auth session (for example,
   // after an interrupted sign-in or stale browser storage). Clear only the
   // local session and return to the normal sign-in screen.
   if(error.code==='AuthSessionMissingError'||/auth session missing/i.test(error.message||'')){
    await client.auth.signOut({scope:'local'});
    return null;
   }
   throw error;
  }
  if(!data?.user)return null;
  return {user:data.user,profile:await loadProfile(data.user.id,data.user.email)};
 }
 async function requestPasswordReset(email,redirectTo){
  const {error}=await client.auth.resetPasswordForEmail(String(email||'').trim(),{redirectTo});
  if(error)throw error;
 }
 async function updatePassword(password){
  const {data,error}=await client.auth.updateUser({password});
  if(error)throw error;
  return data?.user||null;
 }
 async function signOut(){const {error}=await client.auth.signOut();if(error)throw error;}
 return {client,signIn,restoreSession,requestPasswordReset,updatePassword,signOut};
}
export function canAccess(profile,module,action='view'){
 if(!profile||profile.is_active!==true||!ACTIONS.has(action))return false;
 const isAdmin=profile.role==='super_admin',isFull=profile.role==='full_access',isProjectManager=profile.role==='project_manager';
 if(!isAdmin&&!isFull&&!isProjectManager)return false;
 if(module==='tenders')return TENDER_USER_IDS.has(profile.user_id)&&['view','add'].includes(action);
 if(ADMIN_MODULES.has(module))return isAdmin;
 if(!OPERATIONAL_MODULES.has(module))return false;
 if(module==='projects'&&action==='delete')return isAdmin;
 if(isProjectManager)return true;
 return true;
}
