import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readJSON,sha} from '../benchmark/io.mjs';
import {apparatus} from '../frontier/host.mjs';
import {openTwins,runProbe,runTarget,replayTwin} from '../studio/twins.mjs';
import {capture,verifyTake,confirmEdit,searchEdit} from '../studio/experiment.mjs';
import {rigs,defaultEdit,digest} from '../studio/core.mjs';
import {showcase} from '../studio/apparatus.mjs';
import {twinState,twinMarkup} from '../studio/labview.mjs';
import {researchPage,boundPage,correction} from '../studio/resultsview.mjs';
const {e,lab}=apparatus();
const twins=readJSON('studio/data/twins.json'),fixture=readJSON('experiments/hidden-contact/twin.json');
const study=readJSON('studio/data/study.json'),frontier=readJSON('studio/data/frontier.json');
const exampleBound=readJSON('studio/data/grazing.json');
const app={e,lab,twins,study,frontier,exampleBound,d:defaultEdit};
const noop=async()=>{};
test('every browser metric, example and fitted head agrees with the frozen study',()=>{
  assert.equal(twins.count,240);
  assert.deepEqual(frontier.study,readJSON('frontier/results/summary.json'));
  assert.deepEqual(frontier.replication,readJSON('frontier/replication/summary.json'));
  assert.deepEqual(exampleBound,readJSON('frontier/results/grazing.json'));
  const models=readJSON('frontier/results/models.json');
  assert.equal(sha(readFileSync('frontier/results/models.json')),twins.modelHash);
  for(const k of Object.keys(twins.models))assert.deepEqual(twins.models[k],models[k]);
  assert.equal(frontier.study.lock,twins.lock);
  assert.equal(frontier.study.audit.example.receipt,exampleBound.receipt);
  const bytes=n=>readFileSync('experiments/hidden-contact/'+n+'.mp4');
  assert.equal(sha(bytes('source-1')),sha(bytes('source-2')));
  assert.notEqual(sha(bytes('test-1')),sha(bytes('test-2')));
});
test('each twin stage awaits a separate lock, checks every forecast and detects tampering',async()=>{
  const t=openTwins(e,lab,twins),before=t.pair;
  let calls=0,locks=0;
  t.pair=(...args)=>{calls++;assert.equal(calls,locks);return before(...args)};
  const sink=async({id,frozen})=>{assert.equal(await digest(frozen),id);locks++};
  const reject=async()=>{throw Error('Lock denied')};
  await assert.rejects(runProbe(t,twins,t.options.contrast,reject),/denied/);
  const probe=await runProbe(t,twins,t.options.contrast,sink);
  await assert.rejects(runTarget(t,probe,t.targets[4],0,reject),/denied/);
  await assert.rejects(runTarget(t,probe,t.options.contrast,0,noop),/scored/);
  const outcome=await runTarget(t,probe,t.targets[4],0,sink);
  assert.equal(calls,2);assert.deepEqual(outcome.record,fixture);
  assert.deepEqual(fixture.test.records.map(r=>r.readout.gate),[2,1]);
  await replayTwin(e,lab,twins,fixture);
  for(const mutate of [r=>r.test.records[1].readout.gate=2,r=>r.test.frozen.predictions[1].p=1,r=>r.probe.records[0].key=0]){
    const fake=structuredClone(fixture);mutate(fake);
    await assert.rejects(replayTwin(e,lab,twins,fake),/match/);
  }
});
test('contrast, manual and control commands produce valid new cases on each side',async()=>{
  for(const i of [0,28,239]){
    const t=openTwins(e,lab,twins,i);
    for(const y of [t.doc.startY,t.probes[0],t.probes.at(-1),t.options.contrast]){
      const probe=await runProbe(t,twins,y,noop);
      const tested=await runTarget(t,probe,t.targets.at(-1),2,noop);
      await replayTwin(e,lab,twins,tested.record);
    }
  }
});
test('all twin views, cross-probe tables and evidence details render without missing fields',async()=>{
  const state=await replayTwin(e,lab,twins,fixture);
  const initial=twinState(app),done=twinState(app,28,state);
  const render=s=>twinMarkup(s,twins.count);
  for(const html of [render(initial),render(done),render({...done,result:null,display:'probe'}),boundPage(app),correction(app),
    ...['','common-','fixed-'].flatMap(cross=>['C2','B'].map(profile=>researchPage({...app,profile,cross})))])
      assert.doesNotMatch(html,/undefined|NaN|\[object Object\]/);
  assert.match(render(initial),/Run probe/);
  assert.match(render(done),/Twin 1 reached B and Twin 2 reached A/);
  assert.match(boundPage(app),/940\/1024/);
  assert.match(researchPage(app),/97.5%/);
});
test('new captures use disjoint blocks and old releases still replay exactly',async()=>{
  const {laboratory,...hashes}=twins.hashes;
  const d=readJSON('experiments/grazing-contact/experiment.json');
  const archived=readJSON('experiments/grazing-contact/rerun.take.json');
  await verifyTake(e,archived,hashes);
  const t=await capture(e,d,rigs.A,showcase,6,hashes,noop,true);
  assert.equal(t.receipt.frozen.sampling,'splitmix-blocks/1');
  await verifyTake(e,t,hashes);
  const confirm=await confirmEdit(e,d,rigs.A,showcase,'fixture',hashes,noop,undefined,true);
  const search=await searchEdit(e,d,rigs.A,showcase,'fixture',hashes,noop,true);
  const all=[...confirm.raw,...search.raw];
  assert.equal(all.length,new Set(all.map(r=>r.key)).size);
  assert.equal(search.frozen.sampling,'splitmix-blocks/1');
  assert.equal(confirm.frozen.sampling,'splitmix-blocks/1');
});
