import {board,trial,stage,draw} from './twinrig.mjs';
import {stream} from './streams.mjs';
import {calibrate} from './probing.mjs';
import {forecastMotion} from './motion.mjs';
import {shaHex,canonical} from './core.mjs';
import {frameClip} from './twins.mjs';

// Reconstruct the selected case from the frozen inputs, independent of the
// compressed result ledger. The catalogue holds fingerprints and display values.
export function readBlock(e,lab,catalog,table,index){
  if(!Number.isInteger(index)||index<0||index>=table.rows.length||catalog.modelHash!==table.model)
    throw Error('Unknown probe block or different model weights');
  const domain=table.domain;
  const {doc,site}=board(13,28);
  const [near,far]=table.probes,target=table.target;
  const key=draw(domain,index,stage.order),rng=stream(key);
  const order={key,probes:rng()<.5?[near,far]:[far,near],pair:rng()<.5?[doc.startY,target]:[target,doc.startY]};
  const clips=[{},{}],arms=[-1,1];
  const get=(k,phase,y,rep=0)=>{
    const shot=trial(e,lab,{doc,site,domain,index,profile:'C2',sleeve:arms[k]},phase,y,rep,true);
    const {key,control,readout}=shot;
    if(phase!=='baseline')clips[k][y]=frameClip(doc,y,shot);
    return {key,phase,y,rep,readout,ok:control.ok&&[1,2].includes(readout.gate),control};
  };
  const twins=arms.map((_,k)=>{
    const base=Array.from({length:8},(_,i)=>get(k,'baseline',doc.startY,i));
    const shots=order.probes.map(y=>get(k,'probe',y));
    const cal=calibrate(e,doc,base.map(v=>v.readout));
    const forecast=y=>{
      const r=shots.find(t=>t.y===y).readout;
      return forecastMotion(catalog.models.contrast,doc,cal,{target:y,flip:+(r.gate===1),exitY:r.exitY},target);
    };
    return {base,shots,near:forecast(near),far:forecast(far)};
  });
  const tests=arms.map((_,k)=>order.pair.map(y=>get(k,y===target?'outcome':'confirm',y)));
  const outcomes=tests.map((rows,k)=>{
    const passed=twins[k].base.concat(twins[k].shots,rows).every(t=>t.ok);
    const source=rows.find(r=>r.y===doc.startY).readout.gate,edit=rows.find(r=>r.y===target).readout.gate;
    const a=twins[k].near.p,b=twins[k].far.p;
    const flip=passed&&source===2&&edit===1,miss=flip&&b<=.1;
    return {source,edit,valid:passed,near:a,far:b,flip,miss,rescued:miss&&a>=.90};
  });
  const expected=table.rows[index].outcomes;
  if(!outcomes.every((r,k)=>r.valid&&Math.abs(expected[k][0]-r.near)<1e-8&&
    Math.abs(expected[k][1]-r.far)<1e-8&&expected[k][2]===r.source&&expected[k][3]===r.edit&&
    expected[k][4]===+r.rescued))throw Error('The reconstructed block differs from the published results');
  return {clips,doc,record:[{index,order,twins},{index,tests,outcomes}]};
}
export async function verifiedBlock(app,index){
  const {e,lab,twins,choice}=app;
  const data=readBlock(e,lab,twins,choice,index);
  const bytes=new TextEncoder().encode(JSON.stringify(data.record));
  const hash=await shaHex(bytes);
  if(choice.rows[index].id!==hash)throw Error('Release or forecast fingerprint changed');
  return data;
}

export function blockRecord(table,index,record){
  return {format:'reshoot-choice-block/1',source:'simulation',study:table.summary.lock,block:index+1,
    digest:table.rows[index].id,records:record};
}
export async function verifyBlockFile(app,obj){
  const i=obj?.block-1;
  if(!Number.isInteger(i)||i<0||i>=app.choice.rows.length)throw Error('Invalid block number');
  const data=await verifiedBlock(app,i);
  if(canonical(blockRecord(app.choice,i,data.record))!==canonical(obj))
    throw Error('Block differs from the recorded releases or forecasts.');
  return i;
}
