import {readFileSync,statSync,mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {parseArgs} from 'node:util';
import {randomBytes} from 'node:crypto';
import {certify,verifyBound} from '../studio/certificate.mjs';
import {digest} from '../studio/core.mjs';
import {showcase} from '../studio/apparatus.mjs';
import {apparatus} from '../frontier/host.mjs';
import {extract} from '../frontier/bounds.mjs';
import {readJSON,sha} from '../benchmark/io.mjs';
const {positionals:[input],values}=parseArgs({allowPositionals:true,options:{
  seed:{type:'string'},budget:{type:'string'},out:{type:'string'},verify:{type:'boolean'},help:{type:'boolean'}}});
if(values.help){
  console.log('node tools/certify.mjs [edit.json] [--seed N] [--budget EVEN] [--out FOLDER]\nnode tools/certify.mjs --verify certificate.json');
}else{
  const {e,lab}=apparatus();
  const hashes={engine:sha(readFileSync('studio/engine.wasm')),reference:sha(readFileSync('studio/reference.json')),laboratory:sha(readFileSync('studio/lab.wasm'))};
  if(input&&statSync(input).size>8e6)throw Error('File too large');
  if(values.verify){
    const result=await verifyBound(e,lab,readJSON(input),hashes);
    console.log(JSON.stringify({verified:true,...extract(result)},null,2));
  }else{
    const doc=readJSON(input??'experiments/grazing-contact/experiment.json');
    const namespace=values.seed===undefined?randomBytes(4).readUInt32LE():Number(values.seed);
    const folder=values.out??'build/bound-'+namespace;
    const save=(name,obj)=>writeFileSync(join(folder,name),JSON.stringify(obj)+'\n',{flag:'wx',flush:true});
    const result=await certify(e,lab,{doc,site:showcase,hashes,budget:Number(values.budget??4800),namespace},async rec=>{
      mkdirSync(folder,{recursive:false});
      save('lock.json',rec);
      if((await digest(readJSON(join(folder,'lock.json')).frozen))!==rec.id)throw Error('Lock readback failed');
    });
    save('certificate.json',result);
    if(result.upper!==null)save('experiment.json',{...doc,targetY:doc.startY+result.accepted});
    console.log(JSON.stringify({folder,...extract(result)},null,2));
  }
}
