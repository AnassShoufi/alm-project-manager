import test from 'node:test';import assert from 'node:assert/strict';
import {parseMoney} from './migration-payload-preview.mjs';
test('parseMoney accepts integer and decimal strings with thousands separators',()=>{for(const [v,n] of [['100',100],['1,000.50',1000.5],['-25.75',-25.75]]){const issues=[];assert.equal(parseMoney(v,'test',issues),n);assert.equal(issues.length,0)}});
test('parseMoney blocks blank and malformed values without converting them to zero',()=>{for(const v of ['',null,undefined,'1,00.00','abc']){const issues=[];assert.equal(parseMoney(v,'test',issues),null);assert.equal(issues.length,1);assert.equal(issues[0].severity,'blocking')}});
