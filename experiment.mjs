import { estimate,grid,rank,orderPairs,verdict,baselineN,nextProbe,reliable } from './search.mjs';
import {acquire} from './apparatus.mjs';
import {permute} from './surface.mjs';
import {resample,stream} from './streams.mjs';

const sampler=blocks=>blocks?{sampling:'splitmix-blocks/1'}:{};
const observation=(blocks,...args)=>(blocks?resample:acquire)(...args);
import {mix,round,vector,rigs,digest,validate} from './core.mjs';

export function modelLock(e,doc,rig,hashes) {
  const {plan,models,predicted,eligible}=e.pair(doc,rig);
  return {format:'reshoot-lock/1',source:'simulation',hashes,doc,rig:rig.id,axis:rig.axis,
    plan,predicted,eligible,models};
}
export function linkClock(e,doc,rig,obs,control) {
  const flash=control.events.filter(ev=>ev.type==='flash').map(ev=>ev.ms*1000);
  const [ca,cb,pa,pb]=rig.clock;
  const cameraPulse=ms=>Math.round(pa+(ms-ca)*(pb-pa)/(cb-ca));
  const anchors=flash.map(t=>[t,cameraPulse(t)]);
  function stamp(type,ms,delay=0){
    const controllerUs=ms*1000+delay;
    const cameraUs=anchors.length===2?e.api.rs_align(controllerUs,delay,
      flash[0],flash[1],anchors[0][1],anchors[1][1]):-1;
    const relativeUs=cameraUs<0?-1:cameraUs-cameraPulse(0);
    return {type,controllerUs,delay,cameraUs,relativeUs,frame:e.api.rs_frame(relativeUs,doc.fps)};
  }
  const events=control.events.map(c=>stamp(c.type,c.ms));
  if(obs.entry)events.push(stamp('entry',obs.entry,rig.delay));
  events.push(stamp('approach',obs.approachMs));
  if(obs.contact)events.push(stamp('contact',obs.contact));
  if(obs.choice)events.push(stamp(obs.choice===1?'A':'B',obs.gate,rig.delay));
  return {anchors,events:events.sort((a,b)=>a.controllerUs-b.controllerUs)};
}

// Every sink must finish persisting the lock before the first outcome.
// A receipt is a reproducible record, never an authorization for motion.
export async function capture(e,doc,rig,site,seed,hashes,persist,blocks=false) {
  const frozen=JSON.parse(JSON.stringify({...modelLock(e,doc,rig,hashes),seed,site,...sampler(blocks)}));
  const id=await digest(frozen);
  await persist({id,frozen:structuredClone(frozen)});
  const shot=observation(blocks,e,frozen.doc,rig,frozen.site,seed,true);
  const clock=linkClock(e,frozen.doc,rig,shot.obs,shot.control);
  const {trace,...values}=shot.obs;
  const receipt={id,frozen,readout:shot.readout,clock,control:shot.control,values};
  return {receipt,trace,receiptHash:await digest(receipt)};
}

export async function verifyTake(e,entry,hashes) {
  const {receipt,receiptHash}=entry;
  if(!receipt?.frozen||receipt.frozen.source!=='simulation')throw Error('Expected a simulation take');
  const {rig,doc,site,seed}=receipt.frozen;
  validate(doc);
  if(!Object.hasOwn(rigs,rig)||!site||!Number.isFinite(site.bank)||Math.abs(site.bank)>45||
    !Number.isFinite(site.kick)||Math.abs(site.kick)>10||!Number.isSafeInteger(seed)||seed<0||seed>4294967295)throw Error('Invalid take parameters');
  if(await digest(receipt)!==receiptHash)throw Error('Take digest does not match');
  const rebuilt=await capture(e,doc,rigs[rig],site,seed,hashes,async({id})=>{
    if(id!==receipt.id)throw Error('Prediction or engine mismatch');
  },receipt.frozen.sampling==='splitmix-blocks/1');
  if(rebuilt.receiptHash!==receiptHash)throw Error('Replay did not match the recorded outcome');
  return rebuilt;
}

export async function confirmEdit(e,d,rig,site,namespace,hashes,persist,notify=()=>{},blocks=false) {
  const before=modelLock(e,d,rig,hashes);
  if(!before.eligible)throw Error('This edit does not meet joint confidence');
  const root=mix(namespace,'confirm');
  const coin=stream(permute(root),2);
  const order=blocks?Array.from({length:20},()=>coin()<.5?[0,1]:[1,0]):orderPairs(mix(namespace,'order'));
  const frozen={...before,order,namespace,site,...sampler(blocks)};
  const id=await digest(frozen);
  await persist({id,frozen:structuredClone(frozen)});
  const pairs=[],raw=[];
  for(const [i,arms] of order.entries()){
    const results=[];
    for(const arm of arms){
      const key=blocks?permute(root^(i*2+arm+1)):mix(namespace,'fresh',i,arm);
      const targetY=arm?d.targetY:d.startY;
      const {readout}=observation(blocks,e,{...d,targetY},rig,site,key);
      results[arm]=readout.gate;
      raw.push({pair:i,arm,key,readout});
    }
    pairs.push(results);
    await notify(i+1);
  }
  return {id,frozen,raw,pairs,...verdict(pairs,before.predicted)};
}

export async function searchEdit(e,doc,rig,site,namespace,hashes,persist,blocks=false){
  const pool=grid(e,doc,rig);
  if(!pool.length)throw Error('No reachable edit meets joint confidence');
  const before={...modelLock(e,{...doc,targetY:doc.startY},rig,hashes),namespace,site,...sampler(blocks),
    grid:pool.map(c=>({targetY:c.targetY,confidence:c.confidence}))};
  const id=await digest(before);
  await persist({id,frozen:structuredClone(before)});
  const raw=[];
  const take=(targetY,stage,i)=>{
    const key=blocks?permute(mix(namespace,'discovery')^raw.length):mix(namespace,stage,i,targetY);
    const {readout}=observation(blocks,e,{...doc,targetY},rig,site,key);
    raw.push({key,stage,targetY,readout});
    return readout;
  };
  const controls=Array.from({length:baselineN},(_,j)=>take(doc.startY,'control',j));
  const stats=estimate(e,doc,controls),predicted=before.predicted;
  const probes=[];
  const result={id,frozen:before,stats,raw,probes};
  if(!controls.every(x=>x.gate===predicted)||!reliable(controls,doc.splitY)){
    return {...result,reject:'The source gate did not repeat reliably'};
  }
  const ranked=rank(e,doc,pool,stats,'drift',mix(namespace,'ranking'));
  for(let j=0;j<4;j++){
    const c=nextProbe(ranked,probes,'drift');
    if(!c)break;
    const probe=take(c.targetY,'probe',j);
    probes.push({...c,flip:probe.gate===3-predicted,probe});
  }
  for(const c of [...probes].filter(p=>p.flip).sort((a,b)=>Math.abs(a.delta)-Math.abs(b.delta))){
    const a=take(c.targetY,'screen',0),b=take(c.targetY,'screen',1);
    if([a,b].every(x=>x.gate===3-predicted)&&reliable([c.probe,a,b],doc.splitY)){
      return {...result,candidate:c.targetY};
    }
  }
  return {...result,reject:'No repeatable candidate passed screening'};
}

export function samplesCSV(e,take){
  const {doc,plan}=take.receipt.frozen;
  const models=[0,1].map(i=>e.forecast(vector(doc,plan.realizedY),i,true));
  const rows=['time_ms,frame,x_mm,y_mm,impulse_x_mm,impulse_y_mm,transfer_x_mm,transfer_y_mm'];
  for(let ms=0;ms<=doc.durationMs;ms++){
    const row=[ms,Math.min(plan.frames-1,e.api.rs_frame(ms*1000,doc.fps))];
    for(const t of [take.trace,...models.map(m=>m.trace)])row.push(round(t[2*ms],6),round(t[2*ms+1],6));
    rows.push(row.join(','));
  }
  return rows.join('\n')+'\n';
}

// The source receipt can itself be a prior rerun. It must match the
// starting position and geometry of the current take, independently
// of which source frame was selected for the next edit.
export async function verifyRecording(engine,entry,hashes) {
  const take=await verifyTake(engine,entry,hashes);
  const source=entry.source===undefined?null:await verifyTake(engine,entry.source,hashes);
  if(source){
    const f=source.receipt.frozen;
    const {doc,rig,site}=take.receipt.frozen;
    if(!source.receipt.control.ok||f.rig!==rig||f.doc.targetY!==doc.startY||
      f.site.bank!==site.bank||f.site.kick!==site.kick||
      ['postX','chuteY','splitY','acceleration','releaseMs','fps','durationMs'].some(k=>f.doc[k]!==doc[k])){
      throw Error('The attached source belongs to a different layout, calibration or starting position.');
    }
  }
  return {take,source};
}
