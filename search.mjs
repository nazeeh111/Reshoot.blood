import { vector, round, mean, sd, random } from './core.mjs';
export const policies={
  drift:'Drift bracket',random:'Random sweep',uncertainty:'Uncertainty',
  disagreement:'Disagreement',nearest:'Smallest first',
  pilot:'Pilot + uncertainty',full:'Drift without pilot'
};
export const stepMM=.25;
export const baselineN=8, pairsN=20;
export function estimate(e,d,rows) {
  const reads=rows.flatMap(r=>[r.y,r.ms,r.vy,r.release]);
  if(rows.length>1024)throw Error('Too many observations');
  e.buf.set(vector(d),0);e.buf.set(reads,8);
  const rc=e.api.rs_drift(e.base,7,e.ptr(8),reads.length,e.ptr(4200),3);
  if(rc)throw Error('Invalid approach data');
  const [drift,sigma,vy]=e.buf.subarray(4200,4203);
  return {drift,sigma,vy,positionSD:sd(rows.map(x=>x.position)),releaseSD:sd(rows.map(x=>x.release)),
    exitSD:sd(rows.filter(x=>x.gate).map(x=>x.exitY))};
}

export function score(e,d,stats,predicted) {
  e.buf.set(vector(d));e.buf.set(e.table,16);
  e.buf.set([stats.drift,stats.sigma,stats.vy,predicted,d.targetY-d.startY],96);
  const rc=e.api.rs_score(e.base,7,e.ptr(16),76,e.ptr(96),5,e.ptr(112),4);
  if(rc)throw Error('Invalid scoring request');
  const [value,margin,a,b]=e.buf.subarray(112,116);
  return {value,margin,a,b};
}

export function confidence(pair){
  return pair.models.map(m=>[round(m.base.pA,10),round(m.edit.pA,10),round(m.same,10)]);
}
function entropy(p){return p<=0||p>=1?0:-p*Math.log2(p)-(1-p)*Math.log2(1-p)}

// All policies receive exactly the same frozen, eligible, reachable grid.
export function grid(e,doc,rig,span=12){
  const candidates=[];
  const n=Math.floor(span/stepMM);
  for(let j=-n;j<=n;j++){
    if(!j)continue;
    const delta=j*stepMM;
    const d={...doc,targetY:round(doc.startY+delta)};
    if(Math.abs(d.targetY)>58||Math.abs(d.targetY-d.chuteY)<13)continue;
    let pair;
    try{pair=e.pair(d,rig)}catch{continue}
    if(!pair.eligible)continue;
    const [a,b]=pair.models.map(m=>m.edit.pA);
    const uncertainty=entropy((a+b)/2);
    candidates.push({targetY:d.targetY,delta,predicted:pair.predicted,confidence:confidence(pair),
      uncertainty,disagreement:uncertainty-(entropy(a)+entropy(b))/2});
  }
  return candidates;
}

export function rank(e,d,pool,stats,policy,seed) {
  if(policy==='pilot')policy='uncertainty';
  if(policy==='full')policy='drift';
  const rng=random(seed);
  const items=pool.map(c=>{
    let value,margin;
    if(policy==='drift') {
      const forecast=score(e,{...d,targetY:c.targetY},stats,c.predicted);
      value=forecast.value;
      margin=forecast.margin;
    }
    else if(policy==='random') value=rng();
    else if(policy==='nearest') value=-Math.abs(c.delta);
    else if(policy==='uncertainty'||policy==='disagreement') value=c[policy];
    else throw Error('Unknown policy');
    return {...c,value,margin,tie:rng()};
  });
  return items.sort((a,b)=>b.value-a.value||b.tie-a.tie);
}

// A miss / flip bracket only exists after an observed reversal. Contract
// along that direction in position space. Do not assume all edits on that
// side flip; a second wall bounce can reverse a trend.
export function nextProbe(ranked,probes,policy){
  if(policy==='full')policy='drift';
  const remaining=ranked.filter(c=>!probes.some(p=>p.targetY===c.targetY));
  if(!remaining.length)return null;
  const smallest=probes.filter(p=>p.flip).sort((a,b)=>Math.abs(a.delta)-Math.abs(b.delta))[0];
  if(!smallest){
    if(policy==='drift' && probes.length>=1&&remaining[0].margin < -6)return null;
    return remaining[0];
  }
  if(policy!=='drift')return null;
  const sign=Math.sign(smallest.delta),hi=Math.abs(smallest.delta);
  const lo=Math.max(0,...probes.filter(p=>!p.flip&&Math.sign(p.delta)===sign&&Math.abs(p.delta)<hi).map(p=>Math.abs(p.delta)));
  const between=remaining.filter(c=>c.delta*sign>lo&&c.delta*sign<hi&&c.margin>0);
  const mid=(lo+hi)/2;
  return between.sort((a,b)=>Math.abs(a.delta*sign-mid)-Math.abs(b.delta*sign-mid))[0]??null;
}

// A short pilot can eliminate a site. Full evidence always requires
// all eight controls, three positive screens, and a fresh randomized test.
export function promising(e,doc,controls,pool,policy,seed){
  if(!['drift','pilot'].includes(policy)||controls.length!==3)return true;
  const stats=estimate(e,doc,controls);
  const [best]=rank(e,doc,pool,stats,'drift',seed);
  return best && (best.margin>-10 || (Math.abs(stats.drift)>.9 && best.margin>-28));
}
export function reliable(gapReadings,split){
  const margins=gapReadings.map(x=>Math.abs(x.exitY-split));
  return mean(margins)>1.8*(sd(margins)+1);
}

export function nominee(probes){
  return probes.filter(p=>p.flip).sort((a,b)=>Math.abs(a.delta)-Math.abs(b.delta))[0]??null;
}
export function orderPairs(seed,n=pairsN){
  const rng=random(seed);
  return Array.from({length:n},()=>rng()<.5?[0,1]:[1,0]);
}
function binomTail(n,k){
  let acc=0,ways=1;
  for(let j=0;j<=n;j++){
    if(j>=k)acc+=ways;
    ways*= (n-j)/(j+1);
  }
  return acc/(2**n);
}
// Direction is fixed by the original lock. Counts are paired and a missing
// gate is never imputed. There is no early stopping in confirmation.
export function verdict(pairs,predicted) {
  if(![1,2].includes(predicted)||pairs.some(p=>p.length!==2))throw Error('Invalid matching');
  const complete=pairs.length===pairsN&&pairs.every(p=>p.every(x=>x===1||x===2));
  const forward=pairs.filter(([a,b])=>a===predicted&&b===3-predicted).length;
  const reverse=pairs.filter(([a,b])=>a===3-predicted&&b===predicted).length;
  const p=binomTail(forward+reverse,forward);
  return {forward,reverse,n:pairs.length,p,confirmed:complete&&forward>=19};
}
export function summarize(values){
  return {mean:mean(values),sd:sd(values),n:values.length};
}
