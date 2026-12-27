import {createHash} from 'node:crypto';
import {readFileSync, writeFileSync, openSync, writeSync, closeSync, existsSync} from 'node:fs';
import {gzipSync,gunzipSync} from 'node:zlib';
import {join} from 'node:path';
import {Engine} from '../studio/core.mjs';

export const sha=b=>createHash('sha256').update(b).digest('hex');
export const readJSON=file=>JSON.parse(readFileSync(file,'utf8'));
export const protocol=readJSON('benchmark/protocol.json');
export const engine=()=>new Engine(readFileSync('studio/engine.wasm'),readJSON('studio/reference.json').table);
export const files=[
  'benchmark/protocol.json','benchmark/PROTOCOL.md','benchmark/reference.csv','studio/reference.json','studio/engine.wasm',
  'src/package.blood','src/compiler.blood','src/timeline.blood','src/search.blood','src/world.blood',
  'src/forecast.blood','src/runtime.blood','studio/core.mjs','studio/apparatus.mjs',
  'studio/search.mjs','studio/learning.mjs','benchmark/layouts.mjs','benchmark/probe.mjs',
  'benchmark/transfer.mjs','benchmark/io.mjs','benchmark/run.mjs','benchmark/analysis.mjs'
];
export const fingerprints=()=>Object.fromEntries(files.map(f=>[f,sha(readFileSync(f))]));
export const json=(file,value)=>writeFileSync(file,JSON.stringify(value,null,2)+'\n',{flag:'wx'});

// Write an append-only sequence. A completed file is compressed without
// changing the underlying bytes. This binds order for reproducibility,
// not third-party time or proof of physical origin.
export function ledger(folder,name){
  const raw=join(folder,name+'.jsonl'),archive=raw+'.gz';
  if(existsSync(archive))throw Error('Archive already exists. Choose a new folder.');
  const fd=openSync(raw,'wx');
  let previous='0'.repeat(64),lines=0;
  return {
    push(event) {
      const line=JSON.stringify([previous,event])+'\n';
      const b=Buffer.from(line);
      if(writeSync(fd,b)!==b.length)throw Error('Partial ledger write');
      previous=sha(b);
      lines++;
    },
    done(){
      closeSync(fd);
      const bytes=readFileSync(raw);
      const compressed=gzipSync(bytes,{level:7});
      if(!gunzipSync(compressed).equals(bytes))throw Error('Compression error');
      writeFileSync(archive,compressed,{flag:'wx'});
      return {file:name+'.jsonl.gz',lines,head:previous,rawSha256:sha(bytes)};
    }
  };
}

export function replayFile(folder,receipt,visit){
  const bytes=gunzipSync(readFileSync(join(folder,receipt.file)));
  if(sha(bytes)!==receipt.rawSha256)throw Error('Bad raw digest '+receipt.file);
  let previous='0'.repeat(64),lines=0,start=0;
  for(let end=bytes.indexOf(10);end!==-1;end=bytes.indexOf(10,start)){
    const b=bytes.subarray(start,end+1);
    const [parent,value]=JSON.parse(b);
    if(parent!==previous)throw Error('Bad event link at '+lines);
    visit(value,lines++);
    previous=sha(b);
    start=end+1;
  }
  if(start!==bytes.length||receipt.lines!==lines||receipt.head!==previous)throw Error('Incomplete ledger');
}
