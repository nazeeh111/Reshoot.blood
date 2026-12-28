// A preselected case. Predictions are rebuilt and checked before the
// first call to the scored source or target. All rolls are simulations.
import {readFileSync,writeFileSync,mkdirSync,accessSync,existsSync} from 'node:fs';
import {gzipSync,gunzipSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {apparatus} from '../frontier/host.mjs';
import {inputs} from '../frontier/run.mjs';
import {sha,readJSON} from '../benchmark/io.mjs';
import {board,trial,draw,stage,axis} from '../studio/twinrig.mjs';
import {stream} from '../studio/streams.mjs';
import {mean,round} from '../studio/core.mjs';
import {confidence} from '../studio/search.mjs';
import {calibrate} from '../studio/probing.mjs';
import {forecastMotion} from '../studio/motion.mjs';

const {e,lab}=apparatus();
const domain=12,count=100;
const {doc,site}=board(13,28);
const target=27,short=26.25,wide=27.75;
const weights='frontier/results/models.json',rules='experiments/probe-choice/PLAN.md';
const keyFiles=[...inputs,weights,rules,'tools/counterexample.mjs','frontier/results/summary.json'];
const encode=x=>JSON.stringify(x)+'\n';
const store=(file,x)=>writeFileSync(file,x,{flag:'wx',flush:true});
const size=v=>Array.from({length:v},(_,i)=>i);
const arms=[-1,1];
const hash=p=>sha(readFileSync(p));
const receipt=x=>({id:sha(encode(x)),frozen:x});

export function lower95(k,n){
  if(!Number.isInteger(n)||n<1||n>100||!Number.isInteger(k)||k<0||k>n)throw Error('Invalid count');
  if(!k)return 0;
  const tail=p=>{
    let c=1,sum=0;
    for(let i=0;i<=n;i++){
      if(i>=k)sum+=c*p**i*(1-p)**(n-i);
      c=c*(n-i)/(i+1);
    }
    return sum;
  };
  let a=0,b=1;
  for(let j=0;j<64;j++){
    const mid=(a+b)/2;
    if(tail(mid)<.05)a=mid;else b=mid;
  }
  return a;
}
function design(){
  const {weightsHash}=readJSON('frontier/results/summary.json');
  assert.equal(hash(weights),weightsHash);
  assert.deepEqual([doc.postX,doc.chuteY,doc.startY,doc.splitY,doc.acceleration],[222,-2,35.75,-26,931]);
  const plan=e.pair({...doc,targetY:target},axis('C2'));
  assert.ok(plan.models.length===2&&plan.models.every(m=>m.base.choice===2&&m.edit.choice===2&&m.same>.90));
  const steps=[doc.startY,short,wide,target].map(y=>e.compile({...doc,targetY:y},axis('C2')).targetSteps);
  assert.equal(new Set(steps).size,4);
  return receipt({format:'reshoot-probe-choice/1',source:'simulation',domain,count,doc,target,
    probes:[short,wide],targetSteps:steps,original:confidence(plan),weightsHash,
    priorReplays:['86113683491eeed2ac4cc6fa38f130fdccf315e3cadbfe3eaaa20519d22afbf3',
      '5e44725faca5e040e4be68fb009714a0971151821ea623820ce5712a1313fdfe'],
    inputs:Object.fromEntries(keyFiles.map(k=>[k,hash(k)]))});
}
function schedule(index){
  const key=draw(domain,index,stage.order),rng=stream(key);
  return {key,probes:rng()<.5?[short,wide]:[wide,short],pair:rng()<.5?[doc.startY,target]:[target,doc.startY]};
}
function sample(index,sleeve,phase,y,j=0){
  const w={domain,index,sleeve,doc,site,profile:'C2'};
  const {key,readout,control}=trial(e,lab,w,phase,y,j,true);
  return {key,phase,y,rep:j,readout,ok:control.ok&&[1,2].includes(readout.gate),control};
}
function individual(model,base,diagnostic){
  if(!base.every(t=>t.ok)||!diagnostic.ok)return null;
  const cal=calibrate(e,doc,base.map(t=>t.readout));
  const evidence={target:diagnostic.y,flip:Number(diagnostic.readout.gate===1),exitY:diagnostic.readout.exitY};
  return forecastMotion(model,doc,cal,evidence,target);
}
function forecast(id){
  const model=readJSON(weights).contrast;
  const blocks=size(count).map(index=>{
    const order=schedule(index);
    const twins=arms.map(sleeve=>{
      const base=size(8).map(i=>sample(index,sleeve,'baseline',doc.startY,i));
      const shots=order.probes.map(y=>sample(index,sleeve,'probe',y));
      const read=y=>individual(model,base,shots.find(t=>t.y===y));
      return {base,shots,near:read(short),far:read(wide)};
    });
    assert.deepEqual(twins[0].base,twins[1].base);
    return {index,order,twins};
  });
  return receipt({format:'reshoot-probe-choice-forecasts/1',plan:id,blocks});
}
function result(locked){
  const seen=new Set();
  const reserve=k=>{assert.ok(!seen.has(k),'Unexpected release address reuse');seen.add(k)};
  const rows=locked.frozen.blocks.map(({index,order,twins})=>{
    reserve(order.key);
    for(const t of twins[0].base.concat(twins[0].shots))reserve(t.key);
    const tests=arms.map(sleeve=>order.pair.map(y=>
      sample(index,sleeve,y===target?'outcome':'confirm',y)));
    for(const t of tests[0])reserve(t.key);
    for(let j=0;j<2;j++){
      assert.equal(tests[0][j].key,tests[1][j].key);
      assert.equal(twins[0].shots[j].key,twins[1].shots[j].key);
    }
    const outcomes=tests.map((pair,j)=>{
      const prior=twins[j];
      const source=pair.find(t=>t.y===doc.startY).readout.gate;
      const edit=pair.find(t=>t.y===target).readout.gate;
      const valid=prior.base.concat(prior.shots,pair).every(r=>r.ok);
      const a=prior.near?.p??null,b=prior.far?.p??null;
      const flip=valid&&source===2&&edit===1;
      const miss=flip&&b<=.1;
      const rescued=miss&&a>=.90;
      return {source,edit,valid,near:a,far:b,flip,miss,rescued};
    });
    return {index,tests,outcomes};
  });
  assert.equal(seen.size,13*count);
  const metrics=arms.map((_,j)=>{
    const list=rows.map(r=>r.outcomes[j]);
    const n=key=>list.filter(v=>v[key]).length;
    const brier=k=>round(mean(list.map(v=>v.valid?(v[k]-Number(v.edit===1))**2:1)),9);
    return {valid:n('valid'),flips:n('flip'),confidentMisses:n('miss'),corrected:n('rescued'),
      nearLoss:brier('near'),farLoss:brier('far')};
  });
  const positive=metrics[1].corrected;
  const stats={format:'reshoot-probe-choice-result/1',source:'simulation',lock:locked.id,blocks:count,
    releases:count*24,singleMethodCost:count*22,modelCalls:4*count,
    targetFirst:rows.filter(r=>r.tests[0][0].y===target).length,
    nearFirst:locked.frozen.blocks.filter(r=>r.order.probes[0]===short).length,
    twin1:metrics[0],twin2:metrics[1],primary:{successes:positive,n:count,lower95:round(lower95(positive,count),9)},
    trials:sha(encode(rows))};
  return {stats,rows};
}
function fix(file,x,write){
  if(write)store(file,encode(x));
  assert.equal(hash(file),sha(encode(x)),'Commitment differs '+file);
  return readJSON(file);
}
function block(file,x,write){
  const bytes=Buffer.from(encode(x));
  if(write)store(file,gzipSync(bytes,{level:8}));
  const saved=gunzipSync(readFileSync(file));
  assert.ok(bytes.equals(saved),'Replay mismatch '+file);
  return JSON.parse(saved);
}
export function run(step,dir){
  assert.ok(['plan','predict','score','verify'].includes(step)&&dir,'Expected plan, predict, score or verify followed by a folder');
  const info=design();
  if(step==='plan')mkdirSync(dir);
  const baseline=fix(join(dir,'plan.json'),info,step==='plan');
  if(step==='plan')return {plan:baseline.id,models:info.frozen.original};
  const path=join(dir,'forecasts.json.gz');
  if(step==='predict'){
    if(existsSync(path))throw Error('Forecasts already exist. No calibration or probe repeated.');
  }else accessSync(path);
  if(step==='score'&&['trials.json.gz','summary.json'].some(f=>existsSync(join(dir,f))))
    throw Error('A complete or partial result exists. Inspect files before retrying.');
  if(step==='verify'){
    accessSync(join(dir,'trials.json.gz'));accessSync(join(dir,'summary.json'));
  }
  const predictions=block(path,forecast(baseline.id),step==='predict');
  if(step==='predict')return {forecast:predictions.id,blocks:count};
  const {stats,rows}=result(predictions);
  block(join(dir,'trials.json.gz'),rows,step==='score');
  return fix(join(dir,'summary.json'),stats,step==='score');
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const [step,dir]=process.argv.slice(2);
  console.log(JSON.stringify(run(step,dir),null,2));
}
