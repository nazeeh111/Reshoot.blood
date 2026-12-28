// The forecast stage reads only committed menus, C1 weights and measured
// pixels. It has no dependencies on the simulator, rendering or target code.
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {interpret} from '../studio/vision.mjs';
import {relativeMarkers} from '../studio/markers.mjs';
import {forecastMotion} from '../studio/motion.mjs';

const load=p=>JSON.parse(readFileSync(p));
const sha=b=>createHash('sha256').update(b).digest('hex');
const encode=x=>JSON.stringify(x)+'\n';
const store=(p,b)=>writeFileSync(p,b,{flag:'wx',flush:true});
const fits='frontier/results/models.json';
export const variants=['native','stress'];
export const methods=['unchanged','originalNative','originalStress','revisedNative','revisedStress','discoveries','swapped'];
export const fileID=i=>String(i+1).padStart(2,'0');
export function views(track){
  const {frames,splitY}=track;
  const summary=r=>({choice:r.choice,y:r.gate?.y??null,issues:r.issues});
  return [interpret(frames,splitY),relativeMarkers(frames,splitY)].map(summary);
}
export function invalidControls(frames,cut){
  const original=r=>r.map(f=>({...f}));
  const check=fs=>relativeMarkers(fs,cut).choice;
  return {
    noClock:check(frames.map(f=>({...f,light:0}))),
    dark:check(frames.map(f=>({...f,topLuma:0,bottomLuma:0}))),
    noColor:check(frames.map(f=>({...f,upper:0,lower:0}))),
    swapped:check(frames.map(f=>({...f,upper:f.lower,lower:f.upper,topLuma:f.bottomLuma,bottomLuma:f.topLuma}))),
    delayed:check(original(frames).map((f,i)=>{
      const {topLuma,bottomLuma,upper,lower}=frames[Math.max(0,i-4)];
      return {...f,topLuma,bottomLuma,upper,lower};
    }))
  };
}
// No alias, score or twin ID is passed to this function.
export function predict(model,menu,signal,other){
  const {doc,cal,probe,targets,predicted}=menu;
  const reading=r=>r.choice?{exitY:r.y,flip:+(r.choice!==predicted),target:probe}:null;
  const evidence=[null,signal.native[0],signal.stress[0],signal.native[1],signal.stress[1],signal.stress[1],other.stress[1]];
  return targets.map(({targetY:y})=>({target:y,forecasts:Object.fromEntries(methods.map((k,j)=>{
    const obs=evidence[j]&&reading(evidence[j]);
    const fit=obs?(k==='discoveries'?model.discoveries:model.contrast):model.repeat;
    return [k,forecastMotion(fit,doc,cal,obs,y)];
  }))}));
}

export function project(dir,source){
  const verify=!source;
  const menuPath=join(dir,'menus.json'),trackPath=join(dir,'tracks.jsonl.gz');
  const protocol=load(menuPath);
  const capture=join(dir,'capture.json');
  const chain=load(capture);
  assert.equal(chain.format,'reshoot-optical-capture/1');
  assert.equal(chain.menu,sha(readFileSync(menuPath)));
  assert.equal(chain.rows.length,48);
  const {inputs,layouts}=protocol;
  assert.equal(layouts.length,24);
  assert.equal(sha(readFileSync(fits)),inputs[fits]);
  const weights=load(fits);
  const raw=verify?gunzipSync(readFileSync(trackPath)):Buffer.from(Array.from({length:48},(_,j)=>
    variants.map(v=>encode(load(join(source,fileID(j)+'-'+v+'.json')))).join('')).join(''));
  const tracks=raw.toString().trimEnd().split('\n').map(s=>JSON.parse(s));
  assert.equal(tracks.length,96);
  const records=layouts.map((menu,i)=>{
    const rows=[0,1].map(k=>{
      const id=fileID(2*i+k);
      const link=chain.rows[2*i+k];assert.equal(link.id,id);
      const metadataPath=join(dir,'clips',id+'.json');
      assert.equal(sha(readFileSync(metadataPath)),link.manifest);
      const metadata=load(metadataPath);
      assert.deepEqual(Object.keys(metadata).sort(),['id','native','split','stress']);
      assert.equal(metadata.id,id);assert.equal(metadata.split,menu.doc.splitY);
      const signals={};
      for(const v of variants){
        const record=tracks.shift();
        assert.equal(link[v].measurement,sha(encode(record)));
        assert.equal(link[v].clip,metadata[v]);
        const {sha256,count,...track}=record;
        assert.equal(count,144);assert.equal(track.frames.length,144);
        assert.equal(track.splitY,metadata.split);
        assert.equal(sha(readFileSync(join(dir,'clips',id+'-'+v+'.mp4'))),metadata[v]);
        assert.deepEqual(sha256,{clip:metadata[v],calibration:inputs['studio/data/optics.json'],
          reader:inputs['studio/reader.wasm'],markers:inputs['studio/markers.mjs'],interpreter:inputs['studio/vision.mjs']});
        assert.deepEqual(track,relativeMarkers(track.frames,metadata.split));
        signals[v]=views(track);
      }
      return {id,signals};
    });
    return rows.map((r,j)=>({...r,targets:predict(weights,menu,r.signals,rows[1-j].signals)}));
  });
  const frozen={format:'reshoot-video-forecast/1',source:'simulation',menus:sha(readFileSync(menuPath)),
    acquisition:sha(readFileSync(capture)),tracks:sha(raw),model:inputs[fits],methods,records};
  const result={id:sha(encode(frozen)),frozen};
  const path=join(dir,'predictions.json');
  if(!verify){
    store(trackPath,gzipSync(raw,{level:8}));
    store(path,encode(result));
  }
  assert.deepEqual(readFileSync(path),Buffer.from(encode(result)));
  assert.deepEqual(gunzipSync(readFileSync(trackPath)),raw);
  return {result,tracks:raw.toString().trimEnd().split('\n').map(s=>JSON.parse(s))};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const [dir,source]=process.argv.slice(2);
  if(!dir)throw Error('Supply the data folder, optionally followed by an observation folder to lock');
  const {result}=project(dir,source);
  console.log(source?'Locked':'Verified',result.id,'on',result.frozen.records.length,'layouts');
}
