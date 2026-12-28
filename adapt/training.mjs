import {gunzipSync} from 'node:zlib';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {calibrate} from '../studio/probing.mjs';
import {inversion,basis,fit} from './estimator.mjs';

export const methods=['contrast','random','uncertainty','disagreement','median','drift','repeat'];
export const archive='frontier/results/discovery.jsonl.gz';
export function fitArchive(e){
  const all=Object.fromEntries(methods.map(m=>[m,[]])),passed=[],uncorrected=[];
  const count=Object.fromEntries(methods.map(m=>[m,0]));
  let menu,states;
  const log=gunzipSync(readFileSync(archive)).toString().trimEnd().split('\n');
  for(const line of log){
    const t=JSON.parse(line)[1];
    if(t.type==='menu'){menu=t;assert.equal(menu.profile,'C1');states={}}
    else if(t.type==='controls'){
      assert.equal(t.i,menu.i);
      const controls=t.base.map(r=>r.readout);
      states[t.s]={controls,cal:calibrate(e,menu.doc,controls)};
    }else if(t.type==='nomination'){
      Object.assign(states[t.s],{history:t.history,choices:t.choices});
    }else if(t.type==='result'&&methods.includes(t.method)){
      assert.equal(menu.i,t.i);
      const m=t.method,s=states[t.s],shot=s.history[m].shot,target=s.choices[m].target;
      const input={doc:menu.doc,cal:s.cal,controls:s.controls,shot};
      const diagnostic=inversion(input);
      const group=t.audit.filter(r=>r.target===target);
      assert.equal(t.cost,60);assert.equal(group.length,24);assert.equal(t.extra.length,3);
      count[m]+=t.cost;
      // One training weight for each unique command, including the
      // nominated command with its 24 fresh observations.
      for(const shots of [group,...t.extra.map(r=>[r])]){
        const y=shots[0].target;
        const truth=shots.filter(r=>r.readout.gate!==menu.predicted).length/shots.length;
        const row=[basis(input,diagnostic,y),truth];
        all[m].push(row);
        if(m==='contrast'){
          if(t.passed)passed.push(row);
          uncorrected.push([basis(input,inversion(input,false),y),truth]);
        }
      }
    }
  }
  for(const m of methods){assert.equal(count[m],30720);assert.equal(all[m].length,2048)}
  assert.equal(passed.length,447*4);
  return {costPerMethod:30720,models:Object.fromEntries(
    Object.entries({...all,discoveries:passed,uncorrected}).map(([k,rows])=>[k,fit(rows)]))};
}
