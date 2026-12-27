import {rigs,digest,mix} from './core.mjs';
import {grid,orderPairs,verdict} from './search.mjs';
import {acquire} from './apparatus.mjs';

// A separate, intentionally expensive minimum check. Give both builds
// all the shorter alternatives and both signs before choosing a setting.
// Search costs and the final fresh repeats are kept outside the benchmark.
export async function minimum(e,doc,site,namespace,hashes,persist,progress=()=>{}){
  const profiles=[rigs.A,rigs.B];
  const [pool,second]=profiles.map(r=>grid(e,doc,r));
  const candidates=pool.map(c=>[c,second.find(b=>b.delta===c.delta)]).filter(([,b])=>!!b)
    .map(([a,b])=>({targetY:a.targetY,delta:a.delta,calls:[a,b].map(c=>({
      predicted:c.predicted,confidence:c.confidence
    }))})).sort((a,b)=>Math.abs(a.delta)-Math.abs(b.delta)||a.delta-b.delta);
  if(!candidates.length)throw Error('No common eligible edit. Change the source position or layout.');
  const ids=new Set();
  const phases=['scan','repeat'];
  // Preassign all possible streams before any outcome. The namespace,
  // protocol version and experiment determine the entire sampling order.
  const samples=(phase,c,r,i,arm)=>mix('minimum/1',namespace,phase,c.delta,r.id,i,arm);
  for(const p of phases)for(const c of candidates)for(const r of profiles){
    for(let i=0;i<20;i++)for(const arm of [0,1]){
      const seed=samples(p,c,r,i,arm);
      if(ids.has(seed))throw Error('Draw collision. Choose a fresh audit seed.');
      ids.add(seed);
    }
  }
  const frozen=structuredClone({format:'minimum/1',source:'simulation',doc,site,namespace,hashes,
    profiles:profiles.map(x=>x.id),candidates,stepMM:.25,radiusMM:12,pairs:20,minimumForward:19});
  const id=await digest(frozen);
  await persist({id,frozen});
  let releases=0;
  function test(c,phase){
    const beliefs=c.calls;
    const trials=profiles.map((rig,j)=>{
      const order=orderPairs(mix(namespace,phase,'order',rig.id,c.delta));
      const pairs=[],raw=[];
      for(const [i,arms] of order.entries()){
        const results=[];
        for(const arm of arms){
          const seed=samples(phase,c,rig,i,arm);
          const targetY=arm?c.targetY:frozen.doc.startY;
          const {readout}=acquire(e,{...frozen.doc,targetY},rig,frozen.site,seed);
          raw.push({pair:i,arm,seed,readout});
          results[arm]=readout.gate;releases++;
        }
        pairs.push(results);
      }
      return {rig:rig.id,order,raw,...verdict(pairs,beliefs[j].predicted)};
    });
    return {delta:c.delta,targetY:c.targetY,trials,pass:trials.every(t=>t.confirmed)};
  }
  const checked=[];
  let selected=null;
  for(const c of frozen.candidates){
    if(selected&&Math.abs(c.delta)>Math.abs(selected.delta))break;
    const row=test(c,'scan');
    checked.push(row);
    if(row.pass&&!selected)selected=c;
    await progress(checked.length,candidates.length,releases);
  }
  const fresh=selected?test(selected,'repeat'):null;
  return {id,frozen,checked,fresh,confirmed:fresh?.pass??false,releases};
}
