// Offline edition. Inline only our named modules, rendered optics, fonts,
// reference coefficients, study summary and the Blood module. No network.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {dirname} from 'node:path';
const file=process.argv[2]??'build/Reshoot.blood.html';
const read=name=>readFileSync('studio/'+name,'utf8');
const url=(name,mime)=>'data:'+mime+';base64,'+readFileSync('studio/'+name).toString('base64');
let html=read('index.html');
const style=read('theme.css').replaceAll(/url\((fonts\/[\w-]+\.ttf)\)/g,(_,f)=>'url('+url(f,'font/ttf')+')');
html=html.replace('<link rel="stylesheet" href="theme.css">','<style>'+style+'</style>')
  .replaceAll('"mark.svg"','"'+url('mark.svg','image/svg+xml')+'"');
const entries=['data/transfer.json','data/choice.json','reader.wasm','data/optics.json','data/cameras.json',
  ...['rerun','source-1','probe-1','probe-2','test-1','test-2','02-native','02-stress'].map(k=>'media/'+k+'.mp4'),
  'lab.wasm','data/twins.json','data/frontier.json','data/grazing.json','engine.wasm','media/source.mp4','reference.json','data/reel.json','data/study.json','data/weights.json','data/cases.json',
  ...['ball','chute','pin','plate','post'].map(x=>'media/'+x+'.webp')];
const assets=Object.fromEntries(entries.map(f=>[f,url(f,f.endsWith('wasm')?'application/wasm':f.endsWith('webp')?'image/webp':f.endsWith('mp4')?'video/mp4':'application/json')]));
const sources={};
function add(module){
  if(sources[module])return;
  if(!/^[a-z]+\.mjs$/.test(module))throw Error('Unexpected path '+module);
  const source=read(module);
  const js=source.replace(/from\s+['"]\.\/([\w-]+\.mjs)['"]/g,(_,dep)=>{
    add(dep);return 'from "reshoot:'+dep+'"';
  });
  if(/import\s+['"]/.test(js))throw Error('Unsupported side-effect import');
  sources[module]=js;
}
add('app.mjs');
const mapping=Object.fromEntries(Object.entries(sources).map(([k,s])=>['reshoot:'+k,'data:text/javascript;base64,'+Buffer.from(s).toString('base64')]));
const notices=['LICENSE.txt','fonts/blood-LICENSE.txt','fonts/publicsans-LICENSE.txt','fonts/ibmplexmono-LICENSE.txt'].map(read).join('\n');
html=html.replace('</body>',()=>'<template id="licenses"><pre>'+notices.replaceAll('&','&amp;').replaceAll('<','&lt;')+'</pre></template></body>');
const block='<script>window.reshootFiles='+JSON.stringify(assets)+';</script>\n'+
  '<script type="importmap">'+JSON.stringify({imports:mapping})+'</script>\n'+
  '<script type="module">import "reshoot:app.mjs";</script>';
html=html.replace('<script type="module" src="app.mjs"></script>',()=>block);
mkdirSync(dirname(file),{recursive:true});
writeFileSync(file,html);
console.log(file,Buffer.byteLength(html),'bytes');
