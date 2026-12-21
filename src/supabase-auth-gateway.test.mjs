import test from 'node:test';import assert from 'node:assert/strict';
import {canAccess,createAlmAuth} from './supabase-auth-gateway.mjs';
const admin={user_id:'683b4481-f0bf-4752-b3bf-a846c0d0617b',display_name:'Anass Shoufi',role:'super_admin',is_active:true};
const wael={user_id:'3146d9b3-9613-4a1a-bc39-b1d50774c0c9',display_name:'Wael',role:'full_access',is_active:true};
const karim={user_id:'02e677b3-1b2e-43a5-9393-c29ef2acbd01',display_name:'Karim',role:'full_access',is_active:true};
const shadi={user_id:'0ef84f74-59d4-49d2-a4cb-8f1971ae609c',display_name:'Shadi',role:'full_access',is_active:true};
test('Super Admin controls system and users',()=>{assert.equal(canAccess(admin,'user_management','delete'),true);assert.equal(canAccess(wael,'user_management','view'),false)});
test('Tender access is UUID-based and only view/add',()=>{for(const p of [admin,wael,karim]){assert.equal(canAccess(p,'tenders','view'),true);assert.equal(canAccess(p,'tenders','add'),true);assert.equal(canAccess(p,'tenders','edit'),false)}assert.equal(canAccess(shadi,'tenders','view'),false);assert.equal(canAccess({...wael,display_name:'Changed label'},'tenders','view'),true)});
test('Full access cannot delete base projects or manage roles',()=>{assert.equal(canAccess(wael,'projects','delete'),false);assert.equal(canAccess(wael,'role_management','edit'),false);assert.equal(canAccess(wael,'projects','edit'),true)});
test('Inactive and unknown roles/modules/actions denied',()=>{assert.equal(canAccess({...wael,is_active:false},'projects','view'),false);assert.equal(canAccess({...wael,role:'GM'},'projects','view'),false);assert.equal(canAccess(wael,'unlisted_module','view'),false);assert.equal(canAccess(wael,'projects','approve'),false)});
test('Auth gateway accepts initialized client without createClient',async()=>{const client={auth:{getSession:async()=>({data:{session:null},error:null}),getUser:async()=>({data:{user:null},error:null})}};const auth=createAlmAuth({uiClient:client});assert.equal(await auth.restoreSession(),null)});
test('stale persisted session is cleared and treated as signed out',async()=>{let cleared=false;const client={auth:{getSession:async()=>({data:{session:{user:{id:'u1'}}},error:null}),getUser:async()=>({data:{user:null},error:{code:'AuthSessionMissingError',message:'Auth session missing!'}}),signOut:async(options)=>{cleared=options?.scope==='local';return {error:null}}}};const auth=createAlmAuth({uiClient:client});assert.equal(await auth.restoreSession(),null);assert.equal(cleared,true)});
test('auth gateway rejects inactive app_users profile',async()=>{let signedOut=false;const client={rpc:async()=>({data:'ready'}),auth:{signInWithPassword:async()=>({data:{user:{id:'u1'}},error:null}),signOut:async()=>{signedOut=true}},from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:{user_id:'u1',is_active:false,role:'full_access'},error:null})})})})};const auth=createAlmAuth({createClient:()=>client});await assert.rejects(()=>auth.signIn('a@b.com','pw'),/not an active/);assert.equal(signedOut,true)});

const pm={user_id:'11111111-2222-4333-8444-555555555555',display_name:'Project Manager',role:'project_manager',is_active:true};
test('Project Manager has operational CRUD but no project administration or tenders',()=>{
 for(const action of ['view','add','edit','delete','upload']) assert.equal(canAccess(pm,'documents',action),true);
 assert.equal(canAccess(pm,'projects','view'),true);
 assert.equal(canAccess(pm,'projects','delete'),false);
 assert.equal(canAccess(pm,'user_management','view'),false);
 assert.equal(canAccess(pm,'tenders','view'),false);
});
test('Project Manager profile is accepted by Auth gateway',async()=>{
 const client={
  rpc:async()=>({data:'ready'}),
  auth:{signInWithPassword:async()=>({data:{user:{id:pm.user_id}},error:null}),signOut:async()=>({error:null})},
  from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:pm,error:null})})})})
 };
 const auth=createAlmAuth({createClient:()=>client});
 const session=await auth.signIn('pm@example.com','password');
 assert.equal(session.profile.role,'project_manager');
});
for(const state of ['expired','issuing','unknown']){
 test('no project profile while '+state,async()=>{
  let profile=false;const client={auth:{signInWithPassword:async()=>({data:{user:{id:'uid'}}}),signOut:async()=>({})},rpc:async()=>({data:state}),from(){profile=true}};
  await assert.rejects(createAlmAuth({uiClient:client}).signIn('u@example.org','example'));
  assert.equal(profile,false);
 });
}
