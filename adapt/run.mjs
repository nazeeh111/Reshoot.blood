// Each stage either writes to a new path or verifies the matching
// commitment before proceeding. The fitting stage never calls a new layout.
// Per-policy information passes through adapt/estimator.mjs.
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {gzipSync,gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {apparatus} from '../frontier/host.mjs';
import {inputs} from '../frontier/run.mjs';
import {publication} from './publication.mjs';
import {verifyControls} from '../frontier/collect.mjs';
import {sha,readJSON,replayFile} from '../benchmark/io.mjs';
import {board,trial,draw,stage,axis} from '../studio/twinrig.mjs';
import {stream} from '../studio/streams.mjs';
import {choose,design,calibrate} from '../studio/probing.mjs';
import {forecastMotion} from '../studio/motion.mjs';
import {confidence} from '../studio/search.mjs';
import {methods,archive,fitArchive} from './training.mjs';
import {inversion,basis,predict,estimatePopulation,fallback} from './estimator.mjs';
import {scoreLayout,compare} from './analysis.mjs';

const oldWeights='frontier/results/models.json';
const files=[...new Set([...inputs,archive,oldWeights,'frontier/results/summary.json',
  'adapt/PLAN.md','adapt/analysis.mjs','adapt/estimator.mjs','adapt/training.mjs','adapt/run.mjs','adapt/publication.mjs'])];
const {e,lab}=apparatus();
const stamp=()=>Object.fromEntries(files.map(p=>[p,sha(readFileSync(p))]));
const encode=o=>JSON.stringify(o)+'\n';
const freeze=o=>({id:sha(encode(o)),frozen:o});
const same=(a,b,msg)=>assert.equal(sha(encode(a)),sha(encode(b)),msg);
const range=n=>Array.from({length:n},(_,i)=>i);
const geometry=d=>[d.postX,d.chuteY,d.startY,d.splitY,d.acceleration].join('/');
const names=['C2','B'];
const installations={C2:3,B:4};
const costs={training:30720,calibration:576,test:14400,deployment:14976};
const calibrationN=64,scoredN=320;

function checkedFile(file,value,write){
  const raw=Buffer.from(encode(value)),compress=file.endsWith('.gz');
  if(write)writeFileSync(file,compress?gzipSync(raw,{level:8}):raw,{flag:'wx',flush:true});
  const saved=readFileSync(file),data=compress?gunzipSync(saved):saved;
  assert.ok(data.equals(raw),'Changed commitment or replay difference at '+file);
  return JSON.parse(data);
}
export function training(){
  const base=readJSON('frontier/results/summary.json');
  const content=stamp();
  assert.equal(content[oldWeights],base.weightsHash);
  assert.deepEqual(base.ledgers.discovery,{"file":"discovery.jsonl.gz","lines":5376,"head":"42c650a5fedba4e82e6a8f51494ae45761e6d64b21e4be258461cfe28e93e414","rawSha256":"4cc1a0563bc93b29749f0e5b4ce9019c30e344ba7b93d60980d16e599ef43ba4"});
  replayFile('frontier/results',base.ledgers.discovery,()=>{});
  const fit=fitArchive(e);
  return freeze({format:'reshoot-shrinkage/1',source:'simulation',inputs:content,
    installations,calibrationN,scoredN,costs,methods,fit});
}

function freshLayouts(){
  const observed=new Set();
  for(const [domain,count] of [[9,256],[13,240],[6,24],[7,24]]){
    for(let i=0;i<count;i++)observed.add(geometry(board(domain,i).doc));
  }
  return range(calibrationN+scoredN).map(i=>{
    const d=board(3,i).doc;
    assert.ok(!observed.has(geometry(d)),'Repeated geometry. Stop before acquiring a new outcome.');
    observed.add(geometry(d));
    return d;
  });
}
function setup(profile,index){
  const {doc,site}=board(3,index);
  const domain=installations[profile];
  const sleeve=profile==='C2'?(stream(draw(domain,index,stage.design,0,2))()<.5?-1:1):0;
  return {profile,index,doc,site,domain,sleeve};
}
function release(w,role,y,j=0){
  const {readout,key,control}=trial(e,lab,w,role,y,j,true);
  assert.ok(control.ok&&[1,2].includes(readout.gate)&&control.choice===readout.gate,'Invalid release. Stop without excluding.');
  return {target:y,key,readout};
}
export function checkCommands(e,doc,profile){
  const rig=axis(profile),menu=design(e,doc,rig);
  const positions=new Set();
  assert.equal(menu.targets.length,12);
  for(const c of menu.targets.concat(menu.probes)){
    const f=e.pair({...doc,targetY:c.targetY},rig);
    assert.equal(f.models.length,2);
    assert.ok(f.models.every(m=>m.base.choice===menu.predicted&&m.edit.choice===menu.predicted&&m.same>=.9));
    same(c.confidence,confidence(f),'Reference probabilities changed');
    assert.ok(f.plan.targetSteps!==f.plan.startSteps&&!positions.has(f.plan.targetSteps));
    positions.add(f.plan.targetSteps);
  }
  return menu;
}
function newBook(){
  const seen=new Set();
  return {size:()=>seen.size,reserve:key=>{
    assert.ok(Number.isInteger(key)&&!seen.has(key),'Repeated stream address');
    seen.add(key);
  }};
}
export function sourceCalibration(e,doc,controls,expected){
  verifyControls(controls,expected);
  return calibrate(e,doc,controls.map(t=>t.readout));
}
export function prepare(e,w,book){
  const {doc,profile,index,domain}=w;
  const menu=checkCommands(e,doc,profile);
  if(profile==='C2')book.reserve(draw(domain,index,stage.design,0,2));
  const controls=range(8).map(j=>release(w,'baseline',doc.startY,j));
  controls.forEach(c=>book.reserve(c.key));
  const cal=sourceCalibration(e,doc,controls,menu.predicted);
  const key=draw(domain,index,stage.design);book.reserve(key);
  const random=stream(key)();
  // Fix every command before any diagnostic is generated. Methods selecting
  // the same setting get the same observation and are both charged for it.
  const commands=Object.fromEntries(methods.map(m=>[m,choose(e,doc,menu,cal,m,random)]));
  const unique=[...new Set(Object.values(commands))];
  const probes=unique.map(y=>release(w,'probe',y));
  probes.forEach(t=>book.reserve(t.key));
  const map=Object.fromEntries(methods.map(m=>[m,unique.indexOf(commands[m])]));
  const role=index<calibrationN?'calibration':'test';
  return {role,index,doc,controls,probes,map,predicted:menu.predicted,
    targets:menu.targets.map(t=>({y:t.targetY,confidence:t.confidence}))};
}
export function observation(row,m){
  const controls=row.controls.map(r=>r.readout),doc=row.doc;
  // A fresh object contains one paid observation. No alias, random key,
  // installation, paired reading or target label is passed to the estimator.
  const shot=row.probes[row.map[m]];
  return {doc,controls,cal:calibrate(e,doc,controls),shot:{target:shot.target,readout:shot.readout}};
}
function diagnostic(x,correct=true){
  return {doc:x.doc,cal:x.cal,f:inversion(x,correct)};
}
export function adapt(rows){
  assert.equal(rows.length,calibrationN);
  assert.ok(rows.every(r=>r.role==='calibration'));
  const estimate=(m,correct)=>{
    const calculation=estimatePopulation(rows.map(r=>inversion(observation(r,m),correct)));
    return {...calculation,usingDefault:calculation.n<9};
  };
  return {...Object.fromEntries(methods.map(m=>[m,estimate(m,true)])),uncorrected:estimate('contrast',false)};
}
export function projectOne(row,priors,models,old){
  assert.equal(row.role,'test');
  const evidence=Object.fromEntries(methods.map(m=>[m,observation(row,m)]));
  const measured=Object.fromEntries(methods.map(m=>[m,diagnostic(evidence[m])]));
  const standard=measured.contrast,bare=diagnostic(evidence.contrast,false);
  return row.targets.map(({y:target})=>{
    const forecast=(fit,d,prior)=>predict(models[fit].weights,basis(d,d.f,target,prior));
    const p={};
    for(const m of methods){
      const ed=evidence[m],r=ed.shot.readout;
      const signal={target:ed.shot.target,exitY:r.exitY,flip:+(r.gate!==row.predicted)};
      p[m]=forecast(m,measured[m],priors[m]);
      p['common-'+m]=forecast(m,standard,priors.contrast);
      p['fixed-'+m]=forecast(m,measured[m],fallback);
      p['original-'+m]=forecastMotion(old[m],ed.doc,ed.cal,signal,target).p;
    }
    p.discoveries=forecast('discoveries',standard,priors.contrast);
    p.uncorrected=forecast('uncorrected',bare,priors.uncorrected);
    assert.ok(Object.values(p).every(v=>Number.isFinite(v)&&v>=0&&v<=1));
    return {target,p};
  });
}
function deploy(plan){
  const docList=freshLayouts();
  const old=readJSON(oldWeights);
  const book=newBook();
  const observations={};
  for(const profile of names){
    const rows=docList.map((d,i)=>{
      const setupData=setup(profile,i);
      same(d,setupData.doc);
      return prepare(e,setupData,book);
    });
    const priors=adapt(rows.slice(0,calibrationN));
    const forecasts=rows.slice(calibrationN).map(r=>projectOne(r,priors,plan.frozen.fit.models,old));
    const uniqueCalibrationAndProbe=rows.reduce((s,r)=>s+r.controls.length+r.probes.length,0);
    assert.equal(rows.length*9+scoredN*36,costs.deployment);
    observations[profile]={rows,priors,forecasts,uniqueCalibrationAndProbe};
  }
  return freeze({format:'reshoot-population-forecasts/1',plan:plan.id,observations,addressCount:book.size()});
}
function score(locked){
  const book=newBook();
  const layouts={},labels={},counts={},populations={};
  for(const profile of names){
    const {rows,priors,forecasts,uniqueCalibrationAndProbe}=locked.frozen.observations[profile];
    populations[profile]=priors;
    for(const row of rows){
      const id=installations[profile],i=row.index;
      if(profile==='C2')book.reserve(draw(id,i,stage.design,0,2));
      book.reserve(draw(id,i,stage.design));
      for(const t of row.controls.concat(row.probes))book.reserve(t.key);
    }
    labels[profile]=[];layouts[profile]=[];
    for(const [j,predictions] of forecasts.entries()){
      const index=j+calibrationN,w=setup(profile,index);
      const row=rows[index];
      const outcomes=[];
      for(const {target:y} of predictions){
        assert.ok(row.probes.every(t=>t.target!==y));
        for(let rep=0;rep<3;rep++){
          const {key,readout}=release(w,'outcome',y,rep);
          const {y:approachY,...measured}=readout;
          book.reserve(key);outcomes.push({key,rep,y,approachY,...measured});
        }
      }
      labels[profile].push({index,outcomes});
      layouts[profile].push({index,loss:scoreLayout(predictions,outcomes,row.predicted)});
    }
    counts[profile]={uniqueCalibrationAndProbe,scored:scoredN*36,uniqueTotal:uniqueCalibrationAndProbe+scoredN*36};
  }
  assert.equal(book.size(),locked.frozen.addressCount+2*scoredN*36);
  const summary={source:'simulation',forecast:locked.id,costs,counts,populations,
    ...compare(layouts),outcomeDigest:sha(encode(labels)),layoutDigest:sha(encode(layouts))};
  return {summary,layouts,labels};
}
export function finish(folder,report,mode){
  const files=[['outcomes.json.gz',report.labels],['layouts.json.gz',report.layouts],['summary.json',report.summary]];
  const remaining=[];
  for(const [key,value] of files){
    const path=join(folder,key);
    if(existsSync(path)){
      assert.notEqual(mode,'score','Results exist. Use verify or recover.');
      checkedFile(path,value,false);
    }else{
      assert.notEqual(mode,'verify','Missing output '+key);
      remaining.push([path,value]);
    }
  }
  // No writes until every existing effect has been checked against the replay.
  for(const [path,value] of remaining)checkedFile(path,value,true);
}
export function run(command,folder){
  if(!['train','forecast','score','verify','recover'].includes(command)||!folder)
    throw Error('Expected train, forecast, score, verify or recover and an output directory');
  const file=f=>join(folder,f);
  const bench=(key,fn,write)=>{
    const path=file(key);
    if(existsSync(path)===write)throw Error(write?'Already exists '+key:'Missing '+key);
    return checkedFile(path,fn(),write);
  };
  if(command==='train')mkdirSync(folder);
  const fitted=bench('model.json',training,command==='train');
  console.log('Model and plan verified',fitted.id);
  if(command==='train')return;
  const prospective=resolve(folder)===resolve('adapt/results');
  if(prospective)publication(folder,'model',fitted);
  const frozen=bench('predictions.json.gz',()=>deploy(fitted),command==='forecast');
  console.log('Pre-outcome lock verified',frozen.id);
  if(command==='forecast')return;
  if(prospective)publication(folder,'predictions',frozen);
  if(command!=='recover')for(const key of ['outcomes.json.gz','layouts.json.gz','summary.json']){
    if(existsSync(file(key))===(command==='score'))throw Error('Unexpected state of '+key+'. Inspect and recover if partial.');
  }
  const report=score(frozen);
  finish(folder,report,command);
  console.log(JSON.stringify(report.summary,null,2));
}
if(process.argv[1]===fileURLToPath(import.meta.url))run(...process.argv.slice(2));
