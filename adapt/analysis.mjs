// Layout-paired analysis. Bootstrap draws use a distinct analysis-only
// allocation. The 16-block sign distribution is enumerated exactly.
import {mean,round} from '../studio/core.mjs';
import {stream} from '../studio/streams.mjs';
import {draw} from '../studio/twinrig.mjs';
import assert from 'node:assert/strict';

export function signProbability(values){
  assert.equal(values.length,320);
  const d=Array.from({length:16},(_,i)=>mean(values.slice(i*20,i*20+20)));
  const observed=Math.abs(d.reduce((s,x)=>s+x,0));
  let hits=0;
  for(let mask=0;mask<65536;mask++){
    let statistic=0;
    for(let j=0;j<16;j++)statistic+=mask&(1<<j)?d[j]:-d[j];
    hits+=Number(Math.abs(statistic)>=observed-1e-12);
  }
  return hits/65536;
}
export function adjust(rows){
  const sorted=[...rows].sort((a,b)=>a.p-b.p);
  let current=0;
  for(const [i,t] of sorted.entries()){
    current=Math.max(current,Math.min(1,t.p*(rows.length-i)));t.adjusted=current;
  }
  return rows;
}
export function bootstrap(values,trial){
  assert.equal(values.length,320);
  const result=[];
  for(let k=0;k<4000;k++){
    let total=0;
    const address=draw(11,trial,9,Math.floor(k/64),k%64);
    for(let lane=0;lane<4;lane++){
      const rng=stream(address,lane);
      for(let j=0;j<80;j++)total+=values[Math.floor(rng()*320)];
    }
    result.push(total/320);
  }
  result.sort((a,b)=>a-b);
  return [result[99],result[3900]].map(v=>round(v,9));
}
export function scoreLayout(forecasts,labels,predicted){
  assert.equal(forecasts.length,12);assert.equal(labels.length,36);
  const result={};
  for(const key of Object.keys(forecasts[0].p)){
    let n=0,brier=0,hits=0,errors=0;
    for(const [j,row] of forecasts.entries()){
      const p=row.p[key];
      assert.ok(Number.isFinite(p)&&p>=0&&p<=1);
      for(let i=0;i<3;i++){
        const label=labels[j*3+i];
        assert.equal(label.y,row.target);assert.ok([1,2].includes(label.gate));assert.equal(label.rep,i);
        const target=Number(label.gate!==predicted);
        brier+=(p-target)**2;hits+=+(Number(p>=.5)===target);
        errors+=Number((p<=.10&&target===1)||(p>=.90&&target===0));n++;
      }
    }
    result[key]={brier:brier/n,accuracy:hits/n,confidentMisses:errors};
  }
  return result;
}
export function compare(layouts){
  const contrasts=[],metrics={};
  for(const name of ['C2','B']){
    const set=layouts[name];
    assert.equal(set.length,320);
    const all={};
    for(const m of Object.keys(set[0].loss)){
      const rows=set.map(r=>r.loss[m]);
      all[m]={brier:round(mean(rows.map(t=>t.brier)),9),accuracy:round(mean(rows.map(t=>t.accuracy)),9),
        confidentMisses:rows.reduce((s,v)=>s+v.confidentMisses,0)};
    }
    metrics[name]=all;
    for(const control of ['random','uncertainty','disagreement']){
      const gaps=set.map(t=>t.loss[control].brier-t.loss.contrast.brier);
      contrasts.push({installation:name,control,meanGain:round(mean(gaps),9),interval:bootstrap(gaps,contrasts.length),p:signProbability(gaps)});
    }
  }
  return {metrics,contrasts:adjust(contrasts)};
}
