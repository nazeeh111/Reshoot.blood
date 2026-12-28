// Random access into a deterministic SplitMix64 sequence. Every simulated
// release has a 32-bit address, eight lanes and 128 positions per lane.
// Reading past one block is an error. Distinct input positions do not imply
// mathematical independence. See frontier/PLAN.md for sampling assumptions.
import {normal,round,vector} from './core.mjs';

// Independent JS implementation of the public-domain fixed-step variant.
// Sebastiano Vigna, https://prng.di.unimi.it/splitmix.c
export function position(address,lane=0) {
  if(!Number.isInteger(address)||address<0||address>4294967295||
    !Number.isInteger(lane)||lane<0||lane>=8)throw Error('Invalid stream address');
  return address*1024+lane*128;
}
export function stream(address,lane=0) {
  const first=position(address,lane);
  const word=x=>BigInt.asUintN(64,x);
  let n=0;
  return ()=>{
    if(n===128)throw Error('Random stream exhausted');
    let z=word(BigInt(first+(++n))*0x9e3779b97f4a7c15n);
    z=word((z^(z>>30n))*0xbf58476d1ce4e5b9n);
    z=word((z^(z>>27n))*0x94d049bb133111ebn);
    return Number((z^(z>>31n))>>12n)/4503599627370496+1/9007199254740992;
  };
}

// Same noise law and 1 kHz solver as the original A/B apparatus. Only the
// stream source changes. Separate lanes for tracking and release perturbations.
export function originalNoise(rig,site,rng){
  const z=()=>normal(rng);
  const b=rig.id==='B';
  return [Math.round(z()*(b?2.4:1.7)),z()*(b?.18:.14),site.kick+(b?.31:0)+z()*.22,
    site.bank*(b?.91:1)+z()*.28,(b?-.055:.035)+z()*(b?.09:.06),
    (b?25.91:26.03)+z()*.035,(b?.57:.61)+z()*.019,(b?.53:.48)+z()*.022,
    (b?.072:.058)+z()*.006,(b?1.014:1)+z()*.005];
}
export function resample(e,doc,rig,site,key,full=false){
  const plan=e.compile(doc,rig);
  const dev=originalNoise(rig,site,stream(key));
  const obs=e.roll(vector(doc,plan.realizedY),dev,!!full);
  const camera=stream(key,1);
  const readout={y:round(obs.approach+normal(camera)*.08,3),ms:obs.approachMs,
    vy:round(obs.approachVy+normal(camera)*.31,3),arrival:obs.gate,
    exitY:obs.choice?round(obs.y+normal(camera)*.1,3):null,gate:obs.choice,
    position:round(obs.post+normal(camera)*.03,3),release:obs.launch};
  return {readout,...(full?{obs,dev,plan}:{}),...(full===true?{control:e.execute(plan,obs)}:{})};
}
