import test from 'node:test';
import assert from 'node:assert/strict';
import {holm} from '../benchmark/analysis.mjs';
import {orderPairs,verdict,estimate} from '../studio/search.mjs';
import {engine,protocol,fingerprints} from '../benchmark/io.mjs';
import {defaultEdit} from '../studio/core.mjs';
test('Holm adjusts only the three primary comparisons',()=>{
  for(const [raw,expected] of [[[.5,1,.5],[1,1,1]],[[.04,.002,.025],[.05,.006,.05]]]){
    const methods=Object.fromEntries(['random','uncertainty','disagreement','pilot'].map((k,i)=>[k,{permutationP:raw[i]??.01}]));
    holm(methods);
    assert.deepEqual(Object.values(methods).map(row=>row.holmP),[...expected,undefined]);
  }
});
test('confirm only complete matched repetitions in the planned direction',()=>{
  const pairs=orderPairs(749);
  assert.equal(pairs.length,protocol.confirmationPairs);
  assert.ok(new Set(pairs.map(p=>p[0])).size===2);
  const exact=Array.from({length:19},()=>[1,2]);
  assert.ok(!verdict(exact,1).confirmed);
  assert.ok(!verdict([...exact,[1,0]],1).confirmed);
  const marginal=verdict([...exact,[2,1]],1);
  assert.equal(marginal.confirmed,true);
  assert.ok(Math.abs(marginal.p-21/(2**20))<1e-12);
  assert.ok(marginal.p*protocol.budgetFamilyCeiling<.05);
  assert.ok(!verdict([...exact,[1,1]],2).confirmed);
  assert.ok(!verdict([...exact.slice(1),[1,1],[1,1]],1).confirmed);
});
test('the study lock covers the plan and the actual module',()=>{
  for(const key of ['benchmark/PROTOCOL.md','studio/engine.wasm','studio/reference.json','benchmark/analysis.mjs']){
    assert.ok(fingerprints()[key]);
  }
});
test('the pilot is invariant to outcomes and post-contact telemetry',()=>{
  const e=engine();
  const obs=Array.from({length:3},(_,j)=>({y:-2,ms:1100,vy:-8,release:600,gate:1,exitY:34+j,position:21}));
  const a=estimate(e,defaultEdit,obs), b=estimate(e,defaultEdit,obs.map(r=>({...r,gate:2,exitY:80})));
  for(const k of ['drift','vy','sigma'])assert.equal(a[k],b[k]);
});
