import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {sha,readJSON} from '../benchmark/io.mjs';
import {transferMarkup} from '../studio/transferview.mjs';

const catalog=readJSON('studio/data/transfer.json');
test('every interactive transfer report derives from the published deployment and camera scores',()=>{
  const base=readJSON('adapt/results/summary.json');
  assert.deepEqual(catalog.data,base);
  assert.equal(catalog.training,readJSON('adapt/results/model-publication.json').id);
  const publication=readJSON('adapt/results/predictions-publication.json');
  assert.equal(publication.id,base.forecast);assert.equal(publication.commit,catalog.publication);
  assert.equal(sha(readFileSync(publication.file)),publication.bytes);
  const p=JSON.parse(gunzipSync(readFileSync(publication.file)));
  assert.equal(p.id,base.forecast);assert.equal(sha(JSON.stringify(p.frozen)+'\n'),p.id);
  for(const rig of ['C2','B']){
    assert.deepEqual(catalog.data.populations[rig],p.frozen.observations[rig].priors);
    for(const prior of Object.values(catalog.data.populations[rig])){
      assert.equal(prior.usingDefault,prior.n<9);
    }
  }
  const {perLayout,...r}=readJSON('optics/transfer/report.json');
  assert.deepEqual(catalog.video,r);
  assert.deepEqual(catalog.plots,perLayout.map(k=>[k.loss.originalStress.brier,k.loss.revisedStress.brier]));
});
test('both installations render all four estimator comparisons and all 24 camera pairs',()=>{
  for(const rig of ['C2','B'])for(const mode of ['matched','common','fixed','original']){
    const page=transferMarkup(catalog,{rig,mode,lens:'transfer'});
    assert.doesNotMatch(page,/NaN|undefined|\[object Object\]/);
    assert.ok(page.includes('Gate predictions on '+rig));
    assert.ok(page.includes(catalog.data.metrics[rig][mode==='matched'?'contrast':mode+'-contrast'].brier.toFixed(5)));
    assert.ok(page.includes('11,520'));
    assert.ok(page.includes('14,976'));
    if(rig==='B')assert.match(page,/2 confident mistakes/);
  }
  const vid=transferMarkup(catalog,{lens:'optical'});
  assert.equal(vid.match(/class="optical-pair"/g).length,24);
  assert.ok(vid.includes('97.63%'));assert.ok(vid.includes('0 / 480'));
});
