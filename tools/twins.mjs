import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {apparatus} from '../frontier/host.mjs';
import {openTwins,runProbe,runTarget,replayTwin} from '../studio/twins.mjs';
import {canonical,digest} from '../studio/core.mjs';
import {readJSON} from '../benchmark/io.mjs';

const [op,path,layout='29',strategy='contrast',setting='5',repeat='1']=process.argv.slice(2);
if(!['record','verify'].includes(op)||!path){
  console.log('node tools/twins.mjs record NEW_FOLDER [LAYOUT 1..240] [STRATEGY] [TARGET_INDEX] [REPEAT 1..3]\nnode tools/twins.mjs verify twin.json');
  process.exit(op==='--help'||!op?0:1);
}
const {e,lab}=apparatus(),catalog=readJSON('studio/data/twins.json');
let item;
if(op==='verify'){
  if(readFileSync(path).length>2e6)throw Error('Twin record too large');
  item=readJSON(path);
}else{
  const t=openTwins(e,lab,catalog,Number(layout)-1);
  if(!Object.hasOwn(t.options,strategy)||!Number.isFinite(t.targets[Number(setting)-1])||
    ![1,2,3].includes(Number(repeat)))throw Error('Choose a listed layout, strategy, scored target and repeat');
  if(existsSync(path))throw Error('Choose a new output directory. Existing records are never overwritten.');
  mkdirSync(path);
  const write=(name,data)=>writeFileSync(join(path,name),data,{flag:'wx',flush:true});
  const save=(name,obj)=>write(name,JSON.stringify(obj,null,2)+'\n');
  const persist=async record=>{
    const filename=record.frozen.format.includes('probe')?'probe-lock.json':'forecast-lock.json';
    save(filename,record);
    if(await digest(readJSON(join(path,filename)).frozen)!==record.id)throw Error('Failed to read back lock');
  };
  const probe=await runProbe(t,catalog,t.options[strategy],persist);
  const result=await runTarget(t,probe,t.targets[Number(setting)-1],Number(repeat)-1,persist);
  item=result.record;
  save('twin.json',item);
  const motion=[...t.source,...probe.clips,...result.clips];
  save('cameras.json',motion.map(m=>{
    const {trace,...values}=m.receipt.values;
    return {...m.receipt,values};
  }));
  const lines=['ms,source_1_x,source_1_y,source_2_x,source_2_y,probe_1_x,probe_1_y,probe_2_x,probe_2_y,test_1_x,test_1_y,test_2_x,test_2_y'];
  for(let j=0;j<=2400;j++)lines.push([j,...motion.flatMap(m=>[m.trace[2*j],m.trace[2*j+1]].map(x=>x.toFixed(6)))].join(','));
  write('motion.csv',lines.join('\n')+'\n');
  if(canonical(readJSON(join(path,'twin.json')))!==canonical(item))throw Error('Saved twin record differs');
}
const replay=await replayTwin(e,lab,catalog,item);
const r=replay.result.record;
console.log(JSON.stringify({verified:true,layout:r.test.frozen.index+1,probe:r.probe.frozen.target,target:r.test.frozen.target,
  forecasts:r.test.frozen.predictions.map(x=>x.p),gates:r.test.records.map(x=>x.readout.gate),receipt:r.receipt}));
