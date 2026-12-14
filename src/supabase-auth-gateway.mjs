// Browser-only Supabase Auth gateway. Uses the publishable key only; never place service_role here.
export const ALM_SUPABASE_URL='https://wzgwpzzdurccghdudedi.supabase.co';
export const ALM_SUPABASE_PUBLISHABLE_KEY='sb_publishable_AVRUKSk26_46AmbWlV7WRw_orv9Q';
export function createAlmAuth({createClient,uiClient}){
 if(typeof createClient!=='function')throw new Error('Supabase JS createClient is required');
 const client=uiClient||createClient(ALM_SUPABASE_URL,ALM_SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
 async function signIn(email,password){
  const {data,error}=await client.auth.signInWithPassword({email:String(email||'').trim(),password});
  if(error)throw error;
  const user=data?.user;if(!user)throw new Error('Authentication returned no user.');
  const profile=await loadProfile(user.id);
  return {user,profile};
 }
 async function loadProfile(userId){
  const {data,error}=await client.from('app_users').select('user_id,display_name,role,is_active').eq('user_id',userId).maybeSingle();
  if(error)throw error;
  if(!data||!data.is_active) {await client.auth.signOut();throw new Error('This account is not an active ALM ERP user.');}
  if(!['super_admin','full_access'].includes(data.role)) {await client.auth.signOut();throw new Error('This account has no supported ALM ERP role.');}
  return data;
 }
 async function restoreSession(){
  const {data,error}=await client.auth.getUser();if(error)throw error;
  if(!data?.user)return null;
  return {user:data.user,profile:await loadProfile(data.user.id)};
 }
 async function signOut(){const {error}=await client.auth.signOut();if(error)throw error;}
 return {client,signIn,restoreSession,signOut};
}
export function canAccess(profile,module,action='view'){
 if(!profile||profile.is_active!==true)return false;
 const superAdmin=profile.role==='super_admin';
 const full=profile.role==='full_access';
 if(!superAdmin&&!full)return false;
 if(module==='user_management'||module==='system_settings'||module==='security'||module==='role_management'||module==='project_permissions')return superAdmin;
 if(module==='management')return superAdmin;
 if(module==='tenders')return ['view','add'].includes(action)&&['Anass Shoufi','Wael','Karim'].includes(profile.display_name);
 if(module==='projects'&&action==='delete')return superAdmin;
 if(['view','add','edit','delete','upload'].includes(action))return true;
 return false;
}
