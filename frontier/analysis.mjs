import {mean,round} from '../studio/core.mjs';
import {interval,quantile} from '../benchmark/analysis.mjs';

const baseline=['random','uncertainty','disagreement'];
function signTest(values,n){
  if(values.length%n||n>16)throw Error('Expected even study blocks');
  const k=values.length/n;
  const blocks=Array.from({length:n},(_,i)=>mean(values.slice(i*k,(i+1)*k)));
  const obs=Math.abs(blocks.reduce((a,b)=>a+b,0));
  let count=0;
  for(let mask=0;mask<2**n;mask++){
    let sum=0;
    for(let i=0;i<n;i++)sum+=((mask>>i)&1)?blocks[i]:-blocks[i];
    if(Math.abs(sum)>=obs-1e-13)count++;
  }
  return count/(2**n);
}
export function holmFamily(rows){
  const byP=rows.slice().sort((a,b)=>a.raw-b.raw);
  let last=0;
  for(const [i,v] of byP.entries()){
    last=Math.max(last,Math.min(1,v.raw*(rows.length-i)));
    v.holm=last;
  }
  return rows;
}
function contrast(d,name){
  return {gain:round(mean(d),7),ci:interval(d,'twins/'+name)};
}
export function analyze(cfg,training,evaluation){
  const policies={},holdout={},tests=[];
  const ref=training.contrast;
  for(const [m,records] of Object.entries(training)){
    const pairs=(f)=>Array.from({length:cfg.trainLayouts},(_,i)=>
      mean([0,1].map(j=>f(ref[2*i+j])-f(records[2*i+j]))));
    const wins=records.filter(r=>r.passed);
    const cost=records.reduce((a,r)=>a+r.cost,0);
    const u=pairs(r=>r.utility);
    policies[m]={wins:wins.length,cost,probeMatches:records.filter((r,i)=>r.probe===ref[i].probe).length,per1000:round(1000*wins.length/cost),
      shorter:round(mean(records.map(r=>r.utility)),6),
      meanMM:wins.length?round(mean(wins.map(r=>r.distance)),6):null,
      saved:contrast(u,'mm/'+m),
      yieldDiff:contrast(pairs(r=>Number(r.passed)),'rate/'+m)};
    if(baseline.includes(m))tests.push({name:'C1 motion',m,raw:signTest(u,cfg.blocks)});
  }
  for(const [profile,scores] of Object.entries(evaluation)){
    const models={};
    for(const m of Object.keys(scores[0].metrics)){
      const brier=scores.map(r=>r.metrics[m].brier);
      const gap=scores.map(r=>r.metrics[m].brier-r.metrics.contrast.brier);
      models[m]={brier:round(mean(brier),7),accuracy:round(1-mean(scores.map(r=>r.metrics[m].error)),7),
        rmse:scores[0].metrics[m].mse===null?null:round(Math.sqrt(mean(scores.map(r=>r.metrics[m].mse))),5),
        ...contrast(gap,profile+'/'+m)};
      if(profile==='C2'&&baseline.includes(m))tests.push({name:'C2 Brier',m,raw:signTest(gap,cfg.blocks)});
    }
    const worldCount=profile==='C2'?2:1;
    const answerCount=scores.reduce((total,r)=>total+r.n,0);
    holdout[profile]={models,layouts:scores.length,probeMatches:Object.fromEntries(cfg.policies.map(m=>[m,scores.filter(r=>r.queries[m]===r.queries.contrast).length])),
      charged:worldCount*(scores.length*(cfg.controls+1)+answerCount),
      executed:worldCount*(scores.length*(cfg.controls+cfg.policies.length)+answerCount)};
    if(profile==='C2'){
      const floor=scores.map(r=>r.discordant/(4*r.n));
      const beats=scores.map((r,i)=>floor[i]-r.metrics.contrast.brier);
      holdout[profile].twins={pairs:answerCount,discordant:scores.reduce((a,r)=>a+r.discordant,0),
        sourceFloor:round(mean(floor),7),sourceGap:Math.max(...scores.map(r=>r.sourceGap)),
        separation:round(mean(scores.map(r=>r.separated)),7),...contrast(beats,'C2/floor')};
    }
  }
  const trainingCost=Object.values(policies).reduce((v,m)=>v+m.cost,0);
  const evaluationCost=Object.values(holdout).reduce((v,m)=>v+m.executed,0);
  return {policies,holdout,tests:holmFamily(tests),trainingCost,evaluationCost,
    pooledBudgetPerLayout:cfg.controls+1+cfg.supportShots+cfg.confirmationPairs*2};
}

export function summarizeBounds(data) {
  const groups={};
  for(const key of ['sequence','uniform']){
    const rows=data.map(d=>d[key]);
    const status=Object.fromEntries(['minimum','interval','open','none'].map(s=>[s,rows.filter(r=>r.status===s).length]));
    groups[key]={status,total:rows.reduce((s,r)=>s+r.releases,0),median:quantile(rows.map(r=>r.releases),.5),
      repeated:rows.filter(r=>r.replicated).length,witnessed:rows.filter(r=>r.upper!==null).length};
  }
  return {n:data.length,groups,releaseSaving:contrast(data.map(d=>d.uniform.releases-d.sequence.releases),'audit/releases'),
    exactGain:contrast(data.map(d=>Number(d.sequence.status==='minimum')-Number(d.uniform.status==='minimum')),'audit/success')};
}
