// Input is 48 manifests with only alias, split and file digests.
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {observe} from '../tools/observer.mjs';
const [source,dest]=process.argv.slice(2);
if(!source||!dest)throw Error('Supply the MP4 directory and output directory');
mkdirSync(dest,{recursive:true});
const fingerprint=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
const calibration=fingerprint('studio/data/optics.json'),reader=fingerprint('studio/reader.wasm');
for(let i=1;i<=48;i++){
  const id=String(i).padStart(2,'0');
  const info=JSON.parse(readFileSync(join(source,id+'.json')));
  if(info.id!==id||Object.keys(info).sort().join(',')!=='id,native,split,stress')throw Error('Unexpected manifest');
  for(const variant of ['native','stress']){
    const path=join(source,id+'-'+variant+'.mp4'),clip=fingerprint(path);
    if(info[variant]!==clip)throw Error('Video digest mismatch '+id);
    const out=join(dest,id+'-'+variant+'.json');
    if(!existsSync(out)){
      const report=await observe(path,info.split);
      if(report.count!==144)throw Error('Truncated clip '+id);
      writeFileSync(out,JSON.stringify(report)+'\n',{flag:'wx'});
    }
    const saved=JSON.parse(readFileSync(out));
    if(saved.count!==144||saved.splitY!==info.split||saved.sha256.reader!==reader||
      saved.sha256.clip!==clip||saved.sha256.calibration!==calibration)
      throw Error('Partial or stale measurement '+id);
  }
  console.log('Observed',i);
}
