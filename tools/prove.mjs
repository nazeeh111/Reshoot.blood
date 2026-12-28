#!/usr/bin/env node
// Offline verification. All commands are read-only. The test runner creates
// its own scratch files and removes them after use.
import {execFileSync} from 'node:child_process';
import {readdirSync,readFileSync} from 'node:fs';
import {parseArgs} from 'node:util';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

const root=fileURLToPath(new URL('..',import.meta.url));
process.chdir(root);
const {values:v}=parseArgs({options:{all:{type:'boolean'},json:{type:'boolean'},help:{type:'boolean'}}});
if(v.help){
  console.log('node tools/prove.mjs [--all] [--json]\nVerify example receipts, camera files and the controller. Add --all for all host tests and deterministic ledger replay.');
  process.exit(0);
}
const load=f=>JSON.parse(readFileSync(f));
const sha=f=>createHash('sha256').update(readFileSync(f)).digest('hex');
const check=(label,...args)=>{
  process.stderr.write('Checking '+label+'… ');
  const output=execFileSync(process.execPath,args,{encoding:'utf8',maxBuffer:8e6,stdio:['ignore','pipe','inherit']});
  process.stderr.write('ok\n');
  return output;
};
const receipt=(label,...args)=>JSON.parse(check(label,...args));
const result={source:'simulation',version:load('package.json').version,node:process.version,
  modules:Object.fromEntries(['engine','lab','reader'].map(m=>[m,sha('studio/'+m+'.wasm')]))};
const origin='experiments/grazing-contact/';
const source=receipt('grazing source','tools/reshoot.mjs','verify',origin+'source.take.json');
const rolled=receipt('grazing edit','tools/reshoot.mjs','verify',origin+'rerun.take.json');
assert.ok(source.verified&&rolled.verified&&source.controllerComplete&&rolled.controllerComplete);
assert.deepEqual([source.gate,rolled.gate],['A','B']);
result.grazing={before:source.gate,after:rolled.gate,lock:rolled.lock};
const twin=receipt('twin record','tools/twins.mjs','verify','experiments/hidden-contact/twin.json');
assert.ok(twin.verified);assert.deepEqual(twin.gates,[2,1]);
assert.equal(sha('experiments/hidden-contact/source-1.mp4'),sha('experiments/hidden-contact/source-2.mp4'));
result.twin={...twin,gates:['B','A']};
result.audit=receipt('ordered probability audit','tools/certify.mjs','--verify','frontier/results/grazing.json');
assert.ok(result.audit.verified);
check('saved controller evidence','hardware/check.mjs');
check('96 camera files and track decisions','optics/review.mjs');
const bank=receipt('camera scores','optics/score.mjs','--verify','optics/results');
assert.ok(bank.verified);result.originalReader=bank.modes;
result.probeChoice=receipt('100 randomized probe comparisons','tools/counterexample.mjs','verify','experiments/probe-choice/results').primary;
if(v.all){
  const paths=readdirSync('tests').filter(k=>k.endsWith('.test.mjs')).sort().map(k=>'tests/'+k);
  check('host tests','--test','--test-concurrency=1',...paths);
  const legacy=receipt('legacy overlap log','frontier/legacy-check.mjs');
  assert.deepEqual(legacy,load('frontier/legacy-overlaps.json'));
  result.overlappingPositions=legacy.duplicates;
  check('original study','benchmark/verify.mjs','benchmark/results','--replay');
  check('replication with distinct generator positions','frontier/replication.mjs','frontier/replication','--verify');
  check('C1 learning and C2 transfer','frontier/verify.mjs','frontier/results','--replay');
  result.discovery=Object.fromEntries(Object.entries(load('frontier/replication/summary.json').methods).map(([k,row])=>[k,{confirmed:row.confirmed,cost:row.total}]));
  result.twinStudy=load('frontier/results/summary.json').lock;
  check('measured probe forecasts and scored targets','optics/experiment.mjs','verify','optics/transfer');
  result.videoStudy=load('optics/transfer/report.json').forecast;
  check('population fit and fresh shift comparison','adapt/run.mjs','verify','adapt/results');
  result.transfer=load('adapt/results/summary.json').forecast;
}
console.log(v.json?JSON.stringify(result):JSON.stringify(result,null,2));
