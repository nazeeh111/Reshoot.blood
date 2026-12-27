import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {engine,readJSON,sha} from '../benchmark/io.mjs';
import {replayCase} from '../studio/catalog.mjs';
import {minimum} from '../studio/minimum.mjs';
import {showcase} from '../studio/apparatus.mjs';
import {capture,verifyRecording} from '../studio/experiment.mjs';
import {rigs,digest} from '../studio/core.mjs';

const hashes={engine:sha(readFileSync('studio/engine.wasm')),reference:sha(readFileSync('studio/reference.json'))};
const doc=readJSON('experiments/grazing-contact/experiment.json');
test('common minimum freezes candidates first, tests all shorter alternatives and uses fresh draws',async()=>{
  const e=engine();
  let calls=0,locked=false;
  const original=e.roll.bind(e);
  e.roll=(...args)=>{assert.ok(locked);calls++;return original(...args)};
  const run=await minimum(e,doc,showcase,'cli/minimum/99',hashes,async({id,frozen})=>{
    assert.equal(id,await digest(frozen));locked=true;
  });
  assert.ok(run.fresh);
  assert.equal(run.releases,calls);
  const keys=new Set();
  for(const row of [...run.checked,run.fresh]){
    assert.equal(row.trials.length,2);
    for(const t of row.trials){
      assert.equal(t.raw.length,40);
      t.raw.forEach(x=>keys.add(x.seed));
      assert.equal(t.confirmed,t.forward>=19);
    }
  }
  assert.equal(calls,keys.size);
  const distances=run.frozen.candidates.filter(c=>Math.abs(c.delta)<=Math.abs(run.fresh.delta)).map(c=>c.delta);
  assert.deepEqual(run.checked.map(c=>c.delta),distances);
  assert.ok(run.checked.every(r=>Math.abs(r.delta)===Math.abs(run.fresh.delta)||!r.pass));
  assert.equal(run.confirmed,run.fresh.pass);
});
test('a rejected lock never starts an audit',async()=>{
  const e=engine();e.roll=()=>assert.fail('acquired before lock');
  await assert.rejects(minimum(e,doc,showcase,'example',hashes,()=>{throw Error('No lock')}),/No lock/);
});
test('case links preserve the paired gate and timing, including opposite directions',async()=>{
  const data=readJSON('studio/data/cases.json');
  const study=readJSON('benchmark/results/summary.json');
  assert.equal(data.lockId,study.lockId);
  assert.equal(data.entries.length,study.methods.drift.confirmed);
  assert.equal(new Set(data.entries.map(x=>x.id)).size,data.entries.length);
  const e=engine();
  for(const c of [data.entries[0],data.entries.find(c=>c.samples[0].gate===2),data.entries.at(-1)]){
    const {source,take}=await replayCase(e,c,hashes);
    assert.notEqual(source.receipt.readout.gate,take.receipt.readout.gate);
    assert.equal(take.receipt.frozen.eligible,true);
    assert.equal(take.receipt.frozen.predicted,source.receipt.readout.gate);
  }
  const bad=structuredClone(data.entries[0]);bad.samples[0].arrival++;
  await assert.rejects(replayCase(e,bad,hashes),/did not match/);
});

test('a branched recording must verify both independent takes and their shared geometry',async()=>{
  const e=engine();
  const prior=readJSON('experiments/grazing-contact/rerun.take.json');
  const branch={...doc,startY:doc.targetY,targetY:doc.targetY+.25};
  const {receipt,receiptHash}=await capture(e,branch,rigs.A,showcase,9357,hashes,async()=>{});
  const file=JSON.parse(JSON.stringify({receipt,receiptHash,source:prior}));
  const {source}=await verifyRecording(e,file,hashes);
  assert.equal(source.receiptHash,prior.receiptHash);
  file.source=readJSON('experiments/grazing-contact/source.take.json');
  await assert.rejects(verifyRecording(e,file,hashes),/starting position/);
  file.source.receipt.readout.exitY=0;
  await assert.rejects(verifyRecording(e,file,hashes),/digest/);
});
