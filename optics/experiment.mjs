// The three stages are intentionally separate. Planning never acquires a
// probe. The rendering stage never calls a target. Scoring first reconstructs
// and checks *all* of the predictions on disk against the decoded records.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {gzipSync,gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {readJSON,sha} from '../benchmark/io.mjs';
import {inputs} from '../frontier/run.mjs';
import {apparatus} from '../frontier/host.mjs';
import {axis,board,trial} from '../studio/twinrig.mjs';
import {confidence} from '../studio/search.mjs';
import {calibrate,choose,design} from '../studio/probing.mjs';
import {mean,round} from '../studio/core.mjs';
import {track} from '../studio/motion.mjs';
import {lockedPaths} from './render.mjs';
import {project,methods,variants,fileID,invalidControls} from './forecast.mjs';

const paths=[...new Set([...lockedPaths,...inputs,'frontier/protocol.json','frontier/results/models.json',
  'tools/readmarkers.mjs','studio/markers.mjs','optics/TRANSFER.md','optics/experiment.mjs',
  'optics/inspect.mjs','optics/forecast.mjs','optics/acquire.mjs','frontier/results/summary.json'])];
const domain=7;
const encode=x=>JSON.stringify(x)+'\n';
const equal=(a,b)=>assert.equal(encode(a),encode(b));
const save=(path,value)=>writeFileSync(path,value,{flag:'wx',flush:true});
const pair=[-1,1];
const {e,lab}=apparatus();
const geometry=d=>[d.postX,d.chuteY,d.startY,d.splitY,d.acceleration].join('/');
const stamp=()=>Object.fromEntries(paths.map(p=>[p,sha(readFileSync(p))]));
function acquire(index,sleeve,phase,y,j){
  const w={...board(domain,index),domain,index,sleeve,profile:'C2'};
  const r=trial(e,lab,w,phase,y,j,true);
  assert.ok(r.control.ok&&[1,2].includes(r.readout.gate),'Censored or rejected release. Halt without exclusion.');
  return r;
}
export function menus(){
  // Reserve a fresh geometry for every new layout. Previous training and
  // evaluation share no scene or release address with domain seven.
  const expected='655de00ad1cc6e029ed84fed5b262662ed9eb5ee3bee7a01f8e171f674c19d38';
  assert.equal(readJSON('frontier/results/summary.json').weightsHash,expected);
  assert.equal(sha(readFileSync('frontier/results/models.json')),expected);
  const seen=new Set();
  for(const [s,count] of [[9,256],[13,240],[6,24]]){
    for(let i=0;i<count;i++)seen.add(geometry(board(s,i).doc));
  }
  const layouts=Array.from({length:24},(_,i)=>{
    const {doc}=board(domain,i);
    const key=geometry(doc);assert.ok(!seen.has(key),'Repeated geometry');seen.add(key);
    const plan=design(e,doc,axis('C2'));
    const {predicted,probes,targets}=plan;
    assert.ok(Math.abs(doc.startY-doc.chuteY)>=35.25&&doc.postX<=253&&doc.acceleration>=800);
    const destinations=new Set();
    for(const c of [...probes,...targets]){
      const f=e.pair({...doc,targetY:c.targetY},axis('C2'));
      assert.ok(f.models.length===2&&f.models.every(m=>m.base.choice===predicted&&m.edit.choice===predicted&&m.same>=.9));
      equal(c.confidence,confidence(f));
      assert.ok(!destinations.has(f.plan.targetSteps)&&f.plan.targetSteps!==f.plan.startSteps);
      destinations.add(f.plan.targetSteps);
    }
    const controls=pair.map(s=>Array.from({length:8},(_,j)=>{
      const {key,readout,obs}=acquire(i,s,'baseline',doc.startY,j);
      assert.equal(readout.gate,predicted);assert.equal(obs.contact,0);
      return {key,readout,trajectory:sha(new Uint8Array(Float64Array.from(obs.trace).buffer))};
    }));
    equal(controls[0],controls[1]);
    const cal=calibrate(e,doc,controls[0].map(r=>r.readout));
    const probe=choose(e,doc,plan,cal,'contrast');
    assert.ok(probes.some(p=>p.targetY===probe)&&targets.every(t=>t.targetY!==probe));
    return {doc,predicted,probes,targets,controls,cal,probe};
  });
  return {format:'reshoot-video-menu/1',source:'simulation',inputs:stamp(),domain,layouts};
}
const loadPlan=dir=>{
  const file=join(dir,'menus.json');
  const result=readJSON(file);
  assert.equal(readFileSync(file,'utf8'),encode(menus()));
  return result;
};
function scene(m,shot){
  const {trace,...values}=shot.obs;
  return encode({trace:[...trace],take:{frozen:{doc:{...m.doc,targetY:m.probe},plan:shot.plan},values}});
}
export function makeMovies(dir,camera){
  const {layouts}=loadPlan(dir);
  mkdirSync(camera);
  const manifest=[];
  for(const [index,m] of layouts.entries())for(const sleeve of pair){
    const id=fileID(manifest.length);
    const shot=acquire(index,sleeve,'probe',m.probe,0);
    save(join(camera,id+'.json'),scene(m,shot));
    manifest.push({id,split:m.doc.splitY});
  }
  save(join(camera,'manifest.json'),encode(manifest));
  console.log('Prepared',manifest.length,'diagnostic films. No target outcomes requested.');
}
function cleanScore(rows){
  const brier=mean(rows.map(r=>r.brier)),accuracy=mean(rows.map(r=>r.hit)),mse=mean(rows.map(r=>r.mse));
  return {brier:round(brier,9),accuracy:round(accuracy,9),rmse:round(Math.sqrt(mse),6)};
}
const rate=rows=>Object.fromEntries(['correct','wrong','unresolved'].map(k=>
  [k,rows.filter(y=>y===k).length]));
export function summarize(events,records,tracks){
  assert.equal(events.length,24);
  const scores={},gate={},controls={};
  const verdict=(p,y)=>!p?'unresolved':p===y?'correct':'wrong';
  const shots=events.flatMap(t=>t.probes);
  for(const [j,v] of variants.entries()){
    gate[v]=['original','revised'].map((name,k)=>({name,...rate(shots.map((t,i)=>
      verdict(records[Math.floor(i/2)][i%2].signals[v][k].choice,t.gate)))}));
    const tests=shots.map((_,i)=>{
      const t=tracks[2*i+j];return invalidControls(t.frames,t.splitY);
    });
    controls[v]={perControl:tests.length,falseAccepts:Object.fromEntries(Object.keys(tests[0]).map(k=>
      [k,tests.filter(t=>t[k]!==0).length]))};
  }
  const perLayout=events.map(({index,predicted,commands})=>{
    const row={index,targets:commands.length,discordant:commands.filter(r=>r.arms[0].gate!==r.arms[1].gate).length};
    const loss={};
    for(const method of methods){
      const totals=commands.flatMap(r=>r.arms.map((a,k)=>{
        const item=records[index][k].targets[r.j];assert.equal(item.target,r.y);
        const {p,path}=item.forecasts[method],truth=Number(predicted!==a.gate);
        assert.ok(Number.isFinite(p)&&p>=0&&p<=1&&path.length===6&&path.every(Number.isFinite));
        return {brier:(p-truth)**2,hit:+(Number(p>=.5)===truth),mse:mean(path.map((n,i)=>(n-a.path[i])**2))};
      }));
      loss[method]=Object.fromEntries(['brier','hit','mse'].map(k=>[k,mean(totals.map(t=>t[k]))]));
    }
    return {...row,loss};
  });
  for(const m of methods)scores[m]=cleanScore(perLayout.map(row=>row.loss[m]));
  const diffs=perLayout.map(row=>row.loss.originalStress.brier-row.loss.revisedStress.brier);
  const deleted=diffs.map((_,i)=>mean(diffs.filter((x,j)=>i!==j)));
  const diagnostic={meanGain:round(mean(diffs),9),improved:diffs.filter(x=>x>0).length,
    worse:diffs.filter(x=>x<0).length,tied:diffs.filter(x=>x===0).length,
    leaveOneOutGains:deleted.map(x=>round(x,9))};
  const count=perLayout.reduce((s,r)=>s+r.targets,0);
  return {cost:{controls:48*8,probes:48,scored:count*2,total:48*9+count*2},
    paired:{discordant:perLayout.reduce((s,r)=>s+r.discordant,0),pairs:count,
      identicalForecastFloor:round(mean(perLayout.map(r=>r.discordant/r.targets))/4,9)},
    gate,controls,scores,diagnostic,perLayout};
}
export function score(dir,verify){
  const {layouts}=loadPlan(dir);
  const {result,tracks}=project(dir);
  console.log('Checked prediction lock before outcomes',result.id);
  const acquisition=readJSON(join(dir,'capture.json'));
  for(const [i,m] of layouts.entries())for(const [j,s] of pair.entries()){
    const shot=acquire(i,s,'probe',m.probe,0);
    assert.equal(acquisition.rows[2*i+j].source,sha(scene(m,shot)));
  }
  const events=layouts.map(({doc,predicted,probe,targets},i)=>{
    const probes=pair.map(sleeve=>{
      const {key,readout,control}=acquire(i,sleeve,'probe',probe,0);
      return {key,...readout,control};
    });
    const commands=targets.flatMap(({targetY:y},j)=>Array.from({length:3},(_,rep)=>{
      const arms=pair.map(s=>{
        const {obs,readout,key,control}=acquire(i,s,'outcome',y,rep);
        return {key,...readout,path:track(doc,obs.trace),control};
      });
      assert.equal(arms[0].key,arms[1].key);
      return {j,y,rep,arms};
    }));
    return {index:i,predicted,probes,commands};
  });
  const raw=Buffer.from(events.map(encode).join(''));
  const report={source:'simulation',forecast:result.id,outcomes:sha(raw),...summarize(events,result.frozen.records,tracks)};
  const file=join(dir,'outcomes.jsonl.gz'),summary=join(dir,'report.json');
  if(!verify){
    save(file,gzipSync(raw,{level:8}));save(summary,JSON.stringify(report,null,2)+'\n');
  }
  assert.deepEqual(gunzipSync(readFileSync(file)),raw);
  equal(readJSON(summary),report);
  const {perLayout,...rest}=report;
  console.log(JSON.stringify(rest,null,2));
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const [command,dir,arg]=process.argv.slice(2);
  if(!dir)throw Error('Expected plan, render, score or verify and a folder');
  if(command==='plan'){
    const plan=menus();
    mkdirSync(dir);
    save(join(dir,'menus.json'),encode(plan));
    loadPlan(dir);console.log('Saved and verified',plan.layouts.length,'layout menus before filming');
  }else if(command==='render')makeMovies(dir,arg);
  else if(command==='score'||command==='verify')score(dir,command==='verify');
  else throw Error('Unknown operation');
}
