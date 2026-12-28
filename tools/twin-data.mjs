// Build the public case catalog entirely from records written before the
// scored outcomes. The chosen opening layout is a documented illustration.
import {readFileSync,writeFileSync} from 'node:fs';
import {readJSON,sha,replayFile} from '../benchmark/io.mjs';
import {apparatus} from '../frontier/host.mjs';
import {openTwins,runProbe,runTarget} from '../studio/twins.mjs';
const root='frontier/results/';
const read=f=>readJSON(root+f+'.json');
const spec=read('lock'),study=read('summary'),weights=read('models');
const replication=readJSON('frontier/replication/summary.json');
if(sha(readFileSync(root+'models.json'))!==study.weightsHash||spec.lock!==study.lock||study.smoke||replication.smoke)
  throw Error('Missing study lock');
const entries=[],archive=[];
let entry;
replayFile(root,study.ledgers.transfer,r=>{
  if(r.profile!=='C2')return;
  if(r.type==='testMenu'){
    entry={index:r.index,targets:r.targets.map(t=>t[0]),p:r.targets.map(()=>[])};
    entries.push(entry);archive.push([[],[]]);
  }
  if(r.type==='query'&&r.s===-1){
    entry.sourceKey=r.base[0].key;entry.sourceY=r.base[0].readout.exitY;
    entry.query=r.queries.contrast;
  }
  if(r.type==='predictions')r.forecasts.forEach((t,j)=>entry.p[j].push(t.forecasts.contrast.p));
  if(r.type==='evaluation')archive[entry.index][+(r.s===1)]=r.data;
});
if(entries.length!==spec.cfg.testLayouts)throw Error('Catalog incomplete');
const catalog={lock:study.lock,hashes:spec.hashes,modelHash:study.weightsHash,domain:spec.cfg.testDomain,
  count:entries.length,entries,models:{contrast:weights.contrast,repeat:weights.repeat}};
const {e,lab}=apparatus();
const noop=async()=>{};
let verified=0;
for(const row of entries){
  const t=openTwins(e,lab,catalog,row.index);
  const probe=await runProbe(t,catalog,t.options.contrast,noop);
  const j=row.index===28?4:row.index%row.targets.length;
  const {record}=await runTarget(t,probe,row.targets[j],row.index%3,noop);
  record.test.records.forEach((shot,k)=>{
    const {target,...archived}=archive[row.index][k][j*3+row.index%3];
    if(JSON.stringify(shot)!==JSON.stringify(archived))throw Error('Measured crossing changed');
    verified++;
  });
}
console.log(entries.length,'layouts, all Contrast forecasts and',verified,'sample trajectories verified');
const brief={study,replication,bounds:read('certificates')};
for(const [file,data] of Object.entries({'twins.json':catalog,'frontier.json':brief}))
  writeFileSync('studio/data/'+file,JSON.stringify(data)+'\n');
