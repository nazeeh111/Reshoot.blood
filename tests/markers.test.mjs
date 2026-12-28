import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {readJSON,sha} from '../benchmark/io.mjs';
import {apparatus} from '../frontier/host.mjs';
import {openTwins} from '../studio/twins.mjs';
import {relativeMarkers,lampSamples} from '../studio/markers.mjs';
import {interpret} from '../studio/vision.mjs';
import {views,invalidControls,predict} from '../optics/forecast.mjs';
import {compare} from '../optics/acquire.mjs';
import {verifyClip} from '../tools/verify-clip.mjs';

const {e,lab}=apparatus();
const cat=readJSON('studio/data/twins.json'),t=openTwins(e,lab,cat,28);
const menu={doc:t.doc,probe:t.options.contrast,cal:t.cal,targets:t.menu.targets,predicted:t.menu.predicted};
const models=readJSON('frontier/results/models.json');
const sample=readJSON('optics/demo/rerun.json');
const frames=sample.frames.map(f=>({...f,topLuma:65,bottomLuma:f.lower>36?180:65}));
test('luminance times the event and a late but stable green latch identifies its exit',()=>{
  const movie=structuredClone(frames);
  for(const f of movie){
    f.light=f.light>210?188:78;
    f.lower=f.frame<125?-34:26;
  }
  assert.equal(interpret(movie,sample.splitY).choice,0);
  const result=relativeMarkers(movie,sample.splitY);
  assert.equal(result.choice,2);
  assert.equal(result.colorGate,2);
  assert.ok(Object.values(invalidControls(movie,sample.splitY)).every(v=>v===0));
  assert.throws(()=>lampSamples(new Uint8Array(27)),/M1/);
});
test('an invalid bracket or quiet interval abstains, preserving every no-update target',()=>{
  const ok=views({frames,splitY:sample.splitY});
  for(const mutate of [f=>f[0].upper=null,f=>f[sample.gate.frame].y=null,
    f=>f[137].light=NaN,f=>f[12].topLuma=230]){
    const fs=structuredClone(frames);mutate(fs);
    const corrupted=views({frames:fs,splitY:sample.splitY});
    assert.equal(corrupted[1].choice,0);
    const forecasts=predict(models,menu,{native:ok,stress:corrupted},{stress:ok});
    assert.equal(forecasts.length,menu.targets.length);
    for(const row of forecasts){
      assert.deepEqual(row.forecasts.revisedStress,row.forecasts.unchanged);
      assert.deepEqual(row.forecasts.discoveries,row.forecasts.unchanged);
    }
  }
});
test('the second build rejects stale footage and altered samples even at the same ID',()=>{
  const video=readFileSync('optics/clips/02-stress.mp4');
  const a={menu:'same',rows:[{id:'02',source:'identical',manifest:'same',
    native:{clip:'matched',measurement:'matched'},stress:{clip:sha(video),measurement:sha(JSON.stringify(frames))}}]};
  compare(a,structuredClone(a));
  const b=structuredClone(a);
  b.rows[0].stress.clip=sha(readFileSync('optics/clips/01-stress.mp4'));
  assert.throws(()=>compare(a,b),/Different 02 stress clip/);
  const c=structuredClone(a),changed=structuredClone(frames);changed[0].score-=.01;
  c.rows[0].stress.measurement=sha(JSON.stringify(changed));
  assert.throws(()=>compare(a,c),/Different 02 stress measurement/);
});
test('clip verifier detects changed images, corrupt reports and truncated streams',()=>{
  const path='experiments/grazing-contact/rerun.mp4';
  assert.equal(verifyClip(sample,path).gate,'B');
  assert.throws(()=>verifyClip(sample,'experiments/grazing-contact/source.mp4'),/Different movie/);
  assert.throws(()=>verifyClip({...sample,choice:1},path),/decision/);
  assert.throws(()=>verifyClip({...sample,frames:sample.frames.slice(0,-1)},path),/Missing/);
  const altered=structuredClone(sample);altered.frames[10].ms=1010;
  assert.throws(()=>verifyClip(altered,path),/Invalid optical frame/);
});
