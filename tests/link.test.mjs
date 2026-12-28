import assert from 'node:assert/strict';
import test from 'node:test';
import {readJSON} from '../benchmark/io.mjs';
import {apparatus} from '../frontier/host.mjs';
import {openTwins,runProbe,runTarget} from '../studio/twins.mjs';
import {twinHash,readTwinLink} from '../studio/link.mjs';

const {e,lab}=apparatus(),catalog=readJSON('studio/data/twins.json');
const fixture=readJSON('experiments/hidden-contact/twin.json');
const load=hash=>readTwinLink(e,lab,catalog,hash);
test('a replay link regenerates both locks, trajectories and the saved record',async()=>{
  const h=twinHash(fixture);
  assert.ok(h.startsWith('#replay=29,26.25,27,1,'));
  const r=await load(h);
  assert.deepEqual(r.result.record,fixture);
  assert.equal(r.result.clips[0].trace.length,4802);
  assert.equal(r.result.clips[1].trace.length,4802);
  for(const index of [0,3,8,66,239]){
    const t=openTwins(e,lab,catalog,index);
    for(const q of [t.doc.startY,t.probes.at(-1)]){
      const p=await runProbe(t,catalog,q,async()=>{});
      const tested=await runTarget(t,p,t.targets[0],2,async()=>{});
      const restored=await load(twinHash(tested.record));
      assert.deepEqual(restored.result.record,tested.record);
    }
  }
});
test('no mismatched, out-of-range or noncanonical link can display a verified result',async()=>{
  const h=twinHash(fixture);
  for(const candidate of [h.replace(',1,',',2,'),h+'x',h.replace('29,','0,'),h.replace('29,','300,'),
    h.replace('26.25','27'),h.replace('27,','27.0,'),h.replace('27,','NaN,'),
    h.slice(0,-1)+(h.at(-1)==='0'?'1':'0'),'<img src=x>',null]){
    await assert.rejects(load(candidate));
  }
});
