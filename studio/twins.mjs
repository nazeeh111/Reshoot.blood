// Public replay of the held-out C2 experiment. A forecast consumer gets
// a fresh geometry object and measured history, never a latent sleeve code.
import {digest,canonical,round} from './core.mjs';
import {board,axis,stage,draw,trial} from './twinrig.mjs';
import {design,calibrate,choose,gain,flip} from './probing.mjs';
import {stream} from './streams.mjs';
import {forecastMotion,track} from './motion.mjs';
const check=(v,msg)=>{if(!v)throw Error(msg)};
export const twinPolicies={contrast:'Contrast probe',median:'Binary information gain',
  random:'Random',uncertainty:'Uncertainty',disagreement:'Disagreement',drift:'Drift bracket score',repeat:'Another control'};
export const targetGate=(predicted,p)=>p>=.5?3-predicted:predicted;
export function frameClip(doc,target,shot){
  return {trace:shot.obs.trace,receipt:{values:shot.obs,readout:shot.readout,control:shot.control,
    frozen:{doc:{...doc,targetY:target},plan:shot.plan}}};
}
const compact=(doc,shot)=>({key:shot.key,readout:shot.readout,path:track(doc,shot.obs.trace)});
export function openTwins(e,lab,catalog,index=28) {
  check(Number.isInteger(index)&&index>=0&&index<catalog.count,'Unknown twin layout');
  const domain=catalog.domain,{doc,site}=board(domain,index);
  const menu=design(e,doc,axis('C2'));
  const worlds=[-1,1].map(sleeve=>({doc,site,domain,index,profile:'C2',sleeve}));
  const pair=(phase,y,j)=>worlds.map(w=>trial(e,lab,w,phase,y,j,true));
  const base=pair('baseline',doc.startY,0);
  const controls=Array.from({length:8},(_,k)=>trial(e,lab,worlds[0],'baseline',doc.startY,k).readout);
  const cal=calibrate(e,doc,controls);
  const targets=menu.targets.map(t=>t.targetY),probes=menu.probes.map(t=>t.targetY);
  const uniform=stream(draw(domain,index,stage.design))();
  const options=Object.fromEntries(Object.keys(twinPolicies).map(m=>[m,choose(e,doc,menu,cal,m,uniform)]));
  const gains=probes.map(t=>gain(doc,cal,t,menu.targets));
  const entry=catalog.entries[index];
  check(entry.index===index&&entry.sourceKey===base[0].key&&entry.query===options.contrast&&
    entry.sourceY===base[0].readout.exitY&&entry.targets.every((t,j)=>t===targets[j])&&
    targets.length===entry.targets.length,'Archived controls do not match the laboratory');
  check(base.every(r=>r.control.ok)&&base[0].obs.trace.every((v,k)=>v===base[1].obs.trace[k]),'Unexpected difference in the source frames');
  return {doc,index,menu,controls,cal,targets,probes,options,gains,entry,pair,
    source:base.map(s=>frameClip(doc,doc.startY,s)),domain,
    stamp:{study:catalog.lock,model:catalog.modelHash,engine:catalog.hashes}};
}
function calls(t,y){
  const c=t.menu.targets.concat(t.menu.probes).find(x=>x.targetY===y);
  return c?.confidence??null;
}
export function noProbe(t,catalog,y){
  return forecastMotion(catalog.models.repeat,t.doc,t.cal,null,y);
}

async function freeze(frozen,sink) {
  const id=await digest(frozen);
  await sink({id,frozen:structuredClone(frozen)});
  return {id,frozen};
}
export async function runProbe(t,catalog,y,sink){
  check(t.probes.includes(y)||y===t.doc.startY,'Unsupported diagnostic command');
  const lock=await freeze({format:'reshoot-probe/1',source:'simulation',index:t.index,doc:t.doc,
    stamp:t.stamp,controls:t.controls,target:y,predicted:t.menu.predicted,forecasts:calls(t,y),
    sourcePredictions:t.targets.map(v=>noProbe(t,catalog,v))},sink);
  const shots=t.pair('probe',y,0);
  check(shots.every(r=>r.control.ok),'A simulated controller halted');
  const records=shots.map(s=>compact(t.doc,s));
  const evidence=records.map(r=>({target:y,flip:flip(r.readout,t.menu.predicted),exitY:r.readout.exitY}));
  const predictions=t.targets.map(target=>evidence.map(input=>forecastMotion(catalog.models.contrast,t.doc,t.cal,input,target)));
  if(y===t.options.contrast){
    for(const [j,p] of predictions.entries()){
      check(p.every((v,k)=>Math.abs(v.p-t.entry.p[j][k])<.0000002),'Fitted probabilities differ from the archived forecasts');
    }
  }
  const receipt={...lock,records,predictions};
  return {receipt,hash:await digest(receipt),clips:shots.map(s=>frameClip(t.doc,y,s))};
}
export async function runTarget(t,probe,y,rep,sink){
  check(t.targets.includes(y)&&Number.isInteger(rep)&&rep>=0&&rep<3,'Choose a scored target and repeat');
  const j=t.targets.indexOf(y),pr=probe?.receipt;
  check(pr?.frozen.index===t.index&&probe.hash===await digest(pr)&&pr.frozen.target!==y,'Probe receipt does not match this test');
  const lock=await freeze({format:'reshoot-twin/1',source:'simulation',index:t.index,doc:t.doc,
    stamp:t.stamp,probe:probe.hash,target:y,rep,predicted:t.menu.predicted,
    original:calls(t,y),predictions:pr.predictions[j]},sink);
  const shots=t.pair('outcome',y,rep);
  check(shots.every(r=>r.control.ok),'A simulated controller halted');
  const records=shots.map(s=>compact(t.doc,s));
  const mse=records.reduce((s,r,i)=>s+(flip(r.readout,t.menu.predicted)-lock.frozen.predictions[i].p)**2,0)/2;
  const data={format:'reshoot-twin-record/1',probe:pr,test:{...lock,records,loss:round(mse,9)}};
  return {record:{...data,receipt:await digest(data)},clips:shots.map(s=>frameClip(t.doc,y,s))};
}
export async function replayTwin(e,lab,catalog,record){
  check(record?.format==='reshoot-twin-record/1'&&record.test?.frozen&&record.probe?.frozen,'Expected a twin record');
  const {target,rep,index}=record.test.frozen;
  const t=openTwins(e,lab,catalog,index),noop=async()=>{};
  const probe=await runProbe(t,catalog,record.probe.frozen.target,noop);
  const result=await runTarget(t,probe,target,rep,noop);
  check(canonical(record)===canonical(result.record),'Record does not match the archived draws, labels or model');
  return {t,probe,result};
}
