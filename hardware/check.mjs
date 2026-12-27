#!/usr/bin/env node
// Rehearse the port with a recorded synthetic take or a JSON-lines trace.
import {engine,readJSON} from '../benchmark/io.mjs';
import {Port} from './port.mjs';
import {createReadStream} from 'node:fs';
import {createInterface} from 'node:readline';
const [profile='hardware/calibration.json',file='experiments/grazing-contact/rerun.take.json',trace]=process.argv.slice(2);
const {receipt}=readJSON(file);
const calibration=readJSON(profile);
const frames=trace?createInterface({input:createReadStream(trace),crlfDelay:Infinity}):null;
const iterator=frames?.[Symbol.asyncIterator]();
const feedback=trace?JSON.parse((await iterator.next()).value):{home:true,guard:true,camera:true,manualArm:true};
const port=new Port(engine(),receipt.frozen.doc,calibration,feedback);
const p=port.plan;
console.log(JSON.stringify({mode:trace?'trace replay':'simulated feedback',drive:false,plan:p,
  pitch:port.profile.pitch,axisResidual:port.profile.axisError,projectionResidual:port.profile.cameraError}));
let choice=0;
function send(inputs){
  const status=port.receive(inputs);
  if(status.commands.length||status.choice!==choice)console.log(JSON.stringify(status));
  if(status.fault)throw Error(status.fault);
  choice=status.choice;
}
if(!trace){
  const v=receipt.values;
  for(let ms=0;ms<=p.stopMs;ms++){
    const q=Math.min(1,Math.max(0,(ms-40)/p.slewMs));
    send([ms,Math.round(p.startSteps+q*(p.targetSteps-p.startSteps)),1,1,+(ms===v.entry),
      +(ms===v.gate&&v.choice===1),+(ms===v.gate&&v.choice===2),0]);
  }
}else{
  while(true){
    const row=await iterator.next();if(row.done)break;
    send(JSON.parse(row.value));
  }
}
if(!port.closed||!choice)throw Error('Truncated trace. Halt before resetting.');
