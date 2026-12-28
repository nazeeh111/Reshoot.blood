// Pixel reader 2. No trial generator, model file, forecast or labels.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parseArgs} from 'node:util';
import {fileURLToPath} from 'node:url';
import {decode} from './observer.mjs';
import {scanner} from '../studio/vision.mjs';
import {lampSamples,relativeMarkers} from '../studio/markers.mjs';

export const hashFile=path=>createHash('sha256').update(readFileSync(path)).digest('hex');
const cal='studio/data/optics.json',wasm='studio/reader.wasm';
export async function readMarkers(video,splitY,filter=''){
  const instrument=scanner(readFileSync(wasm),JSON.parse(readFileSync(cal)));
  const frames=[];
  const clip=hashFile(video);
  const count=await decode(video,rgba=>{
    frames.push({...instrument.add(rgba),...lampSamples(rgba)});
  },145,filter);
  if(count!==144||hashFile(video)!==clip)throw Error('Expected 144 stable camera frames');
  return {...relativeMarkers(frames,splitY),count,sha256:{clip,calibration:hashFile(cal),reader:hashFile(wasm),
    markers:hashFile('studio/markers.mjs'),interpreter:hashFile('studio/vision.mjs')}};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const {values:v,positionals:files}=parseArgs({allowPositionals:true,options:{
    split:{type:'string'},out:{type:'string'},help:{type:'boolean'}}});
  if(v.help)console.log('node tools/readmarkers.mjs CLIP.mp4 --split=-29 --out unused.json');
  else{
    if(!v.out||files.length!==1||!v.split?.trim())throw Error('Supply clip, --split=Y and a fresh --out path');
    const {frames,...result}=await readMarkers(files[0],Number(v.split));
    writeFileSync(v.out,JSON.stringify({...result,frames})+'\n',{flag:'wx',flush:true});
    console.log(JSON.stringify(result));
    if(!result.choice)process.exitCode=2;
  }
}
