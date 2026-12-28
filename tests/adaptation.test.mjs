import test from 'node:test';
import assert from 'node:assert/strict';
import {apparatus} from '../frontier/host.mjs';
import {board,draw,stage} from '../studio/twinrig.mjs';
import {readJSON} from '../benchmark/io.mjs';
import {estimatePopulation,shrink,inversion,fit} from '../adapt/estimator.mjs';
import {signProbability,adjust,scoreLayout} from '../adapt/analysis.mjs';
import {training,prepare,adapt,projectOne,observation} from '../adapt/run.mjs';

test('censoring constrains the population and weak evidence falls back',()=>{
  const point=(offset,hit=true)=>({delta:.4,offset,hit,rail:false});
  assert.deepEqual(estimatePopulation([]),{mu:0,s:.5,n:0});
  const common=Array(30).fill(point(-.12));
  const x=estimatePopulation(common),wide=estimatePopulation(common.concat(Array(30).fill(point(.7))));
  assert.ok(x.s<.10&&wide.s>.25);
  assert.ok(shrink(point(.4),x)<shrink(point(.4),wide));
  assert.ok(estimatePopulation(Array(30).fill(point(0,false))).mu<-.25);
  assert.equal(estimatePopulation(Array(64).fill({...point(.2),rail:true})).n,0);
  assert.throws(()=>fit([]),/Missing/);
});

test('policy evidence excludes all other diagnostics and hidden apparatus variables in a development split',()=>{
  const {e}=apparatus();
  const fit=training().frozen.fit,old=readJSON('frontier/results/models.json');
  const used=new Set(),book={reserve:k=>{assert.ok(!used.has(k));used.add(k)}};
  for(const profile of ['C2','B']){
    const domain=profile==='C2'?0:1;
    const rows=Array.from({length:65},(_,index)=>prepare(e,{...board(0,index),index,domain,
      profile,sleeve:profile==='B'?0:index%2?1:-1},book));
    const final=rows[64],priors=adapt(rows.slice(0,64));
    assert.throws(()=>adapt(rows.slice(1)));
    const obs=observation(final,'contrast');
    assert.deepEqual(Object.keys(obs),['doc','controls','cal','shot']);
    assert.ok(!/sleeve|domain|profile|"key"|index|site|outcome/.test(JSON.stringify(obs)));
    assert.throws(()=>inversion({...obs,controls:[]}),/eight/);
    const forecasts=projectOne(final,priors,fit.models,old);
    assert.equal(forecasts.length,12);
    assert.ok(forecasts.every(r=>r.p.contrast===r.p['common-contrast']));
    const modified=structuredClone(final);
    for(const [i,probe] of modified.probes.entries())if(i!==final.map.contrast)probe.readout.exitY+=2;
    const counter=projectOne(modified,priors,fit.models,old);
    assert.deepEqual(counter.map(x=>x.p.contrast),forecasts.map(x=>x.p.contrast));
  }
});

test('address groups leave previous studies disjoint and count all future labels',()=>{
  const other=new Set([0,1,2,5,6,7,9,12,13,14,15]);
  const extra=new Set([4250%1024,...Array.from({length:48},(_,j)=>(4103+j)%1024)]);
  for(const domain of [3,4,11]){
    assert.ok(!other.has(domain));
    for(let j=0;j<64;j++)assert.ok(!extra.has((domain^10)*64+j));
  }
  assert.notEqual(draw(3,0,stage.design),draw(3,0,stage.design,0,2));
  assert.equal(signProbability(Array(320).fill(0)),1);
  assert.equal(signProbability(Array(320).fill(.1)),2/65536);
  assert.deepEqual(adjust([{p:.08},{p:.02},{p:.12}]).map(t=>t.adjusted),[.16,.06,.16]);
  const f=Array.from({length:12},(_,y)=>({target:y,p:{hit:1,uncertain:.5}}));
  const labels=f.flatMap(r=>[0,1,2].map(rep=>({y:r.target,gate:2,rep})));
  assert.deepEqual(scoreLayout(f,labels,1).uncertain,{brier:.25,accuracy:1,confidentMisses:0});
  assert.throws(()=>scoreLayout(f,labels.slice(1),1));
});

import {sourceCalibration,finish} from '../adapt/run.mjs';
import {mkdtempSync,readFileSync,writeFileSync,rmSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {defaultEdit} from '../studio/core.mjs';

test('a single contrary control halts before calibration or probe selection',()=>{
  const controls=Array.from({length:8},()=>({readout:{gate:1}}));
  controls[6].readout.gate=2;
  assert.throws(()=>sourceCalibration(null,defaultEdit,controls,1),/Unexpected source reversal/);
});
test('an interrupted numerical score checks all partial effects before filling any gap',()=>{
  const dir=mkdtempSync(join(tmpdir(),'reshoot-score-'));
  try{
    const report={labels:{ok:1},layouts:{ok:2},summary:{ok:3}};
    finish(dir,report,'score');
    const first=join(dir,'outcomes.json.gz'),last=join(dir,'summary.json');
    const pristine=readFileSync(first);
    const stats=readFileSync(last);
    rmSync(last);
    assert.throws(()=>finish(dir,report,'verify'),/Missing/);
    finish(dir,report,'recover');
    assert.ok(stats.equals(readFileSync(last))&&pristine.equals(readFileSync(first)));
    rmSync(first);writeFileSync(last,'invalid');
    assert.throws(()=>finish(dir,report,'recover'),/difference/);
    assert.equal(existsSync(first),false);
  }finally{rmSync(dir,{recursive:true,force:true})}
});
