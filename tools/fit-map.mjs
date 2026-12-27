import { readFileSync,writeFileSync } from 'node:fs';
import {Engine,random,normal,round} from '../studio/core.mjs';

const engine=new Engine(readFileSync(new URL('../studio/engine.wasm',import.meta.url)));
const rng=random(71281);
const table=[], raw=['offset_mm,repeat,contact_dx,contact_dy,ux,uy'];
const n=48;
for(let d=10;d<=28;d++){
  const sum=[0,0,0,0];
  for(let i=0;i<n;i++){
    const z=()=>normal(rng);
    const v=[222,0,d,-29,840,600,2400];
    const dev=[0,z()*.21,z()*.16,z()*.3,z()*.08,25.94+z()*.03,.64+z()*.024,.48,.061,1];
    const o=engine.roll(v,dev);
    const speed=Math.sqrt(2*v[4]*Math.max(0,o.hitX-32));
    const row=o.contact?[o.hitX-v[0],o.hitY,o.vx/speed,o.vy/speed]:[0,0,1,0];
    raw.push([d,i,...row.map(x=>round(x,10))].join(','));
    row.forEach((x,j)=>sum[j]+=x);
  }
  table.push(...sum.map(x=>round(x/n,10)));
}
writeFileSync(new URL('../studio/reference.json',import.meta.url),JSON.stringify({format:'transfer/1',source:'level simulator',seed:71281,n:n*19,table},null,2)+'\n');
writeFileSync(new URL('../benchmark/reference.csv',import.meta.url),raw.join('\n')+'\n');
console.log('Reference fit:',raw.length-1,'simulated rolls.');
