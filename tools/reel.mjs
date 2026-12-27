import {defaultEdit as d,rigs,mix} from '../studio/core.mjs';
import {showcase} from '../studio/apparatus.mjs';
import {engine,json,sha} from '../benchmark/io.mjs';
import {grid} from '../studio/search.mjs';
import {capture,confirmEdit,searchEdit,verifyTake,samplesCSV} from '../studio/experiment.mjs';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';

const dir=process.argv[2]??'build/reel';
mkdirSync(dir,{recursive:true});
const e=engine(),r=rigs.A;
const hashes={engine:sha(readFileSync('studio/engine.wasm')),reference:sha(readFileSync('studio/reference.json'))};
const records=new Map();
const persist=async rec=>{
  if(records.has(rec.id))throw Error('Reused lock');
  writeFileSync(join(dir,'locks.jsonl'),JSON.stringify(rec)+'\n',{flag:records.size?'a':'wx'});
  records.set(rec.id,rec);
};
const namespace='reel/1';
const searched=await searchEdit(e,d,r,showcase,namespace,hashes,persist);
json(join(dir,'search.json'),searched);
assert.ok(searched.candidate, searched.reject);
console.log('Screened',searched.candidate,searched.stats);
const span=Math.abs(searched.candidate-d.startY);
const candidates=grid(e,d,r,span).sort((a,b)=>Math.abs(a.delta)-Math.abs(b.delta)||a.delta-b.delta);
const audit=[];
for(const c of candidates) {
  const trial=await confirmEdit(e,{...d,targetY:c.targetY},r,showcase,'audit/'+c.targetY,hashes,persist);
  audit.push(trial);
}
json(join(dir,'grid.json'),audit);
const tests=audit.map(t=>({mm:t.frozen.doc.targetY-d.startY,forward:t.forward,n:t.n,passed:t.confirmed}));
console.table(tests);
const first=audit.find(t=>t.confirmed);
assert.ok(first);
const doc=first.frozen.doc;
const fresh={};
for(const rig of [rigs.A,rigs.B]) {
  const result=await confirmEdit(e,doc,rig,showcase,'reproduction/'+rig.id,hashes,persist);
  json(join(dir,'repeat-'+rig.id+'.json'),result);
  console.log('Fresh',rig.id,result.forward,result.p,result.confirmed);
  const {id,forward,n,p,confirmed}=result;
  fresh[rig.id]={id,forward,n,p,confirmed};
}
// The original minimum did not reproduce on the second build. A
// follow-up ladder is explicitly separate. Evaluate every eligible
// setting within 3 mm on both rigs, then retest the shortest common pass.
const ladder=[];
for(const c of grid(e,d,r,3).sort((a,b)=>Math.abs(a.delta)-Math.abs(b.delta)||a.delta-b.delta)){
  const trials={};
  for(const rig of [rigs.A,rigs.B]){
    trials[rig.id]=await confirmEdit(e,{...d,targetY:c.targetY},rig,showcase,
      'portable/grid/'+c.targetY+'/'+rig.id,hashes,persist);
  }
  ladder.push({delta:c.delta,trials});
}
json(join(dir,'portable-grid.json'),ladder);
const portableTests=ladder.map(x=>({mm:x.delta,A:x.trials.A.forward,B:x.trials.B.forward}));
console.table(portableTests);
const common=ladder.find(t=>t.trials.A.confirmed&&t.trials.B.confirmed);
assert.ok(common);
const shared=common.trials.A.frozen.doc;
const portableRepeats={};
for(const rig of [rigs.A,rigs.B]){
  const trial=await confirmEdit(e,shared,rig,showcase,'portable/replicate/'+rig.id,hashes,persist);
  json(join(dir,'portable-'+rig.id+'.json'),trial);
  const {forward,n,p,id,confirmed}=trial;
  portableRepeats[rig.id]={forward,n,p,id,confirmed};
}
console.log('Portable',shared.targetY,portableRepeats);
json(join(dir,'portable.json'),shared);
const shots={};
for(const name of ['source','rerun']){
  const edit=name==='source'?{...doc,targetY:d.startY}:doc;
  const take=await capture(e,edit,r,showcase,mix('camera',name),hashes,persist);
  const {receipt,receiptHash}=take;
  const portable={receipt,receiptHash};
  await verifyTake(e,portable,hashes);
  json(join(dir,name+'.take.json'),portable);
  writeFileSync(join(dir,name+'.csv'),samplesCSV(e,take),{flag:'wx'});
  console.log(name,receipt.readout,receipt.id);
  shots[name]=portable;
}
json(join(dir,'experiment.json'),doc);
json(join(dir,'reel.json'),{doc,proposal:searched.candidate,stats:searched.stats,tests,fresh,shared,portableTests,portableRepeats,shots});
