// Runtime composition root. Caller supplies the official Supabase JS createClient.
import {createAlmAuth} from './supabase-auth-gateway.mjs';
import {createAlmRepository} from './supabase-repository.mjs?v=classic-15';
import {createAlmProjectAdapter} from './supabase-project-adapter.mjs';
import {createAlmStorage} from './supabase-storage.mjs?v=classic-17';

export function createAlmRuntime({createClient}={}){
 const auth=createAlmAuth({createClient});
 let session=null,repository=null,storage=null,projectAdapter=null;
 function bind(profile){
  session=profile?{user:profile.user,profile:profile.profile}:null;
  repository=session?createAlmRepository({client:auth.client,getProfile:()=>session?.profile||null}):null;
  projectAdapter=repository?createAlmProjectAdapter({repository}):null;
  storage=session?createAlmStorage({client:auth.client,getProfile:()=>session?.profile||null}):null;
  return session;
 }
 async function restore(){const restored=await auth.restoreSession();if(!restored){bind(null);return null;}return bind(restored);}
 async function signIn(email,password){return bind(await auth.signIn(email,password));}
 async function signOut(){await auth.signOut();bind(null);}
 function requireReady(){if(!session||!repository||!storage)throw new Error('ALM ERP requires an authenticated, active user session.');}
 function getSession(){return session;}
 function getRepository(){requireReady();return repository;}
 function getStorage(){requireReady();return storage;}
 function getProjectAdapter(){requireReady();return projectAdapter;}
 return Object.freeze({auth,restore,signIn,signOut,getSession,getRepository,getStorage,getProjectAdapter});
}
