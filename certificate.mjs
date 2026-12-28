import {rigs,digest,canonical,validate} from './core.mjs';
import {grid,verdict} from './search.mjs';
import {resample,stream} from './streams.mjs';
import {permute} from './surface.mjs';

// A fixed sequence of composite nulls orders the lower endpoint.
// Independent, alpha-spending entrance tests supply the upper endpoint.
// We never assume a monotone gate response or a common threshold by rig.
export const targetRate=.90,sideRisk=.025;
const profiles=[rigs.A,rigs.B];
const crossed=(value,threshold)=>value>=threshold*(1+1e-10);
const settings=['sequence','uniform'];
const starter=()=>Float64Array.from([.40,.15,.18,.17,.10,.08,.10,.17,.25,.40]);
function total(a,k){return a[k]+a[k+1]+a[k+2]+a[k+3]+a[k+4]}
export function eligibleEdits(e,doc) {
  if(Number(doc.startY.toFixed(4))!==doc.startY)
    throw Error('For the audit, enter a source Y with at most four decimal places.');
  const calls=profiles.map(r=>e.pair({...doc,targetY:doc.startY},r));
  if(!calls.every(p=>p.eligible&&p.predicted===calls[0].predicted))return [];
  const [a,b]=profiles.map(r=>grid(e,doc,r));
  const common=[];
  for(const p of a){
    const q=b.find(t=>t.delta===p.delta);
    if(!q||p.predicted!==q.predicted)continue;
    const positions=profiles.map(r=>e.compile({...doc,targetY:p.targetY},r).realizedY);
    common.push({delta:p.delta,target:p.targetY,positions,predicted:p.predicted,
      probabilities:[p.confidence,q.confidence]});
  }
  return common.sort((u,v)=>Math.abs(u.delta)-Math.abs(v.delta)||u.delta-v.delta);
}

// One address per (location, rig, independent block, pair number, arm).
// Permutation makes all addresses distinct within an audit.
export function pairKeys(namespace,index,rig,rep,repeat=false){
  if(![namespace,index,rig,rep].every(Number.isInteger)||namespace<0||namespace>4294967295||
     index<0||index>=96||rig<0||rig>1||rep<0||rep>=2048)throw Error('Invalid pair address');
  const base=(((index*2+rig)*2+Number(repeat))*2048+rep)*4;
  // Reserve disjoint 22-bit address blocks for the planned audits.
  const salt=((namespace%1024)<<22)|(permute(namespace)&0x3fffff);
  const key=i=>permute((base+i)^salt);
  return {order:+(stream(key(2),2)()>=.5),seeds:[key(0),key(1)],orderKey:key(2)};
}
export function sequenceTracker(lab,kind='sequence',n=1) {
  if(!settings.includes(kind)||!Number.isInteger(n)||n<1||n>96)throw Error('Invalid sequence');
  let entrances=0;
  return function next(){
    const arms=profiles.map(rig=>({rig:rig.id,n:0,k:0,forward:0,post:0,clearedAt:0,
      against:starter(),forRate:starter(),history:[]}));
    let threshold=null,entrance=null;
    const lowerLimit=(kind==='uniform'?n:1)/sideRisk;
    let exclusion=1,outcome='open';
    const active=()=>arms.map((s,j)=>s.clearedAt?null:j).filter(x=>x!==null);
    return {
      active,
      counts:j=>arms[j].n,
      state:()=>outcome,
      add(j,forward,record=null){
        const arm=arms[j];
        if(outcome!=='open'||!arm||arm.clearedAt)throw Error('This arm already stopped');
        lab.update(arm.against,forward);
        arm.n++;arm.forward+=+forward;
        exclusion=(total(arms[0].against,0)+total(arms[1].against,0))/2;
        if(threshold!==null){
          lab.update(arm.forRate,forward);
          arm.post++;arm.k+=+forward;
          if(crossed(total(arm.forRate,5),threshold))arm.clearedAt=arm.n;
        }
        if(record)arm.history.push(record);
        if(crossed(exclusion,lowerLimit))outcome='excluded';
        else if(!active().length)outcome='supported';
        // Discard the pilot from entrance evidence. Conditional on reaching
        // this line, all future upper evidence starts again at wealth one.
        else if(threshold===null&&arms.every(r=>r.n>=3)){
          entrance=++entrances;
          threshold=(kind==='uniform'?n:entrance*(entrance+1))/sideRisk;
        }
      },
      read(){
        return {outcome,exclusion,lowerLimit,entrance,threshold,
          arms:arms.map(({against,forRate,...a})=>({...a,below:total(against,0),above:total(forRate,5)}))};
      }
    };
  };
}

export function endpoints(candidates,rows) {
  const first=candidates.find((_,i)=>rows[i]?.outcome!=='excluded');
  const accepted=rows.find(r=>r.outcome==='supported');
  const lower=first?Math.abs(first.delta):null;
  const upper=accepted?Math.abs(accepted.delta):null;
  const status=!first?'none':lower===upper?'minimum':upper===null?'open':'interval';
  return {lower,upper,status,accepted:accepted?.delta??null};
}

export async function certify(e,lab,options,sink,progress=()=>{}) {
  const {namespace,hashes,budget=4800,kind='sequence'}=options;
  const doc=validate(structuredClone(options.doc)),site=structuredClone(options.site);
  if(!Number.isSafeInteger(budget)||budget<100||budget>20000||budget%2||
    !settings.includes(kind)||!Number.isFinite(site?.bank)||!Number.isFinite(site?.kick)
    ||Math.abs(site.bank)>40||Math.abs(site.kick)>12)throw Error('Invalid certificate settings');
  pairKeys(namespace,0,0,0);
  const candidates=eligibleEdits(e,doc);
  if(!candidates.length)throw Error('No eligible changes common to A and B for this source.');
  const frozen=structuredClone({format:'reshoot-bound/1',source:'simulation',kind,namespace,hashes,doc,
    site,budget,risk:2*sideRisk,targetRate,stepMM:.25,cap:1024,profiles:profiles.map(r=>r.id),candidates});
  const id=await digest(frozen);
  await sink({id,frozen:structuredClone(frozen)});
  const newRow=sequenceTracker(lab,kind,candidates.length),rows=[];
  let releases=0,fresh=null;
  function take(index,j,rep,repeat){
    const {order,seeds}=pairKeys(namespace,index,j,rep,repeat);
    const c=candidates[index],samples=[];
    for(const arm of [order,1-order]){
      const {readout:o}=resample(e,{...doc,targetY:arm?c.target:doc.startY},profiles[j],site,seeds[arm]);
      samples[arm]=[seeds[arm],o.gate,o.exitY,o.arrival];
      releases++;
    }
    return {order,samples};
  }
  for(const [index,c] of candidates.entries()){
    const row=newRow();
    while(row.state()==='open'&&releases+2<=budget-80){
      const todo=row.active().filter(j=>row.counts(j)<frozen.cap);
      if(!todo.length)break;
      for(const j of todo){
        if(row.state()!=='open'||releases+2>budget-80)break;
        const shot=take(index,j,row.counts(j),false);
        const [a,b]=shot.samples;
        row.add(j,a[1]===c.predicted&&b[1]===3-c.predicted,shot);
      }
      if(releases%80===0)await progress({index,releases,total:candidates.length,rows,current:row.read()});
    }
    const summary={index,delta:c.delta,...row.read()};
    rows.push(summary);
    await progress({index,releases,total:candidates.length,rows,current:null});
    if(summary.outcome==='supported'){
      fresh=profiles.map((rig,j)=>{
        const pairs=Array.from({length:20},(_,k)=>take(index,j,k,true));
        return {rig:rig.id,pairs,...verdict(pairs.map(p=>p.samples.map(s=>s[1])),c.predicted)};
      });
      break;
    }
    if(releases+2>budget-80)break;
  }
  const result={id,frozen,rows,releases,fresh,...endpoints(candidates,rows)};
  return {...result,receipt:await digest(result)};
}

export async function verifyBound(e,lab,record,hashes) {
  const o=record?.frozen;
  if(!o||o.format!=='reshoot-bound/1'||record.id!==await digest(o)||
    canonical(o.hashes)!==canonical(hashes))throw Error('Audit lock or version does not match');
  const expected=await certify(e,lab,o,async()=>{});
  if(canonical(expected)!==canonical(record))throw Error('Audit differs from the simulated release history');
  return expected;
}
