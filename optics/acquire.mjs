// Rebuild every optical input twice in fresh directories. A stopped render
// cannot be resumed or attested by ID alone. No target trial is available here.
import {spawnSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,writeFileSync,realpathSync,cpSync,statSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';

const fingerprint=file=>createHash('sha256').update(readFileSync(file)).digest('hex');
const load=f=>JSON.parse(readFileSync(f));
const save=(file,x)=>writeFileSync(file,JSON.stringify(x)+'\n',{flag:'wx',flush:true});
function run(tool,argv){
  const p=spawnSync(tool,argv,{stdio:'inherit'});
  if(p.error)throw p.error;
  if(p.status!==0)throw Error('Stage failed. Inspect the interrupted build, then use a new workspace.');
}
function checkMenu(dir){
  const file=join(dir,'menus.json');
  const m=load(file);
  assert.equal(m.format,'reshoot-video-menu/1');
  for(const [p,h] of Object.entries(m.inputs))assert.equal(fingerprint(p),h,'Changed input '+p);
  return fingerprint(file);
}
export function chain(dir,work){
  const menu=checkMenu(dir);
  const rows=Array.from({length:48},(_,i)=>{
    const id=String(i+1).padStart(2,'0');
    const capture=join(work,'clips',id+'.json');
    const m=load(capture);
    assert.equal(m.id,id);
    const input=join(work,'input',id+'.json');
    assert.equal(load(input).take.frozen.doc.splitY,m.split);
    const item={id,source:fingerprint(input),manifest:fingerprint(capture)};
    for(const v of ['native','stress']){
      const clip=fingerprint(join(work,'clips',id+'-'+v+'.mp4'));
      assert.equal(clip,m[v],'Clip does not match its manifest '+id);
      const path=join(work,'measurements',id+'-'+v+'.json');
      const t=load(path);
      assert.equal(t.count,144);assert.equal(t.sha256.clip,clip);
      assert.equal(t.splitY,m.split);
      item[v]={clip,measurement:fingerprint(path)};
    }
    return item;
  });
  return {format:'reshoot-optical-capture/1',menu,rows};
}
export function compare(left,right){
  assert.equal(left.menu,right.menu,'Different menus');
  assert.equal(left.rows.length,right.rows.length,'Different camera counts');
  for(const [i,row] of left.rows.entries()){
    const b=right.rows[i];
    assert.equal(row.id,b.id);
    for(const k of ['source','manifest'])assert.equal(row[k],b[k],'Different '+row.id+' '+k);
    for(const v of ['native','stress'])for(const k of ['clip','measurement'])
      assert.equal(row[v][k],b[v][k],'Different '+row.id+' '+v+' '+k);
  }
}
function build(dir,work){
  const menu=checkMenu(dir);
  mkdirSync(work);
  const source=join(work,'input'),films=join(work,'clips'),out=join(work,'measurements');
  run(process.execPath,['optics/experiment.mjs','render',dir,source]);
  run(process.env.PYTHON||'python3',['-B','tools/scene/optics_bank.py',source,films]);
  run(process.execPath,['optics/inspect.mjs',films,out]);
  const current=chain(dir,work);
  assert.equal(current.menu,menu);
  save(join(work,'complete.json'),current);
  console.log('Fresh capture complete',menu);
}
export function audit(dir,work){
  const a=chain(dir,work);
  compare(load(join(work,'complete.json')),a);
  return a;
}
function seal(dir,work,other){
  const dest=join(dir,'clips');
  if(existsSync(dest)||existsSync(join(dir,'capture.json')))throw Error('Capture already present');
  assert.notEqual(realpathSync(work),realpathSync(other));
  const a=audit(dir,work),b=audit(dir,other);
  compare(a,b);
  for(const r of a.rows)for(const v of ['native','stress']){
    for(const path of ['clips/'+r.id+'-'+v+'.mp4','measurements/'+r.id+'-'+v+'.json']){
      const u=statSync(join(work,path)),w=statSync(join(other,path));
      assert.ok(u.dev!==w.dev||u.ino!==w.ino,'Expected independent capture files');
    }
  }
  cpSync(join(work,'clips'),dest,{recursive:true,force:false,errorOnExist:true});
  for(const r of a.rows){
    assert.equal(fingerprint(join(dest,r.id+'.json')),r.manifest);
    for(const v of ['native','stress'])assert.equal(fingerprint(join(dest,r.id+'-'+v+'.mp4')),r[v].clip);
  }
  save(join(dir,'capture.json'),a);
  compare(a,load(join(dir,'capture.json')));
  console.log('Verified independent builds of all 96 movies and frame series.');
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const [command,dir,work,other]=process.argv.slice(2);
  if(!work)throw Error('Expected build, seal or verify, a menu folder and a working directory');
  if(command==='build')build(dir,work);
  else if(command==='seal')seal(dir,work,other);
  else if(command==='verify'){
    compare(load(join(dir,'capture.json')),audit(dir,work));
    console.log('Fresh render and decode agree with archived fingerprints.');
  }else throw Error('Unknown command');
}
