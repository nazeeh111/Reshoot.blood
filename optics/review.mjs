// Cross-reference every archived frame, decoder observation, named clip,
// metadata file and scoring row.
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {readJSON,sha} from '../benchmark/io.mjs';
import {interpret} from '../studio/vision.mjs';

const results=readJSON('optics/results/scores.json');
const raw=gunzipSync(readFileSync('optics/results/tracks.jsonl.gz'));
assert.equal(sha(raw),results.header.tracks);
const tracks=raw.toString().trimEnd().split('\n').map(line=>JSON.parse(line));
assert.equal(tracks.length,96);
for(const variant of ['native','stress']){
  const unique=new Set();
  for(const [index,r] of results.values.entries()){
    const dir='optics/clips/'+r.id;
    const recorded=readJSON(dir+'.json');
    const film=sha(readFileSync(dir+'-'+variant+'.mp4'));
    const {sha256,count,...sample}=tracks[2*index+Number(variant==='stress')];
    assert.equal(count,144);
    unique.add(film);
    assert.deepEqual(sample,interpret(sample.frames,r.split));
    assert.equal(sample.choice,r[variant].observed);
    assert.equal(recorded.id,r.id);assert.equal(recorded.split,r.split);
    assert.equal(sha256.clip,film);assert.equal(recorded[variant],film);
    assert.equal(r[variant].sha,film);
  }
  console.log(variant,unique.size,'unique encodings out of',results.values.length,'takes');
}
console.log('Verified both video encodings and original measurements');
