// A compressed indicator can gain brightness long before its green
// chroma changes. Use separate timing and identity observations.
import {interpret,width,pixels} from './vision.mjs';

const median=xs=>[...xs].sort((a,b)=>a-b)[Math.floor(xs.length/2)];
const channels=['light','upper','lower','topLuma','bottomLuma'];
export function lampSamples(rgba){
  if(rgba.length!==pixels)throw Error('Expected M1 RGBA data');
  const lamp=y=>{
    let sum=0;
    for(let v=y-2;v<=y+2;v++)for(let u=892;u<=896;u++){
      const i=4*(v*width+u);
      sum+=(rgba[i]+2*rgba[i+1]+rgba[i+2])/4;
    }
    return Math.round(sum*4)/100;
  };
  return {topLuma:lamp(56),bottomLuma:lamp(458)};
}
export function markerLevels(frames){
  if(frames.length<24)throw Error('Need the pre-release calibration interval');
  return Object.fromEntries(channels.map(k=>{
    const v=frames.slice(0,24).map(f=>f[k]);
    if(!v.every(Number.isFinite))throw Error('Incomplete lamp measurements');
    const off=median(v);
    const noise=median(v.map(x=>Math.abs(x-off)));
    const color=k==='upper'||k==='lower';
    const floor=color?10:k==='light'?145:115;
    const rise=color?30:k==='light'?60:45;
    return [k,{off,noise,cut:Math.max(floor,off+Math.max(rise,noise*9))}];
  }));
}

export function relativeMarkers(frames,splitY){
  // Coordinate pairs are atomic. A missing Y must never become zero in
  // interpolation. Any malformed marker sample invalidates the decision.
  const validPair=(a,b)=>(a===null&&b===null)||(Number.isFinite(a)&&Number.isFinite(b));
  const fault=frames.length<24||frames.some(f=>!channels.every(k=>Number.isFinite(f[k]))||
    !validPair(f.x,f.y)||!validPair(f.postX,f.postY)||!Number.isFinite(f.ms)||!Number.isFinite(f.score));
  if(fault){
    const result=interpret([],splitY);
    return {...result,format:'reshoot-optical/2',issues:['Incomplete marker or position samples'],
      levels:null,colorGate:0,frames};
  }
  const levels=markerLevels(frames);
  const on=(f,k)=>f[k]>levels[k].cut;
  // Apply exactly the original timing, ambiguity, kinematic and post checks.
  // The interpreter sees only Boolean lamp states. Publish the original samples.
  const norm=frames.map(f=>({...f,light:on(f,'light')?255:0,
    upper:on(f,'topLuma')?255:0,lower:on(f,'bottomLuma')?255:0}));
  const result=interpret(norm,splitY);
  if(levels.light.off>140||levels.upper.off>0||levels.lower.off>0||
    levels.topLuma.off>110||levels.bottomLuma.off>110||
    channels.some(k=>levels[k].noise>8||frames.slice(0,24).some(f=>on(f,k))))
    result.issues.push('Unstable initial marker levels');
  // One green latch must persist for the final 8 frames. The other
  // channel must remain off throughout. Reject disagreement with timing.
  const latch=k=>frames.slice(-8).every(f=>on(f,k));
  const dark=k=>!frames.some(f=>on(f,k));
  const colorGate=latch('upper')&&dark('lower')?1:latch('lower')&&dark('upper')?2:0;
  if(!colorGate||result.gateLight!==colorGate)result.issues.push('Unconfirmed exit color');
  if(result.issues.length)result.choice=0;
  return {...result,format:'reshoot-optical/2',levels,colorGate,frames};
}
