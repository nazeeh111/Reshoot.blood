import {mix,random,round,rigs,mean,vector} from '../studio/core.mjs';
import {acquire} from '../studio/apparatus.mjs';
import {features,predictA} from '../studio/learning.mjs';
import {estimate,grid} from '../studio/search.mjs';
import {layout} from './layouts.mjs';

// Test the same held-out layouts on two builds. Leave both the geometry
// and release stream outside every discovery and fitting campaign.
export function evaluate(e,namespace,weights,count,targets,repeats,log){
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
      const keys=Array.from({length:8},(_,j)=>mix(seed,rig.id,'baseline',j));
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
          const key=mix(seed,rig.id,'outcome',targetY,j);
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
