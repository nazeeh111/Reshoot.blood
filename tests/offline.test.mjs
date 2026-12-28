import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';

test('offline edition bundles the entire import graph and each binary input byte for byte',()=>{
  const dir=mkdtempSync(join(tmpdir(),'reshoot-bundle-'));
  try{
    const path=join(dir,'local.html');
    execFileSync(process.execPath,['tools/standalone.mjs',path]);
    const html=readFileSync(path,'utf8');
    const assets=JSON.parse(html.match(/window\.reshootFiles=(.+?);<\/script>/)[1]);
    const imports=JSON.parse(html.match(/<script type="importmap">(.+?)<\/script>/)[1]).imports;
    const payload=url=>Buffer.from(url.split(',')[1],'base64');
    const required=new Set(['reader.wasm','engine.wasm','lab.wasm','reference.json','data/grazing.json',
      'data/cases.json','data/twins.json','data/study.json','data/reel.json','data/frontier.json','data/weights.json',
      'data/optics.json','data/cameras.json','data/choice.json','data/transfer.json',...['ball','plate','post','pin','chute'].map(f=>'media/'+f+'.webp'),
      ...JSON.parse(readFileSync('studio/data/cameras.json')).entries.map(x=>x.asset)]);
    for(const k of required)assert.ok(assets[k],k);
    for(const [k,url] of Object.entries(assets)){
      const b=payload(url);assert.deepEqual(b,readFileSync('studio/'+k),k);
      if(k.endsWith('.wasm'))assert.ok(WebAssembly.validate(b));
    }
    assert.ok(imports['reshoot:app.mjs']);
    for(const [name,url] of Object.entries(imports)){
      const src=payload(url).toString();
      const original=readFileSync('studio/'+name.slice(8),'utf8');
      const mapped=original.replace(/from\s+['"]\.\/([\w-]+\.mjs)['"]/g,(_,dep)=>{
        assert.ok(Object.hasOwn(imports,'reshoot:'+dep),dep);
        return 'from "reshoot:'+dep+'"';
      });
      assert.equal(src,mapped,name);
      assert.doesNotMatch(src,/from ['"]\.{1,2}\//);
    }
    assert.doesNotMatch(html,/<script[^>]+src=|<link rel="stylesheet"|url\(fonts\//);
    assert.ok(html.includes('reshoot:readerview.mjs'));
  }finally{rmSync(dir,{recursive:true,force:true})}
});
