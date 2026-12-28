// Paired sensitivity analysis. Keep the v1 layout generator, commands,
// eligibility, search, learner, statistics, and randomized policy rankings.
// Change release and tracking streams and confirmation order. The two
// function bodies below are adapted from benchmark/{probe,transfer}.mjs.
import {mkdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {rigs,mix,round,mean,random,vector} from '../studio/core.mjs';
import {grid,estimate,rank,verdict,nextProbe,nominee,confidence,promising,reliable,baselineN,pairsN} from '../studio/search.mjs';
import {fit,features,predictA} from '../studio/learning.mjs';
import {stream,resample as acquire} from '../studio/streams.mjs';
import {permute} from '../studio/surface.mjs';
import {layout} from '../benchmark/layouts.mjs';
import {compare} from '../benchmark/analysis.mjs';
import {ledger,sha,readJSON,json,engine,protocol,replayFile} from '../benchmark/io.mjs';
import {lockedFiles,reservations} from './run.mjs';

export function address(campaign,scene,stage,target=0,source=0,rep=0){
  const c=48+Math.round((target-source)*4);
  const allowed={control:8,probe:1,screen:3,confirm:20,order:1};
  if(![campaign,scene,rep].every(Number.isInteger)||campaign<0||campaign>11||scene<0||scene>=4096||
    !Object.hasOwn(allowed,stage)||rep<0||rep>=allowed[stage]||c<0||c>96||
    Math.abs(target-source-(c-48)/4)>1e-6||(stage==='screen'&&rep===0))
    throw Error('Outside replication address range');
  const offset=stage==='control'?rep:stage==='order'?2560:stage==='confirm'?310+c*20+rep:8+c*3+rep;
  return permute(0x50000000+(campaign*4096+scene)*4096+offset);
}
function runReplication(folder,smoke,verify){
  const config=smoke?{...protocol,campaigns:2,releasesPerCampaign:240,test:protocol.development,transfer:719,
    transferLayouts:5,transferTargetsPerLayout:4,transferRepeatsPerTarget:2}:protocol;
  reservations(readJSON('frontier/protocol.json'));
  const spec={format:'reshoot-replication/1',source:'simulation',smoke,config,files:lockedFiles()};
  const lock=sha(JSON.stringify(spec));
  const stored=name=>readJSON(join(folder,name+'.json'));
  function output(name,doc){
    if(!verify)json(join(folder,name+'.json'),doc);
    else if(JSON.stringify(stored(name))!==JSON.stringify(doc))throw Error('Changed '+name);
  }
  if(!verify)mkdirSync(folder,{recursive:false});
  output('lock',{lock,spec});
  const raw=verify?null:ledger(folder,'repeat');
  const e=engine(),methods={},models={};
  const keys=new Map();
  let previous='0'.repeat(64),lines=0,charged=0;
  function sample(key,identity){
    if(keys.has(key)&&keys.get(key)!==identity)throw Error('Unintended shared address in replication');
    keys.set(key,identity);charged++;
  }
  const log=o=>{
    if(o.kind==='trial')sample(o.key,[o.id,o.stage,o.target,o.tag].join('/'));
    else if(o.kind==='test-lock')o.keys.forEach((key,j)=>sample(key,[o.rig,o.id,'control',j].join('/')));
    else if(o.kind==='test-trial')sample(o.key,[o.rig,o.id,o.targetY,o.j].join('/'));
    if(verify){previous=sha(JSON.stringify([previous,o])+'\n');lines++}
    else raw.push(o);
  };
  log({kind:'start',lock});
  for(const name of config.policies){
    const training=[];
    methods[name]=[];
    for(let i=0;i<config.campaigns;i++){
      const result=campaign(e,config.test,i,name,config.releasesPerCampaign,log);
      const {summary,wins}=result;
      methods[name].push({summary,wins});training.push(...result.training);
      log({kind:'end',...summary});
    }
    models[name]=fit(e,training);
    if(name==='drift')models.confirmedOnly=fit(e,training,true);
    console.log(name,methods[name].reduce((n,s)=>n+s.wins.length,0));
  }
  output('models',models);output('campaigns',methods);
  log({kind:'start-transfer',weights:sha(JSON.stringify(models))});
  const transfer=evaluate(e,config.transfer,models,config.transferLayouts,config.transferTargetsPerLayout,
    config.transferRepeatsPerTarget,log);
  output('scores',transfer);
  const result=compare(config,methods,transfer);
  const receipt=verify?stored('summary').receipt:raw.done();
  if(verify){
    if(receipt.file!=='repeat.jsonl.gz'||previous!==receipt.head||lines!==receipt.lines)throw Error('Release log changed');
    replayFile(folder,receipt,()=>{});
  }
  output('summary',{lock,smoke,receipt,charged,unique:keys.size,...result});
  console.log(JSON.stringify({source:'simulation',smoke,verify,lock,charged,unique:keys.size}));
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const [folder,...flags]=process.argv.slice(2);
  if(!folder||folder.startsWith('-')||flags.some(v=>!['--smoke','--verify'].includes(v)))
    throw Error('Run node frontier/replication.mjs FOLDER [--smoke] [--verify]');
  runReplication(folder,flags.includes('--smoke'),flags.includes('--verify'));
}

// Search and testing are intentionally separated. Consumers of the
// decision functions see only the scene geometry, frozen forecasts and
// acquired prefix. A ledger sink appends the lock before its first roll.
function campaign(e,namespace,index,method,limit,log) {
  const rig=rigs.A;
  let total=0,scenes=0,attempts=0,screened=0,stable=0,sourceOnly=0;
  const wins=[],training=[];
  const record=o=>log({campaign:index,method,...o});
  while(total<limit){
    const item=layout(namespace,index,scenes++);
    const {doc,site,id,seed}=item;
    const pair=e.pair(doc,rig);
    if(!pair.eligible){ if(grid(e,doc,rig).length)sourceOnly++; continue; }
    const choices=grid(e,doc,rig);
    if(!choices.length)continue;
    const predicted=pair.predicted;
    record({kind:'freeze',id,doc,predicted,base:confidence(pair),
      grid:choices.map(c=>[c.targetY,...c.confidence.map(m=>m[1])])});
    const samples=[];
    function take(stage,target,tag){
      if(total>=limit)return null;
      // Observation streams are paired by concept, never by method or
      // execution order. Each arm in a pair receives an independent draw.
      const key=address(index,scenes-1,stage,target,doc.startY,tag);
      const {readout}=acquire(e,{...doc,targetY:target},rig,site,key);
      samples.push([target,readout]);
      record({kind:'trial',id,ordinal:++total,stage,tag,target,key,readout});
      return readout;
    }
    const controls=[];
    for(let j=0;j<baselineN&&total<limit;j++){
      const r=take('control',doc.startY,j);
      controls.push(r);
      if(r.gate!==predicted || !promising(e,doc,controls,choices,method,mix(seed,'selection')))break;
    }
    const stats=controls.length>=3?estimate(e,doc,controls):null;
    const row={doc,stats,samples,confirmed:false};
    training.push(row);
    if(controls.length<baselineN||controls.some(r=>r.gate!==predicted)||!reliable(controls,doc.splitY))continue;
    stable++;
    const candidates=rank(e,doc,choices,stats,method,mix(seed,'selection'));
    const probes=[];
    for(let j=0;j<4&&total<limit;j++){
      const c=nextProbe(candidates,probes,method);
      if(!c)break;
      const o=take('probe',c.targetY,0);
      const flip=o.gate===3-predicted;
      probes.push({...c,flip,observed:o});
    }
    // A single fortunate exploratory flip is insufficient. If the
    // narrowest bracket fails two extra screens, fall back to a wider
    // already observed reversal. All policies get the same rule.
    let candidate;
    while(total+2<=limit&&(candidate=nominee(probes))){
      const a=take('screen',candidate.targetY,1);
      const b=take('screen',candidate.targetY,2);
      if(a.gate===3-predicted&&b.gate===3-predicted&&reliable([candidate.observed,a,b],doc.splitY))break;
      candidate.flip=false;
      candidate=null;
    }
    if(!candidate)continue;
    screened++;
    if(total+2*pairsN>limit)continue;
    const coin=stream(address(index,scenes-1,'order'),2);
    const orders=Array.from({length:pairsN},()=>coin()<.5?[0,1]:[1,0]);
    attempts++;
    record({kind:'nominate',id,target:candidate.targetY,confidence:candidate.confidence,orders});
    const pairs=[];
    for(const [j,order] of orders.entries()){
      const outcomes=[];
      for(const arm of order){
        const target=arm?candidate.targetY:doc.startY;
        outcomes[arm]=take('confirm',target,j).gate;
      }
      pairs.push(outcomes);
    }
    const result=verdict(pairs,predicted);
    record({kind:'verdict',id,delta:candidate.delta,...result});
    row.confirmed=result.confirmed;
    if(result.confirmed)wins.push({id,delta:candidate.delta});
  }
  return {summary:{index,method,total,scenes,sourceOnly,stable,screened,attempts,wins:wins.length,
    distance:wins.length?round(mean(wins.map(w=>Math.abs(w.delta)))):null},wins,training};
}

// Test the same held-out layouts on two builds. Leave both the geometry
// and release stream outside every discovery and fitting campaign.
function evaluate(e,namespace,weights,count,targets,repeats,log){
  const results={};
  for(const rig of [rigs.A,rigs.B]){
    const scores=[];
    let tried=0,sourceOnly=0;
    while(scores.length<count){
      const {doc,site,id,seed}=layout(namespace,0,tried++);
      if(!e.pair(doc,rig).eligible){ if(grid(e,doc,rig).length>=targets)sourceOnly++; continue; }
      const available=grid(e,doc,rig);
      if(available.length<targets)continue;
      const r=random(mix(seed,'holdout'));
      const locations=available.map(c=>({...c,draw:r()})).sort((a,b)=>a.draw-b.draw).slice(0,targets);
      const keys=Array.from({length:8},(_,j)=>address(rig.id==='A'?10:11,tried-1,'control',0,0,j));
      const baseline=keys.map(k=>acquire(e,doc,rig,site,k).readout);
      const stats=estimate(e,doc,baseline);
      const predictions=locations.map(({targetY})=>{
        const d={...doc,targetY};
        const x=features(e,d,stats);
        const p=mean([0,1].map(j=>e.forecast(vector(d),j).pA));
        const probabilities={'frozen':p};
        for(const [name,model] of Object.entries(weights)) probabilities[name]=predictA(model.weights,x,Math.sign(targetY-doc.chuteY));
        return {targetY,probabilities};
      });
      log({kind:'test-lock',rig:rig.id,id,doc,keys,baseline,predictions});
      const loss={};
      for(const {targetY,probabilities} of predictions){
        for(let j=0;j<repeats;j++){
          const key=address(rig.id==='A'?10:11,tried-1,'confirm',targetY,doc.startY,j);
          const {readout}=acquire(e,{...doc,targetY},rig,site,key);
          if(!readout.gate)throw Error('Censored holdout release');
          log({kind:'test-trial',rig:rig.id,id,targetY,key,readout});
          const truth=+(readout.gate===1);
          for(const [name,p] of Object.entries(probabilities)){
            const row=loss[name]??={brier:0,errors:0};
            row.brier+=(p-truth)**2/(targets*repeats);
            row.errors+=+((p>=.5)!==!!truth);
          }
        }
      }
      scores.push({id,loss});
    }
    const metrics={};
    for(const name of Object.keys(scores[0].loss)){
      const brier=scores.map(s=>s.loss[name].brier);
      const accuracy=1-mean(scores.map(s=>s.loss[name].errors))/(targets*repeats);
      metrics[name]={brier:round(mean(brier),7),accuracy:round(accuracy,7)};
    }
    results[rig.id]={metrics,scores,tried,sourceOnly};
  }
  return results;
}
