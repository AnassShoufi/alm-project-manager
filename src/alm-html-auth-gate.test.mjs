import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');

test('ALM app is hidden before any UI is exposed',()=>{
 assert.ok(html.indexOf("alm-auth-pending")<html.indexOf("<body>"));
 assert.match(html,/html\\.alm-auth-pending body>\\*:/);
});

test('legacy hard-coded GM identity is removed and auth profile drives current user',()=>{
 assert.doesNotMatch(html,/const currentUser\\s*=\\s*\\{[\\s\\S]{0,160}Anass Shoufi/);
 assert.match(html,/var currentUser = window\\.currentUser/);
 assert.match(html,/window\\.currentUser=\\{name:p\\.display_name,role:p\\.role==='super_admin'\\?'Admin':'Full Access'/);
});

test('login gate uses Supabase runtime and does not contain privileged service key',()=>{
 assert.match(html,/import\\('https:\\/\\/esm\\.sh\\/@supabase\\/supabase-js@2'\\)/);
 assert.match(html,/createAlmRuntime\\(\\{createClient\\}\\)/);
 assert.doesNotMatch(html,/service_role|SUPABASE_SERVICE_ROLE/i);
});

test('Full Access receives UI delete control where database policy permits it',()=>{
 assert.match(html,/currentUser\\.role === "Admin" \\|\\| currentUser\\.role === "Full Access"/);
});
