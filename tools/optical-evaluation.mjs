// Freeze each pixel-only result before opening any simulator label.
// Run in a clean output folder. Negative controls are generated in memory.
import {existsSync,mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {observe} from './observer.mjs';

const hash=file=>createHash('sha256').update(readFileSync(file)).digest('hex');
const root=process.argv[2];
if(!root||existsSync(root))throw Error('Choose a new output folder');
mkdirSync(root);
const save=(name,value)=>writeFileSync(join(root,name+'.json'),JSON.stringify(value)+'\n',{flag:'wx',flush:true});
const read=name=>JSON.parse(readFileSync(join(root,name+'.json')));
const sources=[
  ['source','Grazing contact · Source','grazing-contact',-29],
  ['rerun','Grazing contact · Rerun','grazing-contact',-29],
  ...['source','probe','test'].flatMap(k=>[1,2].map(i=>[k+'-'+i,'Twin '+i+' · '+k,'hidden-contact',-26]))
].map(([name,title,folder,splitY])=>({name,title,splitY,folder,file:'experiments/'+folder+'/'+name+'.mp4'}));
const masks={
  covered:',drawbox=x=875:y=32:w=48:h=455:color=black:t=fill',
  clock:',drawbox=x=40:y=90:w=24:h=32:color=black:t=fill',
  blank:',drawbox=x=0:y=0:w=1052:h=544:color=black:t=fill',
  blocked:',drawbox=x=410:y=0:w=220:h=544:color=black:t=fill'
};
const before={format:'reshoot-optical-test/1',sources,masks,
  inputs:Object.fromEntries(['tools/observer.mjs','tools/optical-evaluation.mjs','studio/reader.wasm','studio/vision.mjs',
    'optics/observe.blood','studio/data/optics.json',...sources.map(s=>s.file)].map(path=>[path,hash(path)]))};
save('lock',before);
for(const s of sources){
  const report=await observe(s.file,s.splitY);
  save(s.name,report);console.log(s.name,report.choice,report.tracked,report.issues);
}
for(const [name,mask] of Object.entries(masks)){
  const report=await observe(sources[1].file,sources[1].splitY,mask);
  save(name,report);console.log(name,report.choice,report.issues);
}
for(const [file,digest] of Object.entries(before.inputs))if(hash(file)!==digest)throw Error('Input changed during analysis');
const json=f=>JSON.parse(readFileSync(f));
const csv=f=>readFileSync(f,'utf8').trim().split(/\r?\n/).slice(1).map(r=>r.split(',').map(Number));
const hidden='experiments/hidden-contact/';
const motion=csv(hidden+'motion.csv'),cameras=json(hidden+'cameras.json');
const mean=x=>x.reduce((s,v)=>s+v,0)/x.length;
const scalar=v=>Math.round(v*10000)/10000;
const clips=[];
const seen=new Set();
for(const [i,item] of sources.entries()){
  const {name,file,folder}=item,isTwin=i>=2;
  const report=read(name);
  const root='experiments/'+folder+'/';
  const truth=isTwin?cameras[i-2].values:json(root+name+'.take.json').receipt.values;
  const samples=isTwin?motion:csv(root+name+'.csv');
  const index=isTwin?1+2*(i-2):2;
  const stamps=isTwin?null:csv(root+name+'.frames.csv');
  const errors=[];
  for(const f of report.frames){
    if(f.x===null||f.y===null)continue;
    const ms=isTwin?Math.round(f.frame*1000/60):stamps[f.frame][2];
    const row=samples[ms];
    errors.push(Math.hypot(row[index]-f.x,row[index+1]-f.y));
  }
  const entry={...item,calibration:i===0,duplicate:seen.has(report.sha256.clip),tracked:errors.length,
    choice:report.choice,recorded:truth.choice,match:truth.choice===report.choice,
    meanError:errors.length?scalar(mean(errors)):null,maxError:errors.length?scalar(Math.max(...errors)):null,
    exitError:report.gate?scalar(Math.abs(report.gate.y-truth.y)):null,
    timingError:report.gate?scalar(Math.abs(report.gate.ms-truth.gate)):null,
    postError:report.settle?scalar(Math.abs(report.settle.y-truth.post)):null,sha:report.sha256.clip};
  seen.add(entry.sha);
  clips.push(entry);
}
const checks=Object.keys(masks).map(name=>{const r=read(name);return {name,choice:r.choice,issues:r.issues}});
const validation=clips.filter(c=>!c.calibration&&!c.duplicate);
const summary={source:'compressed synthetic clips',clips,checks,distinct:seen.size,validation:validation.length,
  correct:validation.filter(c=>c.match).length,frames:validation.reduce((s,c)=>s+c.tracked,0),
  mae:scalar(mean(validation.map(c=>c.meanError))),worst:Math.max(...validation.map(c=>c.maxError)),
  maxTiming:Math.max(...validation.map(c=>c.timingError))};
save('summary',summary);
console.log(summary);
if(checks.some(c=>c.choice!==0)||validation.some(c=>!c.match))process.exitCode=2;
