import test from 'node:test';
import assert from 'node:assert/strict';
import {readJSON} from '../benchmark/io.mjs';
import {apparatus} from '../frontier/host.mjs';
import {board,axis,stage,draw,trial} from '../studio/twinrig.mjs';
import {calibrate,design,choose,strategies,gain} from '../studio/probing.mjs';
import {defaultEdit,digest,mean,random,rigs} from '../studio/core.mjs';
import {showcase,perturb} from '../studio/apparatus.mjs';
import {track} from '../studio/motion.mjs';
import {position,stream,originalNoise} from '../studio/streams.mjs';
import {addressBook} from '../frontier/verify.mjs';
import {holmFamily} from '../frontier/analysis.mjs';
import {reservations} from '../frontier/run.mjs';
import {train,verifySplit,verifyControls} from '../frontier/collect.mjs';
import {certify,endpoints,pairKeys,sequenceTracker,verifyBound} from '../studio/certificate.mjs';

const {e,lab}=apparatus();
test('latent material changes nothing in any source coordinate, control or clock event',()=>{
  for(const profile of ['C1','C2']){
    const domain=profile==='C1'?0:1;
    for(let index=0;index<30;index++){
      const world={domain,index,profile,...board(domain,index)};
      const shots=[-1,1].map(sleeve=>trial(e,lab,{...world,sleeve},'baseline',world.doc.startY,0,true));
      assert.deepEqual(shots[0],shots[1]);
      assert.equal(shots[0].obs.contact,0);assert.ok(shots[0].control.ok);
      assert.ok(Math.abs(track(world.doc,shots[0].obs.trace)[5]-shots[0].obs.y)<.001);
    }
  }
});
test('solver resolves a sub-millisecond impact between ticks, rejects invalid coordinates',()=>{
  const p=[234,0,25.9999999,-29,875,600,0,0,0,0,26,.63,.06,.5,0];
  const ball=lab.flight(p,true);
  const x=234-Math.sqrt(26**2-p[2]**2);
  assert.ok(Math.abs(ball.hitX-x)<.000001);
  assert.ok(Math.abs(ball.contact-(600+1000*Math.sqrt(2*(x-32)/875)))<.00001);
  assert.ok(ball.energy<1);
  p[2]=26.00001;
  assert.equal(lab.flight(p).contact,0);
  p[2]=NaN;assert.throws(()=>lab.flight(p),/domain/);
});
test('gate and trajectory agree through rebound on a mirrored board',()=>{
  const p=[210,1,27.75,-34,900,600,0,1.2,13,2,26.75,.74,.07,.48,21];
  const a=lab.flight(p,true),b=lab.flight(p.map((v,i)=>[1,2,3,6,7,8,9,14].includes(i)?-v:v),true);
  assert.ok(a.wall>a.contact&&a.wall<a.stop);assert.equal(a.choice+b.choice,3);
  for(let i=0;i<=2400;i++){
    assert.ok(Math.abs(a.trace[i*2]-b.trace[i*2])<1e-6);
    assert.ok(Math.abs(a.trace[2*i+1]+b.trace[2*i+1])<1e-6);
    assert.ok(Math.abs(a.trace[2*i+1])<=95.01);
  }
});
test('queries see matched controls, are title invariant and disjoint from scored targets',()=>{
  let separated=0;
  for(let index=0;index<24;index++){
    const w={...board(1,index),domain:1,index,profile:'C2'},d=w.doc;
    const menu=design(e,d,axis(w.profile));
    const controls=Array.from({length:8},(_,k)=>trial(e,lab,{...w,sleeve:1},'baseline',d.startY,k).readout);
    const c=calibrate(e,d,controls);
    const diagnostic=choose(e,d,menu,c,'contrast',.2);
    const g=menu.probes.map(p=>gain(d,c,p.targetY,menu.targets));
    assert.ok(g.every(v=>v>=0&&v<=.25));
    assert.equal(gain(d,c,diagnostic,menu.targets),Math.max(...g));
    for(const m of Object.keys(strategies)){
      const t=choose(e,d,menu,c,m,.2);
      assert.equal(t,choose(e,{...d,title:'Unrelated title'},menu,c,m,.2));
      assert.ok(!menu.targets.some(v=>v.targetY===t));
      assert.ok(m==='repeat'?t===d.startY:menu.probes.some(v=>v.targetY===t));
    }
    const shots=[-1,1].map(sleeve=>trial(e,lab,{...w,sleeve},'probe',diagnostic,0,true));
    separated+=Number(shots[0].readout.gate!==shots[1].readout.gate);
    assert.ok(shots.every(a=>a.control.ok));
  }
  assert.ok(separated>0);
});
test('both twins commit before any confirmation, geometry and calibration checks fail closed',()=>{
  const config={...readJSON('frontier/protocol.json'),trainDomain:0,trainLayouts:6,testDomain:1,testLayouts:6};
  const list=[];
  train(e,lab,config,r=>list.push(r));
  for(let i=0;i<6;i++){
    const records=list.filter(r=>r.i===i);
    assert.deepEqual(records.slice(0,6).map(r=>r.type),['menu','controls','controls','nomination','nomination','result']);
    assert.deepEqual(records[1].questions,records[2].questions);
  }
  assert.throws(()=>verifySplit(config,(d,i)=>({doc:{...defaultEdit,title:String(d+i)}})),/Duplicate/);
  const controls=Array.from({length:8},()=>({readout:{gate:1}}));
  verifyControls(controls,1);
  controls[7].readout.gate=2;assert.throws(()=>verifyControls(controls,1),/reversal/);
});
test('disjoint blocks, including a pair of release streams which overlapped before review',()=>{
  const a=draw(14,24,stage.baseline),b=draw(9,33,stage.baseline,0,1);
  assert.equal((a-b)>>>0,Math.imul(33,0x6d2b79f5)>>>0);
  assert.ok(Math.abs(position(a)-position(b))>=1024);
  const ua=stream(a),ub=stream(b);
  const values=Array.from({length:128},()=>ua());
  assert.throws(ua,/exhausted/);
  assert.ok(Array.from({length:128},()=>ub()).every(x=>!values.includes(x)));
  assert.throws(()=>position(0,8),/address/);
  for(const rig of Object.values(rigs))assert.deepEqual(originalNoise(rig,showcase,random(73)),perturb(rig,showcase,73));
});
test('audit mixture and a separate likelihood calculation agree at every step',()=>{
  const lower=[.01,.35,.65,.8,.87],upper=[.92,.95,.98,.995,1];
  const wealth=(v,w,n,k)=>v.reduce((sum,x,i)=>sum+w[i]*(x/.9)**k*((1-x)/.1)**(n-k),0);
  const t=sequenceTracker(lab)();
  for(let k=0;k<80;k++){
    for(const j of t.active()){
      if(t.state()!=='open')break;
      t.add(j,k%10!==9);
      const r=t.read().arms[j];
      const lo=wealth(lower,[.4,.15,.18,.17,.1],r.n,r.forward);
      const hi=wealth(upper,[.08,.1,.17,.25,.4],r.post,r.k);
      assert.ok(Math.abs(r.below-lo)<1e-10&&Math.abs(r.above-hi)<1e-10);
      if(r.n<=3)assert.equal(r.post,0);
    }
  }
  assert.equal(t.read().outcome,'open');
});
test('one excellent rig is insufficient, a gap in the prefix stays unresolved and signs may tie',()=>{
  const row=sequenceTracker(lab)();
  for(let k=0;k<120&&row.state()==='open';k++)
    for(const j of row.active())if(row.state()==='open')row.add(j,j===0||k%10!==9);
  assert.equal(row.state(),'open');assert.ok(row.read().arms[0].clearedAt);
  const c=[-.5,.5,1,1.25].map(delta=>({delta}));
  const rows=outcomes=>outcomes.map((outcome,i)=>({...c[i],outcome}));
  assert.deepEqual(endpoints(c,rows(['open','excluded','supported'])),{lower:.5,upper:1,status:'interval',accepted:1});
  assert.equal(endpoints(c,rows(['open','supported'])).status,'minimum');
  assert.equal(endpoints(c,rows(['excluded'])).status,'open');
  assert.equal(endpoints(c,rows(c.map(()=>'excluded'))).status,'none');
});
test('lock precedes every pair, excessive precision and relabeled results are rejected',async()=>{
  const other=apparatus();
  let persisted=false;const orig=other.e.roll.bind(other.e);
  other.e.roll=(...args)=>{assert.ok(persisted);return orig(...args)};
  const cfg={namespace:42,budget:300,hashes:{x:'fixture'},doc:defaultEdit,site:showcase};
  await assert.rejects(certify(other.e,lab,cfg,async()=>{throw Error('no sink')}),/no sink/);
  await assert.rejects(certify(other.e,lab,{...cfg,doc:{...defaultEdit,startY:21.50004}},async()=>{}),/decimal/);
  const result=await certify(other.e,lab,cfg,async rec=>{
    assert.equal(rec.id,await digest(rec.frozen));
    rec.frozen.candidates[0].target=58;persisted=true;
  });
  assert.ok(result.releases<=cfg.budget);
  assert.ok((await verifyBound(e,lab,result,cfg.hashes)).rows.length);
  result.rows[0].arms[0].history[0].samples[0][1]=0;
  const {receipt,...content}=result;result.receipt=await digest(content);
  assert.notEqual(result.receipt,receipt);
  await assert.rejects(verifyBound(e,lab,result,cfg.hashes),/differs/);
  await assert.rejects(certify(e,lab,{...cfg,budget:301},async()=>{}),/settings/);
});
test('experimental addressing separates arms, phases, audits and studies',()=>{
  const groups=new Set(),cfg=readJSON('frontier/protocol.json');
  for(const domain of [cfg.trainDomain,cfg.testDomain,cfg.externalDomain]){
    for(const k of Object.values(stage))for(let arm=0;arm<2;arm++){
      const key=draw(domain,100,k,arm,5);assert.ok(!groups.has(key));groups.add(key);
    }
  }
  for(let i=0;i<48;i++)for(let arm=0;arm<2;arm++)for(let j=0;j<96;j++){
    for(const key of pairKeys(cfg.caseNamespace+i,j,arm,8,false).seeds){
      assert.ok(!groups.has(key));groups.add(key);
    }
  }
  assert.throws(()=>draw(16,1,0),/address/);
  assert.throws(()=>addressBook().sample({target:21.5,key:-1},defaultEdit,1,0,'baseline',21.5),/address/);
  assert.throws(()=>pairKeys(0,96,1,0),/address/);
});
test('observational lower bound is tight for opposite outcomes and a common forecast',()=>{
  for(const a of [0,1])for(const b of [0,1])for(const p of [0,.23,.5,.85,1]){
    const loss=mean([(p-a)**2,(p-b)**2]);
    assert.ok(Math.abs(loss-(p-(a+b)/2)**2-(a-b)**2/4)<1e-12);
  }
  const values=holmFamily([.04,.002,.007,.05,.2,.003].map(raw=>({raw})));
  assert.deepEqual(values.map(x=>Math.round(x.holm*1e6)/1e6),[.12,.012,.028,.12,.2,.015]);
});

test('preflight rejects colliding release address ranges including unused candidates',()=>{
  const cfg=readJSON('frontier/protocol.json');
  assert.equal(reservations(cfg),305);
  assert.throws(()=>reservations({...cfg,externalDomain:cfg.trainDomain}),/Overlapping/);
  assert.throws(()=>reservations({...cfg,exampleNamespace:cfg.caseNamespace+1024}),/Overlapping/);
  assert.throws(()=>reservations({...cfg,caseNamespace:320}),/Overlapping/);
});
