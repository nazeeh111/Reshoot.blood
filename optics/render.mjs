// Generates the input to the renderer and, separately, the label side
// of the scorer. The observation process imports neither this file nor Blood dynamics.
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {apparatus} from '../frontier/host.mjs';
import {trial,board} from '../studio/twinrig.mjs';
import {sha} from '../benchmark/io.mjs';
const {e,lab}=apparatus();
export function* references(){
  for(let index=0;index<24;index++){
    const {doc,site}=board(6,index);
    const y=doc.chuteY+Math.sign(doc.startY-doc.chuteY)*(27+(index%6)/2);
    const d={...doc,targetY:y};
    for(const sleeve of [-1,1]){
      const id=String(2*index+(sleeve===1?2:1)).padStart(2,'0');
      const shot=trial(e,lab,{doc,site,sleeve,domain:6,index,profile:'C2'},'outcome',y,0,true);
      const {trace,...values}=shot.obs;
      if(!shot.control.ok)throw Error('Rejected controller path '+id);
      yield {id,sleeve,index,trace,values,plan:shot.plan,d};
    }
  }
}
export const lockedPaths=[
  'optics/BANK.md','optics/package.blood','optics/observe.blood','optics/render.mjs','optics/measure.mjs',
  'optics/score.mjs','tools/observer.mjs','tools/scene/optics_bank.py','tools/scene/film.py',
  'studio/vision.mjs','studio/reader.wasm','studio/data/optics.json','studio/engine.wasm','studio/lab.wasm',
  'studio/twinrig.mjs','studio/streams.mjs',...['plate','pin','chute','ball','post'].map(k=>'studio/media/'+k+'.webp')
];
export const lock=()=>Object.fromEntries(lockedPaths.map(p=>[p,sha(readFileSync(p))]));
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const dest=process.argv[2];
  if(!dest)throw Error('Supply a new output folder');
  mkdirSync(dest,{recursive:false});
  const save=(name,data)=>writeFileSync(join(dest,name+'.json'),JSON.stringify(data)+'\n',{flag:'wx'});
  save('lock',lock());
  const clips=[];
  for(const {id,trace,values,plan,d} of references()){
    save(id,{trace:[...trace],take:{frozen:{doc:d,plan},values}});
    clips.push({id,split:d.splitY});
  }
  save('manifest',clips);
  console.log('Prepared',clips.length,'camera traces');
}
