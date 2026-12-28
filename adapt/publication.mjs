// This is used only to record this repository's original prospective
// run. Public reproductions run from local files without credentials.
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import assert from 'node:assert/strict';

const repository='nazeeh111/Reshoot.blood';
const root='adapt/results';
const paths={model:'model.json',predictions:'predictions.json.gz'};
const sha=data=>createHash('sha256').update(data).digest('hex');
const live=route=>JSON.parse(execFileSync('gh',['api','repos/'+repository+route],{maxBuffer:16e6}));
const git=(...args)=>execFileSync('git',args,{maxBuffer:48e6});
const raw=(stage,b)=>stage==='model'?b:gunzipSync(b);
const filename=stage=>stage+'-publication.json';
export function publication(dir,stage,envelope){
  const row=JSON.parse(readFileSync(join(dir,filename(stage))));
  const artifact=readFileSync(join(dir,paths[stage]));
  assert.equal(row.repo,repository);assert.equal(row.stage,stage);
  assert.equal(row.file,root+'/'+paths[stage]);
  assert.equal(row.id,envelope.id);
  assert.equal(row.bytes,sha(artifact));
  assert.equal(sha(JSON.stringify(envelope.frozen)+'\n'),row.id);
  assert.match(row.commit,/^[a-f0-9]{40}$/);assert.match(row.blob,/^[a-f0-9]{40}$/);
  assert.ok(Number.isFinite(Date.parse(row.checkedUTC)));
  return row;
}
export function record(stage){
  if(!Object.hasOwn(paths,stage))throw Error('Expected model or predictions');
  const repositoryState=live('');
  assert.equal(repositoryState.private,false);
  const head=git('rev-parse','HEAD').toString().trim(),published=live('/commits/main');
  assert.equal(published.sha,head);
  const file=root+'/'+paths[stage];
  const report=live('/contents/'+file+'?ref='+head);
  const blob=git('rev-parse',head+':'+file).toString().trim();
  assert.equal(report.sha,blob);
  const bytes=readFileSync(file);
  assert.ok(bytes.equals(git('show',head+':'+file)));
  const artifact=JSON.parse(raw(stage,bytes));
  assert.equal(artifact.id,sha(JSON.stringify(artifact.frozen)+'\n'));
  const model=stage==='model'?artifact:JSON.parse(readFileSync(root+'/model.json'));
  for(const [k,v] of Object.entries(model.frozen.inputs))assert.equal(sha(git('show',head+':'+k)),v,k);
  if(stage==='predictions'){
    const first=publication(root,'model',model);
    assert.equal(artifact.frozen.plan,model.id);
    assert.equal(published.parents[0].sha,first.commit);
  }
  const row={repo:repository,stage,file,commit:head,blob,id:artifact.id,bytes:sha(bytes),
    commitUTC:published.commit.committer.date,checkedUTC:new Date().toISOString()};
  writeFileSync(join(root,filename(stage)),JSON.stringify(row,null,2)+'\n',{flag:'wx',flush:true});
  assert.deepEqual(row,publication(root,stage,artifact));
  console.log('Verified public',stage,row.commit,row.id);
}
if(process.argv[1]===fileURLToPath(import.meta.url))record(process.argv[2]);
