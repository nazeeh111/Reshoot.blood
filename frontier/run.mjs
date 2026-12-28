import {mkdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {json,ledger,sha,files as original,readJSON} from '../benchmark/io.mjs';
import {apparatus} from './host.mjs';
import {train,evaluate,verifySplit} from './collect.mjs';
import {analyze} from './analysis.mjs';
import {auditStudy} from './bounds.mjs';
import {strategies} from '../studio/probing.mjs';

export const inputs=[...original,
 'frontier/PLAN.md','frontier/protocol.json','frontier/analysis.mjs','frontier/bounds.mjs',
 'frontier/host.mjs','frontier/collect.mjs','frontier/replication.mjs','frontier/run.mjs','studio/data/cases.json',
 'experiments/grazing-contact/experiment.json','lab/package.blood','lab/surface.blood','lab/bets.blood',
 ...['lab.wasm','surface.mjs','streams.mjs','twinrig.mjs','certificate.mjs','probing.mjs','motion.mjs'].map(f=>'studio/'+f)];
export const lockedFiles=()=>Object.fromEntries(inputs.map(f=>[f,sha(readFileSync(f))]));
// A block number is the high ten bits of the pre-permutation address.
// Reserving a whole range also covers draws abandoned by early stopping.
export function reservations(cfg){
  const booked=new Map();
  const add=(i,name)=>{
    if(booked.has(i))throw Error('Overlapping stream blocks '+name+' and '+booked.get(i));
    booked.set(i,name);
  };
  for(const [name,key] of [['training',cfg.trainDomain],['test',cfg.testDomain],
    ['external',cfg.externalDomain],['replication',15]]){
    if(!Number.isInteger(key)||key<0||key>15)throw Error('Bad study domain');
    const first=(key^10)*64;
    for(let j=first;j<first+64;j++)add(j,name);
  }
  for(let i=0;i<cfg.certificateCases;i++)add((cfg.caseNamespace+i)%1024,'case '+i);
  add(cfg.exampleNamespace%1024,'example');
  return booked.size;
}
export function plan(smoke=false){
  const cfg=readJSON('frontier/protocol.json');
  if(smoke)Object.assign(cfg,{trainDomain:0,testDomain:1,externalDomain:2,trainLayouts:16,testLayouts:16,
    blocks:4,certificateCases:3,caseNamespace:4200,exampleNamespace:4205});
  if(cfg.controls!==8||cfg.confirmationPairs!==24||cfg.requiredForward!==23||cfg.supportShots!==3||
    JSON.stringify(Object.keys(strategies))!==JSON.stringify(cfg.policies)||
    cfg.trainLayouts>1024||cfg.testLayouts>1024)throw Error('Study constants disagree');
  const files=lockedFiles();
  const hashes={engine:files['studio/engine.wasm'],reference:files['studio/reference.json'],laboratory:files['studio/lab.wasm']};
  const spec={smoke,cfg,files,hashes,reservedBlocks:reservations(cfg)};
  return {...spec,lock:sha(JSON.stringify(spec))};
}
export async function run(folder,smoke){
  const protocol=plan(smoke);
  const {cfg,hashes}=protocol;
  mkdirSync(folder,{recursive:false});
  const save=(name,value)=>json(join(folder,name+'.json'),value);
  save('lock',protocol);
  verifySplit(cfg);
  const {e,lab}=apparatus();
  const a=ledger(folder,'discovery');
  console.log('Locked',protocol.lock);
  const {weights,scores}=train(e,lab,cfg,a.push);
  const discovery=a.done();
  save('training',scores);
  save('models',weights);
  const weightsHash=sha(readFileSync(join(folder,'models.json')));
  console.log('Fitted',weightsHash);
  const b=ledger(folder,'transfer');
  b.push({type:'weights',weightsHash});
  const evaluation=evaluate(e,lab,cfg,weights,b.push);
  const transfer=b.done();
  save('layouts',evaluation);
  const performance=analyze(cfg,scores,evaluation);
  const c=ledger(folder,'bounds');
  const {data,example,summary}=await auditStudy(e,lab,cfg,hashes,c.push);
  const bounds=c.done();
  save('certificates',data);
  save('grazing',example);
  const report={format:cfg.format,source:cfg.source,smoke,lock:protocol.lock,weightsHash,
    ledgers:{discovery,transfer,bounds},...performance,audit:summary};
  if(JSON.stringify(protocol.files)!==JSON.stringify(lockedFiles()))throw Error('Study inputs changed');
  save('summary',report);
  console.log('Completed',report.trainingCost,report.evaluationCost,report.audit.groups,report.audit.example.status);
  return report;
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const [, ,folder,option]=process.argv;
  if(!folder||folder.startsWith('-')||(option&&option!=='--smoke')||process.argv.length>4)
    throw Error('Run node frontier/run.mjs NEW_FOLDER [--smoke]');
  await run(folder,option==='--smoke');
}
