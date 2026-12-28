import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {readJSON,sha} from '../benchmark/io.mjs';
import {apparatus} from '../frontier/host.mjs';
import {verifiedBlock,blockRecord,verifyBlockFile} from '../studio/proof.mjs';
import {choiceMarkup} from '../studio/choiceview.mjs';

const root='experiments/probe-choice/results/',table=readJSON('studio/data/choice.json');
const {e,lab}=apparatus();
const app={e,lab,choice:table,twins:readJSON('studio/data/twins.json')};
const load=name=>JSON.parse(gunzipSync(readFileSync(root+name+'.json.gz')));
const forecasts=load('forecasts'),trials=load('trials');

test('100 visible columns correspond to every published randomized block, including misses',()=>{
  assert.deepEqual(table.summary,readJSON(root+'summary.json'));
  assert.equal(table.rows.length,100);
  let full=0,miss=0;
  for(const [i,r] of table.rows.entries()){
    const base=forecasts.frozen.blocks[i],test=trials[i];
    assert.equal(sha(JSON.stringify([base,test])),r.id);
    assert.deepEqual(r.outcomes,test.outcomes.map(t=>[t.near,t.far,t.source,t.edit,+t.rescued]));
    const d=base.twins[1],responses=test.tests[1];
    const pair=responses.find(t=>t.y===35.75).readout.gate===2&&responses.find(t=>t.y===27).readout.gate===1;
    if(pair&&d.far.p<=.10){miss++;if(d.near.p>=.90)full++}
  }
  assert.deepEqual([full,miss],[84,86]);
  for(const side of [0,1]){
    const content=choiceMarkup({stage:2,side,i:0,frame:99},table);
    assert.equal(content.match(/class="block-mark"/g).length,100);
    assert.equal(content.match(/tabindex="0"/g).length,1);
    assert.doesNotMatch(content,/undefined|NaN|\[object Object\]/);
  }
});

test('a saved block restores all commands and rejects changed measurements, scores or model IDs',async()=>{
  const indices=[0,99,table.rows.findIndex(r=>!r.outcomes[1][4])];
  for(const i of indices){
    const b=await verifiedBlock(app,i);
    assert.deepEqual(b.record,[forecasts.frozen.blocks[i],trials[i]]);
    const record=blockRecord(table,i,b.record);
    assert.equal(await verifyBlockFile(app,record),i);
    assert.ok(b.clips[0][27].trace.length===4802);
    for(const edit of [
      t=>t.records[1].outcomes[0].source=0,t=>t.records[0].twins[1].far.p=.5,
      t=>t.records[1].tests[1][0].readout.y+=.1,t=>t.study='stale'
    ]){
      const fake=structuredClone(record);edit(fake);
      await assert.rejects(verifyBlockFile(app,fake),/differs/);
    }
  }
  await assert.rejects(verifiedBlock(app,100),/Unknown/);
  const fake=structuredClone(table);fake.rows[0].id='wrong';
  await assert.rejects(verifiedBlock({...app,choice:fake},0),/fingerprint/);
});
