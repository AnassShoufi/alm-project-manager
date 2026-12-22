import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');

test('ALM app is hidden before any UI is exposed',()=>{
 assert.ok(html.indexOf("alm-auth-pending")<html.indexOf("<body>"));
 assert.ok(html.includes("html.alm-auth-pending body>*:not(#almAuthGate)"));
});

test('legacy hard-coded identity is removed and auth profile drives current user',()=>{
 assert.equal(html.includes('const currentUser = {'),false);
 assert.ok(html.includes('var currentUser = window.currentUser'));
 assert.ok(html.includes("window.currentUser={name:p.display_name,role:p.role==='super_admin'?'Admin':(p.role==='project_manager'?'Project Manager':'Full Access')"));
});

test('login gate uses Supabase runtime and no privileged service key',()=>{
 assert.ok(html.includes("import('https://esm.sh/@supabase/supabase-js@2')"));
 assert.ok(html.includes('createAlmRuntime({createClient})'));
 assert.ok(html.includes("import('./src/alm-user-management.mjs')"));
 assert.doesNotMatch(html,/service_role|SUPABASE_SERVICE_ROLE/i);
});

test('Only an active Super Admin can manage the shared flagship image',()=>{
 assert.ok(html.includes('profile.role === "super_admin"'));
 assert.ok(html.includes('almCanManageFlagshipImage()'));
});

import './alm-mobile.test.mjs';
