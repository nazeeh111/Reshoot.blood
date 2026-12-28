// Decode the supplied manifests and movies without access to scoring labels.
// Resume only after checking each previous result, its inputs and interpretation.
import {mkdirSync,existsSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {readMarkers,hashFile} from '../tools/readmarkers.mjs';
import {relativeMarkers} from '../studio/markers.mjs';
const [source,dest]=process.argv.slice(2);
if(!dest||!source)throw Error('Supply the camera file directory and destination');
const read=f=>JSON.parse(readFileSync(f));
mkdirSync(dest,{recursive:true});
const hashes={calibration:hashFile('studio/data/optics.json'),reader:hashFile('studio/reader.wasm'),
  markers:hashFile('studio/markers.mjs'),interpreter:hashFile('studio/vision.mjs')};
for(let index=1;index<=48;index++){
  const id=String(index).padStart(2,'0');
  const meta=read(join(source,id+'.json'));
  assert.deepEqual(Object.keys(meta).sort(),['id','native','split','stress']);
  assert.equal(meta.id,id);
  for(const v of ['native','stress']){
    const file=id+'-'+v;
    const film=join(source,file+'.mp4');
    const target=join(dest,file+'.json');
    assert.equal(hashFile(film),meta[v]);
    if(!existsSync(target)){
      const data=await readMarkers(film,meta.split);
      writeFileSync(target,JSON.stringify(data)+'\n',{flag:'wx',flush:true});
    }
    const {count,sha256,...result}=read(target);
    assert.equal(count,144);
    assert.deepEqual(sha256,{clip:meta[v],...hashes});
    assert.equal(result.frames.length,count);
    assert.deepEqual(result,relativeMarkers(result.frames,meta.split));
  }
  console.log('Read camera pair',id);
}
