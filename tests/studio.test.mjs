import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {engine,readJSON,sha} from '../benchmark/io.mjs';
import {rigs,validate,defaultEdit,labels,digest} from '../studio/core.mjs';
import {showcase} from '../studio/apparatus.mjs';
import {capture,verifyTake,confirmEdit,samplesCSV} from '../studio/experiment.mjs';
import {verdict} from '../studio/search.mjs';
import {renderPage,dialogContent} from '../studio/panels.mjs';
import {journal} from '../studio/storage.mjs';

const dir='experiments/grazing-contact/';
const reel=readJSON(dir+'reel.json');
const hashes={engine:sha(readFileSync('studio/engine.wasm')),reference:sha(readFileSync('studio/reference.json'))};
test('portable edit fails closed on extra fields, nonfinite values, stroke or late moves',()=>{
  const e=engine();
  for(const err of [{title:' '},{format:'reshoot/2'},{startY:-36},{foo:1},{fps:30.5},
    {targetY:3},{targetY:NaN},{cursorUs:2400000},{releaseMs:1001},{targetY:59},
    {releaseMs:450,startY:13,targetY:58}])assert.throws(()=>e.compile({...defaultEdit,...err}));
  assert.deepEqual(validate(reel.doc),reel.doc);
});
test('no outcome can be observed before the lock sink completes',async()=>{
  const e=engine(),roll=e.roll.bind(e);
  let committed=false,count=0;
  e.roll=(...args)=>{assert.ok(committed);count++;return roll(...args)};
  const denied=async()=>{throw Error('denied')};
  await assert.rejects(capture(e,reel.doc,rigs.A,showcase,13,hashes,denied),/denied/);
  await assert.rejects(confirmEdit(e,reel.doc,rigs.A,showcase,'test',hashes,denied),/denied/);
  assert.equal(count,0);
  const result=await confirmEdit(e,reel.doc,rigs.A,showcase,'test',hashes,async({id,frozen})=>{
    assert.equal(await digest(frozen),id);committed=true;
  });
  assert.equal(count,40);
  assert.equal(new Set(result.raw.map(r=>r.key)).size,40);
  assert.equal(result.raw.length,40);
  assert.equal(result.confirmed,verdict(result.pairs,1).confirmed);
});
test('both camera receipts and 1 kHz traces replay exactly from the published locks',async()=>{
  const e=engine();
  for(const [name,entry] of Object.entries(reel.shots)){
    const result=await verifyTake(e,entry,hashes);
    assert.ok(result.receipt.control.ok);
    assert.equal(labels[result.receipt.readout.gate],name==='source'?'A':'B');
    assert.equal(samplesCSV(e,result),readFileSync(dir+name+'.csv','utf8'));
    const tampered=structuredClone(entry);
    tampered.receipt.readout.gate=0;
    await assert.rejects(verifyTake(e,tampered,hashes),/digest/);
    tampered.receiptHash=await digest(tampered.receipt);
    await assert.rejects(verifyTake(e,tampered,hashes),/Replay/);
  }
});
test('no missing smaller eligible edits in the example audit',async()=>{
  const e=engine();
  for(const [span,values] of [[1.25,reel.tests],[3,reel.portableTests]]){
    const seen=new Set(values.map(r=>r.mm));
    for(let i=-span;i<=span;i+=.25)if(i!==0){
      const pair=e.pair({...reel.doc,targetY:reel.doc.startY+i});
      assert.equal(seen.has(i),pair.eligible,'candidate '+i);
    }
  }
  assert.equal(reel.tests.find(r=>r.passed).mm,1.25);
  assert.equal(reel.portableTests.find(r=>r.A>=19&&r.B>=19).mm,1.75);
  for(const rig of ['A','B']){
    for(const [set,d,tag] of [['fresh',reel.doc,'reproduction/'],['portableRepeats',reel.shared,'portable/replicate/']]){
      const v=await confirmEdit(e,d,rigs[rig],showcase,tag+rig,hashes,async()=>{});
      assert.equal(v.id,reel[set][rig].id);
      assert.equal(v.forward,reel[set][rig].forward);
    }
  }
});
test('all public panels render from real data without dummy or invalid text',()=>{
  const e=engine(),app={e,reel,d:reel.doc,study:readJSON('studio/data/study.json'),weights:readJSON('studio/data/weights.json'),
    rig:rigs.A,site:showcase,history:{takes:[reel.shots.source]},forecast:e.pair(reel.doc),
    search:readJSON(dir+'search.json'),repeat:readJSON(dir+'repeat-A.json')};
  for(const view of ['setup','study','discover','trials']){
    const body=renderPage({...app,view},String,()=>'');
    assert.doesNotMatch(body,/NaN|undefined|\[object Object\]/);
  }
  for(const key of ['file','rig','export','commands','help','commandsPlan','events','models','evidence','repeat']){
    assert.doesNotMatch(dialogContent(key,app,String,()=>'', '').join(' '),/NaN|undefined/);
  }
});
test('safe fallback preserves session history if storage is disabled',async()=>{
  const db=journal();
  assert.equal(db.durable,false);
  const {receipt,receiptHash}=reel.shots.rerun;
  await db.persist({id:receipt.id,frozen:receipt.frozen});
  assert.ok(db.pending);db.finish({receipt,receiptHash});
  assert.equal(db.pending,null);assert.equal(db.takes.length,1);
});
test('the embedded report and the web reference clip match the canonical artifacts',()=>{
  for(const [a,b] of [['studio/data/study.json','benchmark/results/summary.json'],
    ['studio/data/weights.json','benchmark/results/weights.json'],['studio/data/reel.json',dir+'reel.json'],
    ['studio/media/source.mp4',dir+'source.mp4']])assert.equal(sha(readFileSync(a)),sha(readFileSync(b)));
});
