import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readJSON,sha} from '../benchmark/io.mjs';
import {apparatus} from '../frontier/host.mjs';
import {rigs} from '../studio/core.mjs';
import {capture,verifyTake} from '../studio/experiment.mjs';
import {referencePatch,CameraReader,interpret,pixels,width} from '../studio/vision.mjs';
import {readerMarkup,dataPanel,scanSequence,waitForSeek} from '../studio/readerview.mjs';
import {opticalDraft,opticalCSV} from '../studio/opticalfit.mjs';

const wasm=readFileSync('studio/reader.wasm');
const calibration=readJSON('studio/data/optics.json');
const archive=readJSON('studio/data/cameras.json');
const demo=readJSON('optics/demo/summary.json');
const initial=archive.entries[0].data;
test('the camera gallery includes the seven distinct demo recordings with their original measurements',()=>{
  assert.equal(archive.entries.length,9);
  assert.equal(sha(wasm),archive.reader);
  assert.equal(sha(readFileSync('studio/data/optics.json')),archive.calibration);
  const unique=new Set();
  for(const entry of archive.entries.slice(0,7)){
    const {name,asset,data}=entry;
    const original=demo.clips.find(c=>c.name===name);
    assert.equal(sha(readFileSync(original.file)),data.sha256.clip);
    assert.equal(sha(readFileSync('studio/'+asset)),data.sha256.clip);
    unique.add(data.sha256.clip);
    assert.deepEqual(data,readJSON('optics/demo/'+name+'.json'));
    assert.equal(data.sha256.reader,archive.reader);
    assert.equal(data.sha256.calibration,archive.calibration);
    const {count,sha256,...report}=data;
    assert.equal(count,144);
    assert.deepEqual(interpret(data.frames,data.splitY),report);
    assert.equal(report.choice,original.recorded);
    const csv=opticalCSV(data).trimEnd().split('\n');
    assert.equal(csv.length,145);
    assert.ok(csv.every(row=>row.split(',').length===10));
    const view=readerMarkup(archive.entries,{name,frame:0})+dataPanel(report,false,false);
    assert.match(view,/Archived pixel measurement/);
    assert.match(view,/Measure pixels/);
    assert.doesNotMatch(view,/undefined|NaN|\[object Object\]/);
    assert.match(dataPanel(report,true,false),/Decoded in this browser/);
  }
  assert.equal(unique.size,7);
});

test('the actual Blood image reader detects translated luminance and color features on RGBA',()=>{
  const raw=new Uint8Array(pixels);
  const paint=(x,y,r,g,b)=>raw.set([r,g,b,255],4*(x+y*width));
  assert.throws(()=>referencePatch(raw),/Blank/);
  assert.throws(()=>new CameraReader(wasm,[]),/calibration/);
  const texture=(cx,cy,gain,bias)=>{
    for(let dy=-15;dy<=15;dy++)for(let dx=-15;dx<=15;dx++){
      const v=Math.round(bias+gain*((dx*dx+dy*5+dx*dy+800)%164));
      paint(cx+dx,cy+dy,v,v,v);
    }
  };
  texture(130,265,1,40);
  const reader=new CameraReader(wasm,referencePatch(raw));
  raw.fill(0);texture(148,269,.7,17);
  for(let y=284;y<=316;y++)for(let x=494;x<=526;x++)paint(x,y,240,30,10);
  for(let y=104;y<=108;y++)for(let x=50;x<=54;x++)paint(x,y,255,255,255);
  for(let y=54;y<=58;y++)for(let x=892;x<=896;x++)paint(x,y,20,150,20);
  const f=reader.read(raw);
  assert.ok(f.score>.999&&Math.abs(f.u-148)<.5&&Math.abs(f.v-269)<.5);
  assert.deepEqual([f.postU,f.postV,f.flash,f.top,f.bottom],[510,300,255,130,0]);
  assert.throws(()=>reader.read(raw.subarray(0,-1)),/calibrated/);
});

test('marker occlusion, conflicting exit, ambiguous crossing, track jumps and missing frames abstain',()=>{
  for(const item of demo.checks){
    const m=readJSON('optics/demo/'+item.name+'.json');
    assert.equal(interpret(m.frames,m.splitY).choice,0);
    assert.throws(()=>opticalDraft(m),/Resolve/);
  }
  for(const change of [
    fs=>fs.pop(),fs=>fs[66].x=409,fs=>fs.forEach(f=>f.light=0),
    fs=>fs.forEach(f=>{f.lower=f.upper;f.upper=0}),fs=>fs[100].frame++
  ]){
    const fs=structuredClone(initial.frames);change(fs);
    assert.equal(interpret(fs,initial.splitY).choice,0);
  }
  const near=archive.entries.find(x=>Math.abs(x.data.gate.y)<65).data;
  assert.ok(interpret(near.frames,near.gate.y).issues.includes('Missing or ambiguous crossing'));
  assert.throws(()=>interpret(initial.frames,NaN),/range/);
});

test('all seven video reconstructions compile on both axes and produce verifiable simulated edits',async()=>{
  const {e}=apparatus();
  const {laboratory,...hashes}=readJSON('studio/data/twins.json').hashes;
  for(const {data} of archive.entries.slice(0,7)){
    const {doc,site,estimatedLaunchMs,fitFrames}=opticalDraft(data,86);
    assert.ok(Math.abs(estimatedLaunchMs-600)<4&&fitFrames>=10);
    assert.equal(e.api.rs_frame(doc.cursorUs,60),86);
    assert.equal(doc.targetY,doc.startY);
    const edit={...doc,targetY:doc.startY+.75};
    for(const rig of Object.values(rigs)){
      e.pair(edit,rig);
      let committed;
      const result=await capture(e,edit,rig,site,91,hashes,async lock=>{committed=lock.id},true);
      assert.equal(result.receipt.id,committed);
      const {receipt,receiptHash}=result;
      await verifyTake(e,{receipt,receiptHash},hashes);
    }
  }
});

test('cancelling a seek or a measurement prevents the creation of a partial report',async()=>{
  const c=new AbortController();
  const v=Object.assign(new EventTarget(),{readyState:2,currentTime:0,seeking:true});
  const pending=waitForSeek(v,3,c.signal);
  v.dispatchEvent(new Event('seeked'));
  c.abort();await assert.rejects(pending,{name:'AbortError'});
  const end=new AbortController(),image=new Uint8Array(pixels);
  let reads=0;
  await assert.rejects(scanSequence({wasm,calibration,splitY:0,signal:end.signal,
    read:i=>{reads++;if(i===2)end.abort();return image}}),{name:'AbortError'});
  assert.equal(reads,3);
  const ok=waitForSeek(v,0,end.signal);
  await assert.rejects(ok,{name:'AbortError'});
  v.seeking=false;
  const finished=waitForSeek(v,4,new AbortController().signal);
  v.dispatchEvent(new Event('seeked'));await finished;
  assert.equal(v.currentTime,4.25/60);
});
