import {readFileSync,writeFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {readJSON,sha} from '../benchmark/io.mjs';
import {run} from './counterexample.mjs';
import {apparatus} from '../frontier/host.mjs';
import {readBlock} from '../studio/proof.mjs';
import assert from 'node:assert/strict';

const root='experiments/probe-choice/results/';
const summary=run('verify',root);
const plan=readJSON(root+'plan.json');
const data=key=>JSON.parse(gunzipSync(readFileSync(root+key+'.json.gz')));
const forecast=data('forecasts'),outcomes=data('trials');
assert.equal(plan.id,forecast.frozen.plan);
assert.equal(summary.lock,forecast.id);
const table={format:'reshoot-choice-archive/1',summary,plan:plan.id,model:plan.frozen.weightsHash,
  domain:plan.frozen.domain,probes:plan.frozen.probes,target:plan.frozen.target,
  rows:outcomes.map((t,i)=>({
    id:sha(JSON.stringify([forecast.frozen.blocks[i],t])),
    outcomes:t.outcomes.map(r=>[r.near,r.far,r.source,r.edit,+r.rescued])
  }))};
const {e,lab}=apparatus(),twins=readJSON('studio/data/twins.json');
for(let i=0;i<table.rows.length;i++)assert.equal(sha(JSON.stringify(readBlock(e,lab,twins,table,i).record)),table.rows[i].id);
writeFileSync('studio/data/choice.json',JSON.stringify(table)+'\n');
console.log('Verified',table.rows.length,'blocks, including every release, prediction and outcome');
