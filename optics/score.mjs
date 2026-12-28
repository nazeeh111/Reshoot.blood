// Read every measurement before regenerating any outcome labels.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {gzipSync,gunzipSync} from 'node:zlib';
import {lock,references} from './render.mjs';
import {sha} from '../benchmark/io.mjs';

const [source,dest]=process.argv.slice(2);
const verify=source==='--verify';
if(!dest)throw Error('Supply the observation directory and output directory, or --verify RESULTS');
const variants=['native','stress'];
const load=file=>JSON.parse(readFileSync(file));
const raw=join(dest,'tracks.jsonl.gz');
const measurements=verify?gunzipSync(readFileSync(raw)).toString():Array.from({length:48},(_,i)=>
  variants.map(v=>readFileSync(join(source,String(i+1).padStart(2,'0')+'-'+v+'.json'),'utf8')).join('')).join('');
const reports=measurements.trimEnd().split('\n').map(line=>JSON.parse(line));
if(reports.length!==96)throw Error('Incomplete measurements');
const locked=lock();
const values=[];
const rounded=x=>Math.round(10000*x)/10000;
const mean=xs=>xs.length?rounded(xs.reduce((a,b)=>a+b,0)/xs.length):null;
const modes={};
const perFrame={native:[],stress:[]};
const transitions={};
const header={inputs:locked,tracks:sha(measurements),encoding:'synthetic M1',layouts:24,rate:60};
if(!verify){
  mkdirSync(dest);
  writeFileSync(raw,gzipSync(measurements,{level:8}),{flag:'wx'});
}
for(const {id,trace,values:truth,d,sleeve,index} of references()){
  const item={id,sleeve,index,x:d.postX,target:d.targetY,split:d.splitY,gate:truth.choice};
  for(const v of variants){
    const m=reports.shift();
    if(m.frames.length!==144||m.splitY!==d.splitY||m.sha256.reader!==locked['studio/reader.wasm']||
      m.sha256.calibration!==locked['studio/data/optics.json'])throw Error('Bad metadata');
    const errors=[];
    for(const [i,f] of m.frames.entries()){
      if(f.frame!==i)throw Error('Missing camera frame');
      if(f.x===null||f.y===null)continue;
      const k=2*Math.round(i*1000/60);
      errors.push(Math.hypot(f.x-trace[k],f.y-trace[k+1]));
    }
    perFrame[v].push(...errors);
    item[v]={sha:m.sha256.clip,observed:m.choice,status:!m.choice?'unresolved':m.choice===truth.choice?'correct':'wrong',
      reasons:m.issues,tracked:errors.length,positionMAE:mean(errors),
      exitError:m.gate?rounded(Math.abs(m.gate.y-truth.y)):null,
      timeError:m.gate?rounded(Math.abs(m.gate.ms-truth.gate)):null,
      postError:m.settle?rounded(Math.abs(m.settle.y-truth.post)):null};
  }
  const label=item.native.status+' to '+item.stress.status;
  transitions[label]=(transitions[label]??0)+1;
  values.push(item);
}
for(const v of variants){
  const rs=values.map(t=>t[v]),n=label=>rs.filter(x=>x.status===label).length;
  const nums=key=>rs.map(x=>x[key]).filter(Number.isFinite);
  modes[v]={correct:n('correct'),wrong:n('wrong'),unresolved:n('unresolved'),frames:perFrame[v].length,
    positionMAE:mean(perFrame[v]),crossings:nums('exitError').length,exitMAE:mean(nums('exitError')),
    timeMAE:mean(nums('timeError')),posts:nums('postError').length,postMAE:mean(nums('postError'))};
}
const data={header,modes,transitions,values};
const filename=join(dest,'scores.json');
if(verify){
  if(JSON.stringify(data)!==JSON.stringify(load(filename)))throw Error('Score replay mismatch');
}else writeFileSync(filename,JSON.stringify(data,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({verified:verify,modes,transitions,tracks:header.tracks},null,2));
