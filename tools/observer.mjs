// Decode a local, silent or muted video. This reader receives no labels,
// trial metadata, seed or simulated motion. The split is a board setting.
import {spawn} from 'node:child_process';
import {readFileSync,statSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {parseArgs} from 'node:util';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {calibrateCamera,scanner,pixels} from '../studio/vision.mjs';

const sha=b=>createHash('sha256').update(b).digest('hex');
const wasm=readFileSync('studio/reader.wasm');
export async function decode(video,frame,limit=144,filter=''){
  const path=resolve(video),st=statSync(path);
  if(!st.isFile()||st.size>100e6)throw Error('Use a local clip smaller than 100 MB');
  const args=['-nostdin','-v','error','-threads','1','-protocol_whitelist','file,pipe','-i',path,
    '-an','-sn','-dn','-vf','scale=1052:544:flags=area'+filter,'-frames:v',String(limit),
    '-threads','1','-f','rawvideo','-pix_fmt','rgba','pipe:1'];
  const proc=spawn(process.env.FFMPEG_PATH||'ffmpeg',args,{stdio:['ignore','pipe','pipe']});
  let error='';
  proc.stderr.on('data',s=>{if(error.length<1000)error+=s});
  const completion=new Promise((ok,fail)=>{proc.once('error',fail);proc.once('close',ok)});
  completion.catch(()=>{});
  const buffer=Buffer.alloc(pixels);
  let offset=0,n=0;
  try{
    for await (const part of proc.stdout){
      let start=0;
      while(start<part.length){
        const count=Math.min(pixels-offset,part.length-start);
        part.copy(buffer,offset,start,start+count);
        offset+=count;start+=count;
        if(offset===pixels){frame(buffer,n++);offset=0}
      }
    }
    const code=await completion;
    if(code||offset||n===0)throw Error(error||'No complete video frames');
  }finally{if(proc.exitCode===null)proc.kill()}
  return n;
}
export async function observe(video,splitY,filter=''){
  const cal=readFileSync('studio/data/optics.json');
  const tool=scanner(wasm,JSON.parse(cal));
  const count=await decode(video,rgba=>tool.add(rgba),144,filter);
  const result=tool.done(splitY);
  return {...result,count,sha256:{clip:sha(readFileSync(video)),calibration:sha(cal),reader:sha(wasm)}};
}
async function run(){
  const {values:v,positionals:files}=parseArgs({allowPositionals:true,options:{
    split:{type:'string'},out:{type:'string'},calibrate:{type:'boolean'},help:{type:'boolean'}}});
  if(v.help){console.log('node tools/observer.mjs CLIP.mp4 --split -29 --out report.json\nUse --split=-29 when the value is negative.');return}
  if(!v.out)throw Error('Choose an unused --out file');
  const save=o=>writeFileSync(v.out,JSON.stringify(o,null,2)+'\n',{flag:'wx'});
  if(v.calibrate){
    await decode('studio/media/source.mp4',rgb=>save(calibrateCamera(wasm,rgb)),1);return;
  }
  if(files.length!==1||!v.split)throw Error('Expected a camera clip and --split=Y');
  const {frames,...result}=await observe(files[0],Number(v.split));
  save({...result,frames});console.log(JSON.stringify(result));
  if(!result.choice)process.exitCode=2;
}
if(process.argv[1]===fileURLToPath(import.meta.url))await run();
