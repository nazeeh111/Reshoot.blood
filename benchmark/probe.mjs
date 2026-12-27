import {rigs,mix,round,mean} from '../studio/core.mjs';
import {acquire} from '../studio/apparatus.mjs';
import {grid,estimate,rank,verdict,orderPairs,nextProbe,nominee,confidence,promising,reliable,baselineN,pairsN} from '../studio/search.mjs';
import {layout} from './layouts.mjs';

// Search and testing are intentionally separated. Consumers of the
// decision functions see only the scene geometry, frozen forecasts and
// acquired prefix. A ledger sink appends the lock before its first roll.
export function campaign(e,namespace,index,method,limit,log) {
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
      const key=mix(seed,stage,target,tag);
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
    const orders=orderPairs(mix(seed,'order'));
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
