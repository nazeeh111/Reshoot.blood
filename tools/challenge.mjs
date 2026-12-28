// Data-only exchange. Never run submitted code. All records are simulations.
import {mkdirSync,readFileSync,writeFileSync,statSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {randomBytes} from 'node:crypto';
import {apparatus} from '../frontier/host.mjs';
import {readJSON,sha} from '../benchmark/io.mjs';
import {digest,canonical,mean,round} from '../studio/core.mjs';
import {openTwins,twinPolicies} from '../studio/twins.mjs';
import {forecastMotion} from '../studio/motion.mjs';
import {flip} from '../studio/probing.mjs';

const [action,dir,option]=process.argv.slice(2);
if(!action||action==='--help'){
  console.log('node tools/challenge.mjs prepare NEW_DIR [COUNT]\n'+
    'node tools/challenge.mjs choose DIR [contrast|random|uncertainty|disagreement|drift|median|repeat]\n'+
    'node tools/challenge.mjs probe DIR\nnode tools/challenge.mjs predict DIR [contrast|repeat]\n'+
    'node tools/challenge.mjs score DIR\nnode tools/challenge.mjs verify DIR\n'+
    'The choose and predict commands are optional examples. Replace their JSON outputs with your own before the next stage.');
  process.exit(0);
}
function check(value,msg){if(!value)throw Error(msg)}
check(dir&&['prepare','choose','probe','predict','score','verify'].includes(action),'See --help for the challenge stages');
const {e,lab}=apparatus();
const catalog=readJSON('studio/data/twins.json');
const modelBytes=readFileSync('frontier/results/models.json');
check(sha(modelBytes)===catalog.modelHash,'Wrong models');
const models=JSON.parse(modelBytes);
for(const m of ['contrast','repeat'])check(canonical(models[m])===canonical(catalog.models[m]),'Edited browser model');
const file=name=>join(dir,name+'.json');
function load(name){
  check(statSync(file(name)).isFile()&&statSync(file(name)).size<=24e6,'Bad file size');
  return readJSON(file(name));
}
function save(name,obj){
  writeFileSync(file(name),JSON.stringify(obj)+'\n',{flag:'wx',flush:true});
  check(canonical(load(name))===canonical(obj),'File readback mismatch');
}
function bind(name,body){return digest({stage:name,body})}
async function seal(name,body){
  const rec={id:await bind(name,body),body};
  if(action==='verify'||existsSync(file(name))){
    check(canonical(rec)===canonical(load(name)),'Commitment mismatch in '+name);
  }else save(name,rec);
  return rec.id;
}
const alias=()=>randomBytes(10).toString('hex');
if(action==='prepare'){
  const count=Number(option??catalog.count);
  check(Number.isInteger(count)&&count>0&&count<=catalog.count,'Pick 1 to '+catalog.count+' layouts');
  mkdirSync(dir,{recursive:false});
  save('key',{study:catalog.lock,rows:Array.from({length:count},(_,i)=>({id:alias(),index:i,slots:[alias(),alias()]}))});
}
const key=load('key');
check(key.study===catalog.lock&&Array.isArray(key.rows)&&key.rows.length>=1&&key.rows.length<=catalog.count,'Study key mismatch');
const ids=new Set();
for(const [i,x] of key.rows.entries()){
  check(x.index===i&&x.slots?.length===2,'Missing layout');
  for(const name of [x.id,...x.slots]){
    check(typeof name==='string'&&/^[0-9a-f]{20}$/.test(name)&&!ids.has(name),'Duplicate or malformed alias');ids.add(name);
  }
}
const scenes=key.rows.map(r=>openTwins(e,lab,catalog,r.index));
const deck={format:'reshoot-queries/1',study:key.study,source:'simulation',rows:scenes.map((t,i)=>({
  id:key.rows[i].id,geometry:t.doc,controls:t.controls,sourceGate:t.menu.predicted,
  allowed:[...t.probes,t.doc.startY],targets:t.targets,
  original:[...t.menu.probes,...t.menu.targets].map(c=>[c.targetY,c.confidence])
}))};
const deckId=await bind('questions',deck);
if(action==='prepare'){
  save('questions',deck);console.log('Send questions.json only. '+scenes.length+' layouts · '+deckId);process.exit(0);
}
check(canonical(deck)===canonical(load('questions')),'Questions were edited');
if(action==='choose'){
  const policy=option??'contrast';
  check(Object.hasOwn(twinPolicies,policy),'Unknown probe selection');
  save('requests',Object.fromEntries(scenes.map((t,i)=>[key.rows[i].id,t.options[policy]])));
  console.log('Example request saved for '+twinPolicies[policy]);process.exit(0);
}
const requests=load('requests');
check(requests&&Object.keys(requests).length===scenes.length,'Require exactly one diagnostic per layout');
deck.rows.forEach(row=>check(row.allowed.includes(requests[row.id]),'Off-menu diagnostic'));
if(action!=='probe')check(existsSync(file('probe-lock'))&&existsSync(file('readings')),'Run the probe stage first');
const lock=await seal('probe-lock',{study:key.study,key:await digest(key),deckId,requests});
const readings=[];
for(const [i,t] of scenes.entries()){
  const {id,slots}=key.rows[i];
  const shots=t.pair('probe',requests[id],0);
  slots.forEach((label,k)=>{
    const shot=shots[k];
    check(shot.control.ok,'Simulation controller halted');
    readings.push({id:label,layout:id,target:requests[id],readout:shot.readout});
  });
}
readings.sort((a,b)=>a.id<b.id?-1:1);
const response={format:'reshoot-observations/1',lock,rows:readings};
if(action==='probe'){
  if(!existsSync(file('readings')))save('readings',response);
  check(canonical(response)===canonical(load('readings')),'Existing probe output differs');
  console.log('Send readings.json. '+readings.length+' diagnostic readings · '+lock);process.exit(0);
}
check(canonical(response)===canonical(load('readings')),'Readings were edited');
if(action==='predict'){
  const m=option??'contrast';check(['contrast','repeat'].includes(m),'Choose contrast or repeat');
  const answer={};
  for(const item of readings){
    const i=deck.rows.findIndex(x=>x.id===item.layout),t=scenes[i];
    const probe=m==='repeat'?null:{target:item.target,exitY:item.readout.exitY,flip:flip(item.readout,t.menu.predicted)};
    answer[item.id]=t.targets.map(y=>forecastMotion(models[m],t.doc,t.cal,probe,y).p);
  }
  save('predictions',answer);console.log('Predicted flip probabilities for '+readings.length+' observations');process.exit(0);
}
const predictions=load('predictions');
check(predictions&&Object.keys(predictions).length===readings.length,'Incomplete submissions');
for(const item of readings){
  const p=predictions[item.id],d=deck.rows.find(x=>x.id===item.layout);
  check(Array.isArray(p)&&p.length===d.targets.length&&p.every(v=>Number.isFinite(v)&&v>=0&&v<=1),
    'Expected a probability for each held-out target, in order');
}
// The scored draws cannot be observed until both worlds and every target
// are committed. Verification regenerates data with no writes.
const id=await seal('forecast-lock',{lock,readings:await digest(response),predictions});
let charged=0;
const layouts=scenes.map((t,i)=>{
  const {slots}=key.rows[i],loss=[],correct=[],answers=[];
  for(const [j,y] of t.targets.entries()){
    for(let rep=0;rep<3;rep++){
      const shots=t.pair('outcome',y,rep);
      shots.forEach((a,k)=>{
        check(a.control.ok,'Incomplete scored trial');
        const p=predictions[slots[k]][j],label=flip(a.readout,t.menu.predicted);
        loss.push((p-label)**2);correct.push(+((p>=.5)===!!label));
        answers.push([slots[k],y,rep,a.key,a.readout.gate,a.readout.exitY]);
      });
    }
  }
  charged+=18+answers.length;
  return {layout:key.rows[i].id,brier:mean(loss),accuracy:mean(correct),answers};
});
const result={id,study:key.study,source:'simulation',charged,layouts,
  brier:round(mean(layouts.map(x=>x.brier)),7),accuracy:round(mean(layouts.map(x=>x.accuracy)),7)};
if(action==='score'&&!existsSync(file('scores')))save('scores',result);
check(canonical(load('scores'))===canonical(result),'Scored outcome mismatch');
console.log(JSON.stringify({id,verified:true,brier:result.brier,accuracy:result.accuracy,charged}));
