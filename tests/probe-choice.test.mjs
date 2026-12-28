import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {lower95,run} from '../tools/counterexample.mjs';
import {apparatus} from '../frontier/host.mjs';
import {readJSON} from '../benchmark/io.mjs';
import {readTwinLink} from '../studio/link.mjs';
import {draw,stage,keyOf} from '../studio/twinrig.mjs';

test('original example replays match both probe IDs and the exact same target events',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'reshoot-check-'));
  try{
    const folder=join(dir,'design');
    const key=run('plan',folder);
    const {id,frozen}=readJSON(join(folder,'plan.json'));
    assert.equal(key.plan,id);assert.equal(frozen.domain,12);
    const {e,lab}=apparatus(),models=readJSON('studio/data/twins.json');
    assert.equal(frozen.weightsHash,models.modelHash);
    const [a,b]=await Promise.all(frozen.priorReplays.map((k,i)=>readTwinLink(e,lab,models,
      '#replay=29,'+frozen.probes[i]+',27,1,'+k)));
    assert.deepEqual(a.result.record.test.records,b.result.record.test.records);
    assert.deepEqual(b.probe.receipt.records[0].readout,b.probe.receipt.records[1].readout);
    assert.ok(a.result.record.test.frozen.predictions[1].p>.9);
    assert.ok(b.result.record.test.frozen.predictions[1].p<.1);
    assert.ok(frozen.original.every(c=>c[0]<.1&&c[1]<.1&&c[2]>.9));
    assert.throws(()=>run('plan',folder),/exist/i);
    assert.throws(()=>run('score',folder),/ENOENT/);
    assert.equal(id,readJSON(join(folder,'plan.json')).id);
  }finally{rmSync(dir,{recursive:true,force:true})}
});
test('new sequence addresses are unique across roles and blocks except the declared sleeve pairing',()=>{
  const taken=new Set();
  function add(k){assert.ok(!taken.has(k));taken.add(k)}
  const d=readJSON('experiments/hidden-contact/twin.json').probe.frozen.doc;
  for(let i=0;i<100;i++){
    add(draw(12,i,stage.order));
    for(let j=0;j<8;j++)add(draw(12,i,stage.baseline,0,j));
    for(const y of [26.25,27.75])add(draw(12,i,stage.probe,keyOf(d,y),0));
    add(draw(12,i,stage.confirm,0,0));add(draw(12,i,stage.outcome,keyOf(d,27),0));
  }
  assert.equal(taken.size,1300);
});
test('the one-sided limit has the required tail and conservative coverage for 100 blocks',()=>{
  assert.equal(lower95(0,100),0);
  assert.ok(Math.abs(lower95(100,100)-.05**.01)<1e-14);
  assert.ok(Math.abs(lower95(1,100)-(1-.95**.01))<1e-14);
  const limits=Array.from({length:101},(_,i)=>lower95(i,100));
  assert.ok(limits[95]<.9&&limits[96]>.9);
  for(let i=1;i<=500;i++){
    const p=i/501;
    let dist=[1];
    for(let j=0;j<100;j++)dist=Array.from({length:dist.length+1},(_,k)=>
      (dist[k]??0)*(1-p)+(dist[k-1]??0)*p);
    const under=dist.reduce((s,m,k)=>s+(limits[k]>p?m:0),0);
    assert.ok(under<=.050000001);
  }
});
