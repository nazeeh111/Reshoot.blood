// Reconstruct costs and scores without using the fitter or the policy to
// interpret observations. --replay also reruns every policy through Blood.
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readJSON,replayFile,sha} from '../benchmark/io.mjs';
import {round,mean} from '../studio/core.mjs';
import {stage,draw,keyOf} from '../studio/twinrig.mjs';
import {pairKeys,verifyBound} from '../studio/certificate.mjs';
import {analyze} from './analysis.mjs';
import {auditStudy,extract} from './bounds.mjs';
import {train,evaluate} from './collect.mjs';
import {apparatus} from './host.mjs';
import {plan} from './run.mjs';

function check(ok,message){if(!ok)throw Error(message)}
function equal(a,b,message){check(JSON.stringify(a)===JSON.stringify(b),message)}
function geometry(doc){return [doc.postX,doc.chuteY,doc.startY,doc.splitY,doc.acceleration].join(',')}
export function addressBook() {
  const seen=new Map();
  let shared=0;
  function save(key,identity){
    if(seen.has(key)){check(seen.get(key)===identity,'Unintended random stream reuse');shared++}
    else seen.set(key,identity);
  }
  function sample(row,doc,domain,i,phase,target,j=0){
    const setting=keyOf(doc,target);
    const key=draw(domain,i,stage[phase],setting,j);
    check(row.target===target&&row.key===key,'A command or draw address changed');
    check([1,2].includes(row.readout.gate)&&Number.isFinite(row.readout.exitY),'Incomplete measurement');
    save(key,[domain,i,phase,setting,j].join('/'));
  }
  function audit(seed,index,arm,rep,repeat,pair) {
    const keys=pairKeys(seed,index,arm,rep,repeat);
    save(keys.orderKey,[seed,index,arm,rep,repeat,2].join('/'));
    check(pair.order===keys.order&&pair.samples.length===2,'Altered audit pair');
    for(const j of [0,1]){
      check(keys.seeds[j]===pair.samples[j][0],'Audit seed mismatch');
      save(keys.seeds[j],[seed,index,arm,rep,repeat,j].join('/'));
    }
  }
  function scenario(domain,index,training){
    for(const role of ['scene','design',...(training?['order']:[])]){
      save(draw(domain,index,stage[role]),[domain,index,role].join('/'));
    }
    if(training)save(draw(domain,index,stage.design,0,1),[domain,index,'support-order'].join('/'));
  }
  return {sample,audit,scenario,counts:()=>({unique:seen.size,reused:shared})};
}
function matchLog(receipt){
  let tip='0'.repeat(64),n=0;
  return {push:event=>{tip=sha(JSON.stringify([tip,event])+'\n');n++},
    done:()=>check(tip===receipt.head&&n===receipt.lines,'Replay changed '+receipt.file)};
}
export async function verify(folder,again=false){
  const data=name=>readJSON(join(folder,name+'.json'));
  const lock=data('lock'),report=data('summary'),model=data('models');
  equal(lock,plan(lock.smoke),'The pinned study inputs differ');
  const {cfg,hashes}=lock,keys=addressBook();
  const {e,lab}=apparatus();
  const read=(name,visit)=>{
    const receipt=report.ledgers[name];
    check(receipt.file===name+'.jsonl.gz','Unexpected ledger name');
    replayFile(folder,receipt,visit);
  };
  check(report.lock===lock.lock&&report.smoke===lock.smoke&&report.source==='simulation'&&report.format===cfg.format,'Wrong study identity');
  const wh=sha(readFileSync(join(folder,'models.json')));
  check(wh===report.weightsHash,'Changed fitted model');
  const training=Object.fromEntries(cfg.policies.map(m=>[m,[]]));
  const scenes=new Set(),holdout=new Set(),match={};
  let state=null,events=0;
  read('discovery',r=>{
    if(r.type==='menu'){
      check(!state&&r.i===scenes.size&&!scenes.has(geometry(r.doc))&&r.profile==='C1','Duplicate training scene');
      keys.scenario(cfg.trainDomain,r.i,true);
      scenes.add(geometry(r.doc));state={menu:r,questions:{},locks:{},steps:[['controls',-1],['controls',1],['nomination',-1],['nomination',1],...[-1,1].flatMap(s=>cfg.policies.map(m=>['result',s,m]))]};
      return;
    }
    check(state&&r.i===state.menu.i,'Discovery layout changed');
    equal(state.steps.shift(),[r.type,r.s,...(r.method?[r.method]:[])],'Discovery log out of order');
    const {doc,predicted,probes,targets}=state.menu;
    const shot=(rec,phase,t,j)=>keys.sample(rec,doc,cfg.trainDomain,r.i,phase,t,j);
    if(r.type==='controls'){
      check(r.base.length===8&&r.base.every(a=>a.readout.gate===predicted),'Controls changed');
      r.base.forEach((a,j)=>shot(a,'baseline',doc.startY,j));
      if(r.s<0)state.first=r.base;else equal(r.base,state.first,'Twin controls differ');
      state.questions[r.s]=r.questions;
      if(r.s===1)equal(r.questions,state.questions[-1],'Nonidentical probe designs');
      return;
    }
    if(r.type==='nomination'){
      check(r.order.length===24&&r.order.every(o=>['0,1','1,0'].includes(o.join(','))),'Bad randomized block');
      for(const m of cfg.policies){
        const q=state.questions[r.s][m],{target,support}=r.choices[m];
        check(m==='repeat'?q===doc.startY:probes.some(([y])=>y===q),'Off-menu probe');
        check(support.length===3&&new Set([target,...support]).size===4&&
          [target,...support].every(y=>targets.some(a=>a[0]===y)&&q!==y),'Target leaked into calibration');
        shot(r.history[m].shot,'probe',q,0);
        match[m]=(match[m]??0)+Number(q===state.questions[r.s].contrast);
      }
      state.locks[r.s]=r;return;
    }
    const {method:m}=r;
    state.lock=state.locks[r.s];
    check(r.audit.length===48&&r.extra.length===3&&r.cost===60,'Unequal cost or missing policy');
    const {target,support}=state.lock.choices[m];
    let f=0;
    for(let j=0;j<24;j++){
      const pair=[];
      for(const [k,arm] of state.lock.order[j].entries()){
        const a=r.audit[2*j+k];shot(a,'confirm',arm?target:doc.startY,j);
        pair[arm]=a.readout.gate;
      }
      f+=+(pair[0]===predicted&&pair[1]===3-predicted);
    }
    r.extra.forEach((v,k)=>shot(v,'support',support[k],0));
    const distance=Math.abs(target-doc.startY),passed=f>=23;
    check(f===r.forward&&r.passed===passed,'Wrong confirmation tally');
    training[m].push({i:r.i,s:r.s,forward:f,passed,distance,utility:passed?12.25-distance:0,cost:60,probe:state.questions[r.s][m]});
    events+=60;
    if(!state.steps.length)state=null;
  });
  check(!state&&scenes.size===cfg.trainLayouts&&events===report.trainingCost,'Incomplete discovery study');
  equal(training,data('training'),'Discovery table inconsistent with its ledger');

  const layoutData=data('layouts');
  let controls=0,charged=0,baseInputs,weights=false;
  const count={C2:0,B:0};
  read('transfer',(r,line)=>{
    if(line===0){check(r.type==='weights'&&r.weightsHash===wh,'Predictions lack a model lock');weights=true;return}
    if(r.type==='testMenu'){
      keys.scenario(r.profile==='B'?cfg.externalDomain:cfg.testDomain,r.index,false);
      const key=geometry(r.doc);
      check(!state&&weights&&r.index===count[r.profile]&&!scenes.has(key),'Train/test overlap or bad order');
      if(r.profile==='C2'){
        check(!holdout.has(key),'Repeated transfer layout');holdout.add(key);
      }else check([...holdout][r.index]===key,'External layout changed');
      const arms=r.profile==='C2'?[-1,1]:[0];
      state={menu:r,arms,steps:['query','predictions','evaluation'].flatMap(t=>arms.map(s=>[t,s])),
        query:{},pred:{},truth:{},loss:[]};return;
    }
    const {index:i,s,profile}=r;
    check(state&&state.menu.index===i&&state.menu.profile===profile,'Changed test identity');
    equal(state.steps.shift(),[r.type,s],'Predictions and outcomes interleaved');
    const {doc,targets,probes,predicted}=state.menu;
    const shot=(rec,phase,y,k)=>keys.sample(rec,doc,profile==='C2'?cfg.testDomain:cfg.externalDomain,i,phase,y,k);
    if(r.type==='query'){
      if(s===-1)baseInputs=r.base;
      if(s===1)equal(r.base,baseInputs,'Nonidentical source');
      check(r.base.length===8&&r.base.every(b=>b.readout.gate===predicted),'Missing or reversed control');
      if(s===1)equal(r.queries,state.query[-1],'Unmatched probe choices');
      equal(r.queries,layoutData[profile][i].queries,'Query table changed');
      r.base.forEach((a,j)=>shot(a,'baseline',doc.startY,j));
      state.query[s]=r.queries;
      controls+=8;charged+=8;return;
    }
    if(r.type==='predictions'){
      for(const m of cfg.policies){
        const t=state.query[s][m];
        check(m==='repeat'?t===doc.startY:probes.some(([y])=>y===t),'Unsupported calibration command');
        shot(r.shots[m],'probe',t,0);charged++;
      }
      equal(r.forecasts.map(x=>x.target),targets.map(t=>t[0]),'Selective transfer disclosure');
      state.pred[s]=r.forecasts;return;
    }
    const forecasts=state.pred[s],n=r.data.length;
    check(n===3*targets.length,'Incomplete target set');
    const loss={};
    r.data.forEach((a,j)=>{
      const {target,forecasts:models}=forecasts[Math.floor(j/3)];
      check(!Object.values(state.query[s]).includes(target),'Reused probe target');
      shot(a,'outcome',target,j%3);
      const label=+(a.readout.gate!==predicted);
      for(const [m,{p,path}] of Object.entries(models)){
        check(Number.isFinite(p)&&p>=0&&p<=1,'Invalid model probability');
        const v=loss[m]??={sum:0,error:0,q:0};
        v.sum+=(p-label)**2;v.error+=+(label!==+(p>=.5));
        if(m!=='frozen'){
          check(path.length===6&&a.path.length===6,'Bad future length');
          v.q+=mean(a.path.map((y,k)=>(y-path[k])**2));
        }
      }
    });
    charged+=n;state.loss.push(loss);state.truth[s]=r.data;
    if(state.steps.length)return;
    let different=0;
    if(s===1){
      state.pred[1].forEach((t,k)=>check(t.forecasts.repeat.p===state.pred[-1][k].forecasts.repeat.p,'Source model saw a side channel'));
      state.truth[1].forEach((a,k)=>{
        check(a.key===state.truth[-1][k].key,'Unpaired targets');
        different+=+(a.readout.gate!==state.truth[-1][k].readout.gate);
      });
    }
    const recorded=layoutData[profile][i];
    check(recorded.index===i&&recorded.n===n&&recorded.discordant===different,'Mismatch in observational bound');
    for(const [m,metric] of Object.entries(recorded.metrics)){
      const avg=k=>mean(state.loss.map(x=>x[m][k]))/n;
      check(round(avg('sum'),10)===metric.brier&&round(avg('error'),10)===metric.error&&
        (m==='frozen'||round(avg('q'),8)===metric.mse),'Score differs '+m);
    }
    check(recorded.metrics.repeat.brier+1e-9>=different/(4*n),'Invalid source-only floor');
    count[profile]++;state=null;
  });
  check(!state&&charged===report.evaluationCost&&count.C2===cfg.testLayouts&&count.B===cfg.testLayouts,'Incomplete evaluation');
  const refreshed=analyze(cfg,training,layoutData);
  for(const k of Object.keys(refreshed))equal(refreshed[k],report[k],'Analysis mismatch '+k);

  const cases=data('certificates'),example=data('grazing');
  let audits=0,pending=null;
  function book(frozen,rows,fresh){
    const ns=frozen.namespace;
    for(const row of rows){
      for(const [j,a] of row.arms.entries())
        a.history.forEach((p,k)=>keys.audit(ns,row.index,j,k,false,p));
    }
    if(fresh)fresh.forEach((a,j)=>a.pairs.forEach((p,k)=>keys.audit(ns,rows.at(-1).index,j,k,true,p)));
  }
  read('bounds',r=>{
    if(r.type==='auditLock'||r.type==='exampleLock'){check(!pending,'Overlapping audit locks');pending=r;return}
    check(!!pending,'Uncommitted audit');
    if(r.type==='audit'){
      const index=Math.floor(audits/2),method=audits%2?'uniform':'sequence';
      check(r.caseId===cases[index].caseId&&r.kind===method&&pending.id===r.lock&&cases[index][method].receipt===r.receipt,'Changed certificate');
      book(pending.frozen,r.rows,r.repeat);audits++;
    }else{
      check(pending.type==='exampleLock'&&r.receipt===example.receipt&&pending.id===example.id,'Changed example');
      book(example.frozen,example.rows,example.fresh);
    }
    pending=null;
  });
  check(audits===cfg.certificateCases*2&&!pending,'Some audits missing');
  await verifyBound(e,lab,example,hashes);
  equal(extract(example),report.audit.example,'Demonstration changed');
  if(again){
    const a=matchLog(report.ledgers.discovery);
    const fits=train(e,lab,cfg,a.push);a.done();
    equal(fits.weights,model,'Fitted parameters did not replay');
    const b=matchLog(report.ledgers.transfer);
    b.push({type:'weights',weightsHash:wh});
    const test=evaluate(e,lab,cfg,fits.weights,b.push);b.done();
    equal(test,layoutData,'Transfer did not replay');
    const c=matchLog(report.ledgers.bounds);
    const repeated=await auditStudy(e,lab,cfg,hashes,c.push);c.done();
    equal(repeated.data,cases,'Certificate records differ');
    equal(repeated.summary,report.audit,'Certificate summary differs');
  }
  return {verified:true,replay:again,lock:lock.lock,smoke:lock.smoke,training:events,transfer:charged,
    calibration:controls,trainLayouts:scenes.size,testLayouts:holdout.size,probeMatch:match,
    pairedAudits:audits/2,addressChecks:keys.counts()};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const [, ,folder,option]=process.argv;
  if(!folder||(option&&option!=='--replay')||process.argv.length>4)throw Error('Run node frontier/verify.mjs FOLDER [--replay]');
  console.log(JSON.stringify(await verify(folder,option==='--replay')));
}
