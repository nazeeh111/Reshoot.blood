import {mean,random,mix,round} from '../studio/core.mjs';
export function quantile(values,q){
  if(!values.length)return null;
  const a=[...values].sort((a,b)=>a-b);
  const i=q*(a.length-1),j=Math.floor(i);
  return a[j]+(i-j)*(a[Math.min(j+1,a.length-1)]-a[j]);
}
// Resample complete matched units. Conditional on the fitted weights for
// transfer, where trials from a layout are not treated as independent.
export function interval(values,tag){
  const r=random(mix(tag,'paired-bootstrap'));
  const sims=Array.from({length:4000},()=>{
    let s=0;
    for(let i=0;i<values.length;i++)s+=values[Math.floor(r()*values.length)];
    return s/values.length;
  });
  return [round(quantile(sims,.025),7),round(quantile(sims,.975),7)];
}
function pairedPermutation(d){
  let ge=0,obs=Math.abs(d.reduce((a,b)=>a+b,0));
  for(let mask=0;mask<2**d.length;mask++){
    let s=0;
    d.forEach((v,j)=>s+=v*((mask>>>j)&1?1:-1));
    if(Math.abs(s)>=obs)ge++;
  }
  return ge/2**d.length;
}
export function holm(methods){
  const primary=['random','uncertainty','disagreement'].sort((a,b)=>methods[a].permutationP-methods[b].permutationP);
  let lower=0;
  primary.forEach((key,i)=>{
    lower=Math.min(1,Math.max(lower,(primary.length-i)*methods[key].permutationP));
    methods[key].holmP=lower;
  });
}
export function compare(study,results,transfer){
  const ref=results.drift;
  const methods={};
  for(const policy of study.policies){
    const list=results[policy];
    const deltas=list.flatMap(x=>x.wins.map(w=>Math.abs(w.delta)));
    const confirmed=deltas.length, total=list.reduce((n,c)=>n+c.summary.total,0);
    const paired=list.map((c,j)=>ref[j].summary.wins-c.summary.wins);
    const yieldDiff=paired.map(x=>1000*x/study.releasesPerCampaign);
    const per1000=1000*confirmed/total;
    methods[policy]={
      confirmed,total,per1000:round(per1000),withReferencePer1000:round(1000*confirmed/(total+study.referenceRollsCommon)),
      medianMM:quantile(deltas,.5),meanMM:deltas.length?round(mean(deltas)):null,
      attempted:list.reduce((n,c)=>n+c.summary.attempts,0),
      campaigns:list.map(c=>c.summary.wins),yieldDiff:round(mean(yieldDiff)),
      ci95:interval(yieldDiff,policy),permutationP:pairedPermutation(paired)
    };
  }
  holm(methods);
  const generalization={};
  for(const [id,{metrics,scores}] of Object.entries(transfer)){
    generalization[id]={};
    for(const [name,values] of Object.entries(metrics)){
      const diff=scores.map(s=>s.loss[name].brier-s.loss.drift.brier);
      generalization[id][name]={...values,brierSaved:round(mean(diff),7),ci95:interval(diff,id+'/'+name)};
    }
  }
  return {methods,generalization};
}
