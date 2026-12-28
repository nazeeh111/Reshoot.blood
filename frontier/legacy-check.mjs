// Check the actual generator locations used for release noise and camera
// noise in the published v1 study. This does not change its locked inputs.
import {readJSON,replayFile} from '../benchmark/io.mjs';
import {mix} from '../studio/core.mjs';
export function auditLegacy(){
  const dir='benchmark/results',summary=readJSON(dir+'/summary.json');
  const unique=new Map();
  function check(key,role,where){
    const prev=unique.get(key);
    if(prev&&prev.role!==role)throw Error('Unexpected cross-stage draw key');
    if(!prev)unique.set(key,{key,role,where});
  }
  for(const [method,receipt] of Object.entries(summary.receipts)){
    replayFile(dir,receipt,row=>{
      if(row.kind==='trial')check(row.key,row.stage,method+'/'+row.id);
      if(row.kind==='test-lock')for(const key of row.keys)check(key,'test-control',row.rig+'/'+row.id);
      if(row.kind==='test-trial')check(row.key,'test-edit',row.rig+'/'+row.id);
    });
  }
  if(unique.size!==66773)throw Error('Incomplete original ledger '+unique.size);
  const all=[...unique.values()],positions=new Map(),hits=new Map();
  let values=0;
  for(const [i,o] of all.entries()){
    for(const [n,base,len] of [[0,o.key,20],[1,mix(o.key,'tracking'),8]]){
      for(let j=0;j<len;j++){
        const cursor=(base+Math.imul(j+1,0x6D2B79F5))>>>0;
        values++;
        if(!positions.has(cursor)){positions.set(cursor,(i*2+n)*32+j);continue}
        const packed=positions.get(cursor),a=packed>>6,t=(packed>>5)&1,k=packed&31;
        const tag=[a,t,i,n].join('-');
        if(!hits.has(tag))hits.set(tag,{a:all[a],first:t?'camera':'dynamics',start:k,
          b:o,second:n?'camera':'dynamics',otherStart:j,count:0});
        hits.get(tag).count++;
      }
    }
  }
  const overlaps=[...hits.values()];
  return {unique:all.length,values,distinct:positions.size,duplicates:values-positions.size,
    pairs:hits.size,trainTestPairs:overlaps.filter(h=>h.a.role.startsWith('test')!==h.b.role.startsWith('test')).length,
    overlaps};
}
console.log(JSON.stringify(auditLegacy(),null,2));
