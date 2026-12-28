#!/usr/bin/env node
import {readFileSync,existsSync,statSync,writeFileSync,openSync,fsyncSync,closeSync,mkdirSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomBytes} from 'node:crypto';
import {parseArgs} from 'node:util';
import {rigs,validate,labels,Engine,shaHex,digest,canonical} from '../studio/core.mjs';
import {minimum} from '../studio/minimum.mjs';
import {showcase} from '../studio/apparatus.mjs';
import {confirmEdit,searchEdit,verifyTake,verifyRecording,capture,samplesCSV,modelLock} from '../studio/experiment.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const usage=`Reshoot.blood 0.2.0   •   simulation
Usage   node tools/reshoot.mjs COMMAND [FILE] [--rig A|B] [--out DIR] [--seed UINT32]

  doctor     Verify the installed Blood module and recorded take
  plan       Print a portable edit compiled against a rig calibration
  run        Lock both forecasts and capture a single release
  discover   Estimate drift from controls and screen a small reversal
  minimum    Check shorter eligible edits and repeat on both builds
  confirm    Run twenty fresh randomized source and edit pairs
  verify     Recompute a take and match its forecast and sensor receipts

FILE defaults to experiments/grazing-contact/experiment.json.
Verify accepts a *.take.json file. A fresh output folder is required for
each acquisition. Omit --seed for a new random stream. No device is opened.`;

function json(file){
  if(!statSync(file).isFile()||statSync(file).size>1024*1024)throw Error('Expected a regular JSON file smaller than 1 MiB');
  return JSON.parse(readFileSync(file,'utf8'));
}
function save(path,data){
  const fd=openSync(path,'wx');
  try{
    const value=typeof data==='string'?data:JSON.stringify(data,null,2)+'\n';
    writeFileSync(fd,value);fsyncSync(fd);
  }finally{closeSync(fd)}
}
const print=v=>console.log(JSON.stringify(v,null,2));
async function main(){
  const {values,positionals}=parseArgs({allowPositionals:true,options:{
    rig:{type:'string',default:'A'},seed:{type:'string'},out:{type:'string'},help:{type:'boolean',short:'h'}
  }});
  const [command,file]=positionals;
  if(values.help||!command){console.log(usage);return}
  if(!['doctor','plan','run','discover','minimum','confirm','verify'].includes(command)||positionals.length>2)throw Error(usage);
  if(!Object.hasOwn(rigs,values.rig))throw Error('Choose simulated rig A or B');
  if(values.seed!==undefined&&(!/^[0-9]+$/.test(values.seed)||Number(values.seed)>4294967295))throw Error('Invalid seed');
  const rig=rigs[values.rig],seed=values.seed===undefined?randomBytes(4).readUInt32LE():Number(values.seed);
  const wasm=readFileSync(join(root,'studio/engine.wasm')),ref=readFileSync(join(root,'studio/reference.json'));
  const engine=new Engine(wasm,JSON.parse(ref).table);
  const hashes={engine:await shaHex(wasm),reference:await shaHex(ref)};
  const example=join(root,'experiments/grazing-contact');
  if(command==='doctor'||command==='verify'){
    if(command==='verify'&&!file)throw Error('Supply a take file');
    const obj=json(command==='doctor'?join(example,'rerun.take.json'):file);
    const {take:{receipt,receiptHash},source}=await verifyRecording(engine,obj,hashes);
    print({verified:true,hashes,priorTake:source?.receiptHash,source:receipt.frozen.source,rig:receipt.frozen.rig,
      lock:receipt.id,take:receiptHash,gate:labels[receipt.readout.gate],controllerComplete:receipt.control.ok});
    return;
  }
  const doc=validate(json(file??join(example,'experiment.json')));
  const lock=modelLock(engine,doc,rig,hashes);
  if(command==='plan'){print(lock);return}
  if(command==='confirm'&&(!lock.eligible||doc.startY===doc.targetY))throw Error('A nonzero edit with confident agreement is required.');
  const out=resolve(values.out??('build/'+command+'-'+rig.id+'-'+seed));
  if(existsSync(out)){
    const captureName=join(out,'record.take.json');
    if(existsSync(captureName)){
      const prev=await verifyTake(engine,json(captureName),hashes);
      const stored=prev.receipt.frozen;
      if(command==='run'&&canonical(stored.doc)===canonical(doc)&&stored.rig===rig.id&&stored.seed===seed){
        const samples=join(out,'samples.csv');
        if(!existsSync(samples))save(samples,samplesCSV(engine,prev));
        if(readFileSync(samples,'utf8')!==samplesCSV(engine,prev))throw Error('Existing samples differ. No files overwritten.');
        print({reused:true,lock:prev.receipt.id,gate:labels[prev.receipt.readout.gate],out});return;
      }
    }
    throw Error('Output exists. Inspect its lock and result or use a new directory. No release repeated.');
  }
  mkdirSync(out,{recursive:true});
  const persist=async row=>{
    save(join(out,'lock.json'),row);
    const check=json(join(out,'lock.json'));
    if(row.id!==check.id||await digest(check.frozen)!==row.id)throw Error('Prediction lock did not persist');
  };
  if(command==='run'){
    const result=await capture(engine,doc,rig,showcase,seed,hashes,persist,true);
    const {receipt,receiptHash}=result;
    save(join(out,'record.take.json'),{receipt,receiptHash});
    save(join(out,'samples.csv'),samplesCSV(engine,result));
    await verifyTake(engine,json(join(out,'record.take.json')),hashes);
    print({source:'simulation',out,seed,lock:receipt.id,predicted:lock.models.map(m=>labels[m.edit.choice]),
      observed:labels[receipt.readout.gate],complete:receipt.control.ok});
    if(!receipt.control.ok)process.exitCode=2;
  }else if(command==='minimum'){
    const result=await minimum(engine,doc,showcase,'cli/minimum/'+seed,hashes,persist);
    save(join(out,'result.json'),result);
    if(result.confirmed)save(join(out,'experiment.json'),{...doc,targetY:result.fresh.targetY});
    print({source:'simulation',out,seed,lock:result.id,settings:result.checked.length,
      releases:result.releases,deltaMM:result.fresh?.delta,
      repeats:result.fresh?.trials.map(t=>[t.rig,t.forward]),confirmed:result.confirmed});
  }else{
    const args=[engine,doc,rig,showcase,'cli/'+command+'/'+seed,hashes,persist];
    const result=command==='discover'?await searchEdit(...args,true):await confirmEdit(...args,undefined,true);
    save(join(out,'result.json'),result);
    if(result.candidate!==undefined)save(join(out,'experiment.json'),{...doc,targetY:result.candidate});
    print({source:'simulation',out,seed,lock:result.id,releases:result.raw.length,
      candidate:result.candidate,reason:result.reject,forward:result.forward,n:result.n,p:result.p,confirmed:result.confirmed});
  }
}
main().catch(e=>{console.error('Reshoot · '+e.message);process.exitCode=1});
