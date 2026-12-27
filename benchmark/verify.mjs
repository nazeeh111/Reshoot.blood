// Independent bookkeeping first, then optional exact re-execution.
// Usage: node benchmark/verify.mjs benchmark/results [--replay]
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {engine,readJSON,replayFile,sha,fingerprints,protocol} from './io.mjs';
import {campaign} from './probe.mjs';
import {evaluate} from './transfer.mjs';
import {fit,featureNames} from '../studio/learning.mjs';
import {compare} from './analysis.mjs';

const folder=process.argv[2]??'benchmark/results';
const path=f=>join(folder,f);
const summary=readJSON(path('summary.json'));
const lock=readJSON(path('lock.json'));
const spec=lock.spec;
const byMethod=readJSON(path('campaigns.json'));
const heldout=readJSON(path('held-out.json'));
const weights=readJSON(path('weights.json'));
const replay=process.argv.includes('--replay');
const lockId=sha(readFileSync(path('lock.json')));
assert.equal(summary.lockId,lockId);
assert.deepEqual(lock.files,fingerprints(),'A locked input changed');
assert.deepEqual(summary.spec,spec);
assert.equal(summary.smoke,lock.smoke);
assert.equal(summary.evidence,'simulation');
if(!lock.smoke)assert.deepEqual(spec,protocol);
const e=engine(),allKeys=new Map(),train=new Set(),test=new Set(),replayed={};
const geometry=d=>JSON.stringify([d.chuteY,d.postX,d.startY,d.splitY,d.acceleration]);
let releases=0,evalReleases=0,confirmed=0,attempted=0,shares=0;
function register(key,id){
  const old=allKeys.get(key);
  if(old!==undefined){
    assert.equal(old,id,'Seed collision '+key+' between '+old+' and '+id);
    shares++;
  }
  allKeys.set(key,id);
}
function checkRecord(name,visit){
  const rec=summary.receipts[name];
  assert.equal(rec.file,name+'.jsonl.gz');
  const events=[];
  replayFile(folder,rec,(x,j)=>{visit(x,j);if(replay)events.push(x)});
  let pos=0;
  // Compare the wire representation. JSON encodes both signs of zero as 0.
  const sink=x=>assert.equal(JSON.stringify(x),JSON.stringify(events[pos++]),'Replay mismatch in '+name+' line '+pos);
  return {sink,complete:()=>assert.equal(pos,events.length)};
}
for(const method of spec.policies){
  const records=byMethod[method];
  assert.equal(records.length,spec.campaigns);
  let index=0,ordinal=0,trial,nominee=null,pairs=[],wins=[],tries=0;
  let seen=new Set(),used=new Set();
  const {sink,complete}=checkRecord(method,(x,j)=>{
    if(j===0){assert.deepEqual(x,{kind:'start',method,lockId});return}
    assert.equal(x.kind==="end"?x.index:x.campaign,index);assert.equal(x.method,method);
    if(x.kind==='end'){
      assert.equal(nominee,null);
      assert.equal(ordinal,spec.releasesPerCampaign);
      const row=records[index];
      assert.deepEqual(x,{kind:'end',...row.summary});
      assert.equal(row.summary.wins,wins.length);assert.equal(row.summary.attempts,tries);
      assert.equal(row.summary.total,ordinal);
      assert.deepEqual(row.wins,wins);
      index++;ordinal=0;trial=null;wins=[];tries=0;seen=new Set();used=new Set();
      return;
    }
    if(x.kind==='freeze'){
      assert.equal(nominee,null);assert.ok(!seen.has(x.id));seen.add(x.id);
      train.add(geometry(x.doc));
      trial={...x,probes:[],controls:[]};
      return;
    }
    assert.equal(trial.id,x.id,'trial lacks a prior lock');
    if(x.kind==='nominate'){
      assert.equal(nominee,null);assert.equal(trial.controls.length,spec.controls);
      assert.ok(trial.controls.every(g=>g===trial.predicted));
      assert.ok(trial.grid.some(row=>row[0]===x.target));
      assert.equal(x.confidence.length,2);
      assert.ok(x.confidence.every(([p,q,z])=>z>=spec.confidenceFloor&&
        (p>.5)===(q>.5)&&(p>.5)===(trial.predicted===1)));
      const screens=trial.probes.filter(o=>o.target===x.target);
      assert.deepEqual(screens.map(o=>o.stage),['probe','screen','screen']);
      assert.ok(screens.every(o=>o.readout.gate===3-trial.predicted));
      assert.equal(x.orders.length,20);
      assert.ok(x.orders.every(order=>['01','10'].includes(order.join(''))));
      nominee=x;pairs=[];tries++;attempted++;return;
    }
    if(x.kind==='verdict'){
      assert.ok(nominee);assert.equal(pairs.length,40);
      let forward=0,reverse=0,complete=true;
      for(let j=0;j<20;j++){
        const a=pairs[2*j],b=pairs[2*j+1];
        const [first,last]=nominee.orders[j][0]===0?[a,b]:[b,a];
        assert.equal(first.target,trial.doc.startY);assert.equal(last.target,nominee.target);
        assert.equal(first.tag,j);assert.equal(last.tag,j);
        const hot=first.readout.gate,cold=last.readout.gate;
        if(!hot||!cold)complete=false;
        if(hot===trial.predicted&&cold===3-trial.predicted)forward++;
        if(cold===trial.predicted&&hot===3-trial.predicted)reverse++;
      }
      assert.equal(x.forward,forward);assert.equal(x.reverse,reverse);
      assert.equal(x.confirmed,complete&&forward>=19);
      assert.equal(x.delta,nominee.target-trial.doc.startY);
      if(x.confirmed){assert.ok(x.p<=21/1048576+1e-12);confirmed++;wins.push({id:x.id,delta:x.delta})}
      nominee=null;return;
    }
    assert.equal(x.kind,'trial');assert.equal(x.ordinal,++ordinal);
    releases++;
    const logical=JSON.stringify([x.id,x.stage,x.target,x.tag]);
    assert.ok(!used.has(logical),'duplicate release in one method');used.add(logical);
    register(x.key,logical);
    assert.ok(x.target===trial.doc.startY||trial.grid.some(row=>row[0]===x.target));
    if(x.stage==='confirm'){assert.ok(nominee);pairs.push(x)}
    else {assert.equal(nominee,null);if(x.stage==='control')trial.controls.push(x.readout.gate);else trial.probes.push(x)}
  });
  assert.equal(index,spec.campaigns);
  assert.equal(ordinal,0);
  console.log('Counted',method,records.reduce((s,x)=>s+x.summary.wins,0));
  if(replay){
    sink({kind:'start',method,lockId});
    const trainRows=[];
    for(let i=0;i<spec.campaigns;i++){
      const run=campaign(e,spec.test,i,method,spec.releasesPerCampaign,sink);
      sink({kind:'end',...run.summary});
      assert.deepEqual({summary:run.summary,wins:run.wins},records[i]);
      trainRows.push(...run.training);
    }
    complete();
    replayed[method]=fit(e,trainRows);
    if(method==='drift')replayed.confirmedOnly=fit(e,trainRows,true);
  }
}
assert.ok(attempted<=spec.budgetFamilyCeiling);
assert.equal(releases,spec.policies.length*spec.campaigns*spec.releasesPerCampaign);
const weightId=sha(readFileSync(path('weights.json')));
let current=null,seenTests=new Set(),rollKeys=new Set();
const tests=checkRecord('holdout',(x,j)=>{
  if(j===0){assert.deepEqual(x,{kind:'test-start',lockId,weights:weightId});return}
  if(x.kind==='test-lock'){
    if(current)assert.equal(current.n,spec.transferTargetsPerLayout*spec.transferRepeatsPerTarget);
    const label=x.rig+'/'+x.id;
    assert.ok(!seenTests.has(label));seenTests.add(label);
    assert.ok(!train.has(geometry(x.doc)),'Holdout reuses training geometry');
    test.add(geometry(x.doc));
    assert.equal(x.keys.length,8);assert.equal(x.baseline.length,8);
    for(const [i,k] of x.keys.entries()){
      assert.ok(!rollKeys.has(k)); rollKeys.add(k);
      register(k,label+'/baseline/'+i);evalReleases++;
    }
    assert.equal(new Set(x.predictions.map(p=>p.targetY)).size,spec.transferTargetsPerLayout);
    current={...x,n:0};
  }else{
    assert.equal(x.kind,'test-trial');
    assert.equal(current.id,x.id);assert.equal(current.rig,x.rig);
    assert.ok(current.predictions.some(p=>p.targetY===x.targetY));
    assert.ok(!rollKeys.has(x.key));rollKeys.add(x.key);
    register(x.key,[x.rig,x.id,'outcome',x.targetY,current.n++].join('/'));
    evalReleases++;
  }
});
assert.equal(current.n,spec.transferTargetsPerLayout*spec.transferRepeatsPerTarget);
assert.equal(test.size,spec.transferLayouts);assert.equal(seenTests.size,test.size*2);
assert.equal(evalReleases,2*spec.transferLayouts*(8+spec.transferTargetsPerLayout*spec.transferRepeatsPerTarget));
if(replay){
  assert.deepEqual({featureNames,models:replayed},weights);
  tests.sink({kind:'test-start',lockId,weights:weightId});
  const check=evaluate(e,spec.transfer,replayed,spec.transferLayouts,
    spec.transferTargetsPerLayout,spec.transferRepeatsPerTarget,tests.sink);
  tests.complete();assert.deepEqual(check,heldout);
}
const recomputed=compare(spec,byMethod,heldout);
assert.deepEqual(recomputed.methods,summary.methods);
assert.deepEqual(recomputed.generalization,summary.generalization);
console.log(JSON.stringify({replay,lockId,releases,evalReleases,attempted,confirmed,uniqueDraws:allKeys.size,
  intentionallyShared:shares,trainLayouts:train.size,unseen:test.size}));
