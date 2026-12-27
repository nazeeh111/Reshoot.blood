// Extract an inspectable replay for every confirmed Drift bracket result.
// Pick the first correctly directed pair, retain its ordinal, then check
// the full simulation against the two independent sensor readouts.
import {readJSON,engine,replayFile} from '../benchmark/io.mjs';
import {layout} from '../benchmark/layouts.mjs';
import {acquire} from '../studio/apparatus.mjs';
import {rigs,canonical} from '../studio/core.mjs';
import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const root='benchmark/results',e=engine();
const summary=readJSON(root+'/summary.json');
const entries=[];
let current,nominee,shots;
replayFile(root,summary.receipts.drift,row=>{
  if(row.kind==='freeze'){current=row;shots=[]}
  if(row.kind==='nominate')nominee=row;
  if(row.stage==='confirm')shots.push(row);
  if(row.kind!=='verdict'||!row.confirmed)return;
  const {doc,id,predicted}=current;
  const {site}=layout(summary.spec.test,...id.split('-').map(Number));
  const edit={...doc,targetY:nominee.target};
  const arms=shots.find(x=>x.target===doc.startY&&x.readout.gate===predicted&&
    shots.some(y=>y.target===edit.targetY&&y.tag===x.tag&&y.readout.gate===3-predicted));
  assert.ok(arms);
  const pair=shots.filter(r=>r.tag===arms.tag).sort((a,b)=>+(a.target!==doc.startY)- +(b.target!==doc.startY));
  assert.equal(pair.length,2);
  const samples=pair.map((r,i)=>{
    const {readout,control}=acquire(e,i?edit:doc,rigs.A,site,r.key,true);
    assert.equal(canonical(readout),canonical(r.readout));
    assert.equal(control.ok,true);
    return {seed:r.key,gate:r.readout.gate,exit:r.readout.exitY,arrival:r.readout.arrival,ordinal:r.ordinal};
  });
  entries.push({id,doc:edit,site,forward:row.forward,pair:arms.tag+1,samples});
});
assert.equal(entries.length,summary.methods.drift.confirmed);
entries.sort((a,b)=>Math.abs(a.doc.targetY-a.doc.startY)-Math.abs(b.doc.targetY-b.doc.startY));
writeFileSync('studio/data/cases.json',JSON.stringify({lockId:summary.lockId,entries})+'\n');
console.log('Reconstructed',entries.length,'cases,',entries.length*2,'sensor records.');
console.log(entries[0]);
