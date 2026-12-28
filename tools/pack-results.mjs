// Condense the exact receipts for the offline browser. Recount every
// layout-level score independently using frozen predictions and target gates.
import {writeFileSync,readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {sha,readJSON} from '../benchmark/io.mjs';
import {mean} from '../studio/core.mjs';
import assert from 'node:assert/strict';

const from='adapt/results/';
const readZip=name=>JSON.parse(gunzipSync(readFileSync(from+name+'.json.gz')));
const plan=readJSON(from+'model.json'),frozen=readZip('predictions');
const labels=readZip('outcomes'),byLayout=readZip('layouts');
const data=readJSON(from+'summary.json');
assert.equal(sha(JSON.stringify(plan.frozen)+'\n'),plan.id);
assert.equal(plan.id,frozen.frozen.plan);
assert.equal(sha(JSON.stringify(frozen.frozen)+'\n'),data.forecast);
assert.equal(frozen.id,data.forecast);
assert.equal(sha(JSON.stringify(labels)+'\n'),data.outcomeDigest);
assert.equal(sha(JSON.stringify(byLayout)+'\n'),data.layoutDigest);
for(const name of ['C2','B']){
  const env=frozen.frozen.observations[name];
  assert.equal(env.rows.length,384);
  assert.equal(env.rows.filter(r=>r.role==='calibration').length,64);
  assert.equal(env.forecasts.length,320);
  assert.deepEqual(env.priors,data.populations[name]);
  const scores=labels[name].map(({index,outcomes},i)=>{
    assert.equal(index,i+64);assert.equal(outcomes.length,36);
    const row=env.rows[index],predictions=env.forecasts[i];
    const loss={};
    for(const sample of outcomes){
      assert.ok(!row.probes.some(p=>p.target===sample.y));
      const planned=predictions.find(q=>q.target===sample.y);
      const truth=+(sample.gate!==row.predicted);
      for(const [method,p] of Object.entries(planned.p)){
        const r=loss[method]??={l:0,a:0,errors:0};
        r.l+=(p-truth)**2/36;
        r.a+=+((p>=.5)===!!truth)/36;
        r.errors+=Number((p>=.90&&!truth)||(p<=.10&&truth));
      }
    }
    for(const [m,r] of Object.entries(loss)){
      const ref=byLayout[name][i].loss[m];
      assert.ok(Math.abs(r.l-ref.brier)<1e-12&&Math.abs(r.a-ref.accuracy)<1e-12);
      assert.equal(r.errors,ref.confidentMisses);
    }
    return loss;
  });
  for(const [m,r] of Object.entries(data.metrics[name])){
    assert.ok(Math.abs(mean(scores.map(v=>v[m].l))-r.brier)<1e-8);
    assert.ok(Math.abs(mean(scores.map(v=>v[m].a))-r.accuracy)<1e-8);
    assert.equal(scores.reduce((n,row)=>n+row[m].errors,0),r.confidentMisses);
  }
  for(const c of data.contrasts.filter(c=>c.installation===name)){
    const d=mean(scores.map(s=>s[c.control].l-s.contrast.l));
    assert.ok(Math.abs(c.meanGain-d)<1e-8);
  }
}
const publication=readJSON(from+'predictions-publication.json');
assert.equal(publication.id,data.forecast);
const optical=readJSON('optics/transfer/report.json');
const {perLayout,...summary}=optical;
const plots=perLayout.map(t=>[t.loss.originalStress.brier,t.loss.revisedStress.brier]);
const catalog={version:'reshoot-transfer/1',source:'simulation',data,
  training:plan.id,publication:publication.commit,video:summary,plots};
writeFileSync('studio/data/transfer.json',JSON.stringify(catalog)+'\n');
console.log('Recounted 23,040 target releases on 320 paired geometries across both installations');
