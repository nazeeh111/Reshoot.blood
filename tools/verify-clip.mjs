// Recheck the exported decision over its recorded frame features. Pixel
// authenticity and independent decoding are separate questions.
import {readFileSync,statSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {interpret} from '../studio/vision.mjs';
import {relativeMarkers} from '../studio/markers.mjs';

const fingerprint=path=>createHash('sha256').update(readFileSync(path)).digest('hex');
function check(b,text){if(!b)throw Error(text)}
export function verifyClip(report,video){
  const {count,sha256,...r}=report;
  const revised=r.format==='reshoot-optical/2';
  check(revised||r.format==='reshoot-optical/1','Unrecognized pixel format');
  check(count===144&&Array.isArray(r.frames)&&r.frames.length===count,'Missing camera frames');
  const fields=['score','light','upper','lower',...(revised?['topLuma','bottomLuma']:[])];
  const pair=(a,b)=>(a===null&&b===null)||(Number.isFinite(a)&&Number.isFinite(b));
  for(const [i,f] of r.frames.entries()){
    check(f.frame===i&&f.ms===Math.round(i*1000/60*1000)/1000&&fields.every(k=>Number.isFinite(f[k]))&&
      pair(f.x,f.y)&&pair(f.postX,f.postY),'Invalid optical frame '+i);
  }
  check(sha256?.reader===fingerprint('studio/reader.wasm')&&sha256.calibration===fingerprint('studio/data/optics.json'),
    'Reader or calibration mismatch');
  if(revised)check(sha256.markers===fingerprint('studio/markers.mjs')&&
    sha256.interpreter===fingerprint('studio/vision.mjs'),'Changed marker interpreter');
  check(/^[a-f0-9]{64}$/.test(sha256.clip),'Missing movie fingerprint');
  if(video)check(sha256.clip===fingerprint(video),'Different movie');
  const expected=(revised?relativeMarkers:interpret)(r.frames,r.splitY);
  check(isDeepStrictEqual(r,JSON.parse(JSON.stringify(expected))),'Optical decision differs from reported samples');
  return {decisionVerified:true,matchedClip:!!video,reader:r.format,gate:['unresolved','A','B'][r.choice],
    frameCount:count,issues:r.issues};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const [path,video]=process.argv.slice(2);
  if(!path||path==='--help'){
    console.log('node tools/verify-clip.mjs REPORT.json [CLIP.mp4]');
    process.exitCode=path?0:1;
  }else{
    check(statSync(path).size<2e6,'Oversized camera report');
    console.log(JSON.stringify(verifyClip(JSON.parse(readFileSync(path)),video)));
  }
}
