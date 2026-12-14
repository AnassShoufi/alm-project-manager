// Runtime composition root. Caller supplies the official Supabase JS createClient.
import {createAlmAuth} from './supabase-auth-gateway.mjs';
import {createAlmRepository} from './supabase-repository.mjs';
import {createAlmStorage} from './supabase-storage.mjs';

export function createAlmRuntime({createClient}={}){
 const auth=createAlmAuth({createClient});
 let session=null,repository=null,storage=null;
 function bind(profile){
  session=profile?{user:profile.user,profile:profile.profile}:null;
  repository=session?createAlmRepository({client:auth.client,getProfile:()=>session?.profile||null}):null;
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
 return Object.freeze({auth,restore,signIn,signOut,getSession,getRepository,getStorage});
}
