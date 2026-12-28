import test from 'node:test';
import assert from 'node:assert/strict';
import {gunzipSync} from 'node:zlib';
import {readFileSync} from 'node:fs';
import {readJSON,sha} from '../benchmark/io.mjs';
import {interpret} from '../studio/vision.mjs';
import {relativeMarkers} from '../studio/markers.mjs';
import {invalidControls} from '../optics/forecast.mjs';

const root='optics/transfer/';
const lines=k=>gunzipSync(readFileSync(root+k+'.jsonl.gz')).toString().trimEnd().split('\n').map(v=>JSON.parse(v));
const plan=readJSON(root+'menus.json'),pred=readJSON(root+'predictions.json');
const scores=readJSON(root+'report.json'),trials=lines('outcomes'),measured=lines('tracks');
test('the optical forecast is traceable to 96 named movies and independent of test commands',()=>{
  assert.equal(pred.id,sha(JSON.stringify(pred.frozen)+'\n'));
  assert.equal(pred.id,scores.forecast);
  assert.equal(pred.frozen.menus,sha(readFileSync(root+'menus.json')));
  assert.equal(pred.frozen.tracks,sha(gunzipSync(readFileSync(root+'tracks.jsonl.gz'))));
  assert.equal(scores.outcomes,sha(gunzipSync(readFileSync(root+'outcomes.jsonl.gz'))));
  assert.equal(measured.length,96);
  let rejected=0;
  for(const [j,r] of measured.entries()){
    const n=Math.floor(j/2),i=Math.floor(j/4),stress=j%2;
    const m=plan.layouts[i],v=stress?'stress':'native';
    const id=String(n+1).padStart(2,'0');
    assert.equal(sha(readFileSync(root+'clips/'+id+'-'+v+'.mp4')),r.sha256.clip);
    assert.ok(m.targets.every(t=>t.targetY!==m.probe));
    const raw=interpret(r.frames,r.splitY),a=relativeMarkers(r.frames,r.splitY);
    assert.equal(a.choice,trials[i].probes[n%2].gate);
    assert.equal(raw.choice,stress?0:a.choice);
    for(const decision of Object.values(invalidControls(r.frames,r.splitY))){
      assert.equal(decision,0);rejected++;
    }
  }
  assert.equal(rejected,480);
});
test('recount all 1,728 future releases, including every observation fallback and loss',()=>{
  let count=0,discordant=0;
  const losses=Object.fromEntries(pred.frozen.methods.map(m=>[m,{total:0,square:0,correct:0}]));
  for(const [i,b] of trials.entries()){
    assert.equal(b.index,i);
    const frozen=pred.frozen.records[i];
    assert.equal(frozen.length,2);
    let gap=0;
    for(const c of b.commands){
      if(c.arms[0].gate!==c.arms[1].gate)discordant++;
      for(const [k,obs] of c.arms.entries()){
        count++;
        assert.ok(obs.control.ok);
        const item=frozen[k].targets.find(v=>v.target===c.y);
        assert.deepEqual(item.forecasts.originalStress,item.forecasts.unchanged);
        const outcome=Number(b.predicted!==obs.gate);
        for(const [method,r] of Object.entries(item.forecasts)){
          const l=losses[method],cost=(r.p-outcome)**2;
          l.total+=cost;l.correct+=Number((r.p>=.5)===Boolean(outcome));
          for(let t=0;t<6;t++)l.square+=(r.path[t]-obs.path[t])**2;
          if(method==='originalStress')gap+=cost;
          if(method==='revisedStress')gap-=cost;
        }
      }
    }
    assert.ok(gap>0);
  }
  assert.deepEqual([count,discordant],[1728,185]);
  for(const [key,r] of Object.entries(losses)){
    const expected=scores.scores[key];
    assert.ok(Math.abs(r.total/count-expected.brier)<1e-8);
    assert.ok(Math.abs(r.correct/count-expected.accuracy)<1e-8);
    assert.ok(Math.abs(Math.sqrt(r.square/(6*count))-expected.rmse)<1e-6);
  }
});
