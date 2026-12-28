import {readFileSync,copyFileSync,writeFileSync} from 'node:fs';
import {sha,readJSON} from '../benchmark/io.mjs';
import {gunzipSync} from 'node:zlib';
import {opticalDraft} from '../studio/opticalfit.mjs';

const root='optics/demo/';
const report=readJSON(root+'summary.json');
const archive={version:'camera-archive/1',reader:sha(readFileSync('studio/reader.wasm')),
  calibration:sha(readFileSync('studio/data/optics.json')),markers:sha(readFileSync('studio/markers.mjs')),
  interpreter:sha(readFileSync('studio/vision.mjs')),entries:[]};
for(const item of report.clips){
  if(item.duplicate)continue;
  const data=readJSON(root+item.name+'.json');
  const asset='media/'+item.name+'.mp4';
  if(data.sha256.clip!==sha(readFileSync(item.file))||data.sha256.reader!==archive.reader||
    data.sha256.calibration!==archive.calibration)throw Error('Changed camera input '+item.name);
  if(item.name!=='source')copyFileSync(item.file,'studio/'+asset);
  opticalDraft(data);
  archive.entries.push({title:item.title,name:item.name,asset,data});
}
const first=gunzipSync(readFileSync('optics/results/tracks.jsonl.gz')).toString().trimEnd().split('\n');
for(const [index,v] of ['native','stress'].entries()){
  const data=JSON.parse(first[2+index]);
  const name='02-'+v,asset='media/'+name+'.mp4',file='optics/clips/'+name+'.mp4';
  if(data.sha256.clip!==sha(readFileSync(file))||data.sha256.reader!==archive.reader||
    data.sha256.calibration!==archive.calibration)throw Error('Unmatched input '+file);
  archive.entries.push({title:'Clip 02 · '+(index?'compressed':'full resolution'),name,asset,data});
  copyFileSync(file,'studio/'+asset);
}
console.log('Camera archive',archive.entries.length,'takes');
writeFileSync('studio/data/cameras.json',JSON.stringify(archive)+'\n');
