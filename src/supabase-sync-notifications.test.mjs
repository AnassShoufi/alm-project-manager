import test from 'node:test';
import assert from 'node:assert/strict';
const listeners = {};
const children = [];
const banner = {children:[],append(node){this.children.push(node);},firstElementChild:null};
const host = {prepend(node){children.unshift(node);}};
globalThis.document = {
  createElement(){return {style:{},children:[],setAttribute(){},append(node){this.children.push(node);},textContent:''};},
  getElementById(id){return id==='pageContent'?host:null;},
  querySelector(){return null;},body:host
};
globalThis.window = {addEventListener(name,fn){listeners[name]=fn;}};
await import('./supabase-sync-notifications.mjs');
test('cloud sync errors are surfaced as persistent user-visible alerts',()=>{
 listeners['alm:sync-error']({detail:{message:'network timeout'}});
 assert.equal(children.length,1);
 assert.equal(children[0].children.length,1);
 assert.match(children[0].children[0].textContent,/CLOUD SAVE FAILED/);
 assert.match(children[0].children[0].textContent,/network timeout/);
});
