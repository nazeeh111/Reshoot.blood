import test from 'node:test';
import assert from 'node:assert/strict';
import {engine,readJSON} from '../benchmark/io.mjs';
import {Port,calibrate,boardXY} from '../hardware/port.mjs';
import {rigs} from '../studio/core.mjs';

const calibration=()=>readJSON('hardware/calibration.json');
const {receipt}=readJSON('experiments/grazing-contact/rerun.take.json');
const doc=receipt.frozen.doc;
const ready={home:true,camera:true,guard:true,manualArm:true};
const port=()=>new Port(engine(),doc,calibration(),ready);
const frame=t=>[t,t<60?3180:3230,1,1,+(t===875),0,+(t===1547),0];
function play(inject=()=>{}){
  const p=port(),events=[];
  for(let ms=0;ms<=2400;ms++){
    const row=frame(ms);
    inject(row);
    const result=p.receive(row);
    for(const cmd of result.commands)events.push([ms,cmd]);
    if(result.fault)return {events,p,result};
  }
  return {events,p};
}

test('early, invalid and conflicting sensor pulses stop the take',()=>{
  const faults=[
    [0,3,0],[300,2,0],[100,4,1],[875,4,0],[1547,5,1],[1547,6,0],
    [480,1,3180],[226,0,100],[77,0,99],[432,7,1],[603,6,1],[44,1,999999],[3,1,NaN]
  ];
  for(const [t,index,val] of faults){
    const {p,events,result}=play(r=>{if(r[0]===t)r[index]=val});
    assert.ok(result?.fault,'fault at '+t);
    assert.equal(events.at(-1)[1],'halt');
    assert.throws(()=>p.receive(frame(0)),/terminal/);
    if(t<=600)assert.equal(events.filter(x=>x[1]==='release').length,0);
  }
});
test('successful take releases once and holds the pin until entry + 10 ms',()=>{
  const {p,events}=play();
  assert.deepEqual(events,[[0,'record'],[40,'move'],[520,'flash'],[600,'release'],[885,'pin-return'],[2280,'flash'],[2400,'stop']]);
  assert.equal(p.closed,true);
  assert.throws(()=>p.receive(frame(0)),/terminal/);
});
test('no arming token can come from a file of geometry alone',()=>{
  for(const key of Object.keys(ready))assert.throws(()=>new Port(engine(),doc,calibration(),{...ready,[key]:false}),/manual arm/);
});
test('axis closure, perspective, and timing are independently checked',()=>{
  const e=engine(),valid=calibrate(e,calibration());
  assert.equal(valid.pitch,40);
  const [x,y]=boardXY(valid.h,789,408);
  assert.ok(Math.abs(x-230)<.001&&Math.abs(y)<.001);
  assert.equal(valid.align(520800),525000);
  for(const change of [
    c=>c.axis.witnesses[0][1]+=10,c=>c.camera.witnesses[0][1]+=16,
    c=>c.camera.marks[0]=c.camera.marks[1],c=>c.camera.pulseUs.reverse(),
    c=>c.camera.sensorDelayUs=99999999999,c=>c.axis.limits=[400,403],
    c=>c.camera.witnesses[0]=c.camera.witnesses[1]
  ]){
    const f=calibration();change(f);
    assert.throws(()=>calibrate(e,f));
  }
});
test('the same portable edit compiles on reversed axes with different pitch',()=>{
  const e=engine(),d=readJSON('experiments/grazing-contact/portable.json');
  const a=e.compile(d,rigs.A),b=e.compile(d,rigs.B);
  assert.equal(a.realizedY,b.realizedY);assert.equal(a.targetSteps-a.startSteps,70);
  assert.equal(b.targetSteps-b.startSteps,-140);
  const mirrored=calibration();
  for(const point of [...mirrored.axis.marks,...mirrored.axis.witnesses])point[1]=9280-2*point[1];
  assert.throws(()=>calibrate(e,mirrored),/drive limits/);
  mirrored.axis.limits=[0,9280];
  assert.equal(calibrate(e,mirrored).pitch,-80);
});
