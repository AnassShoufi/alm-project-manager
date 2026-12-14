import test from 'node:test';import assert from 'node:assert/strict';
import {createAlmRuntime} from './supabase-runtime.mjs';
test('runtime remains closed until a valid Auth session is restored',async()=>{const client={auth:{getUser:async()=>({data:{user:null},error:null}),signOut:async()=>({error:null})}};const runtime=createAlmRuntime({createClient:()=>client});assert.equal(await runtime.restore(),null);assert.equal(runtime.getSession(),null);assert.throws(()=>runtime.getRepository(),/authenticated/);assert.throws(()=>runtime.getStorage(),/authenticated/)});
