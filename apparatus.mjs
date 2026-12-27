import {random,normal,mix,vector,round} from './core.mjs';

// Only the acquisition layer sees the simulated rig. Parameters are public
// for replay but hidden from policy and model inputs.
export function perturb(rig,site,seed) {
  const r=random(seed);
  const z=()=>normal(r);
  const b=rig.id==='B';
  return [Math.round(z()*(b?2.4:1.7)),z()*(b?.18:.14),site.kick+(b?.31:0)+z()*.22,
    site.bank*(b?.91:1)+z()*.28,(b?-.055:.035)+z()*(b?.09:.06),
    (b?25.91:26.03)+z()*.035,(b?.57:.61)+z()*.019,(b?.53:.48)+z()*.022,
    (b?.072:.058)+z()*.006,(b?1.014:1)+z()*.005];
}

export const showcase={bank:-15.2,kick:-.45};
export function acquire(engine,d,rig,site,seed,full=false){
  const plan=engine.compile(d,rig);
  const dev=perturb(rig,site,seed);
  const obs=engine.roll(vector(d,plan.realizedY),dev,full);
  const noise=random(mix(seed,'tracking'));
  // A line crossing measured by the camera, plus the velocity fit on its
  // approach. No post-contact variable enters these measurements.
  const readout={y:round(obs.approach+normal(noise)*.08,3),ms:obs.approachMs,
    vy:round(obs.approachVy+normal(noise)*.31,3),arrival:obs.gate,
    exitY:obs.choice?round(obs.y+normal(noise)*.1,3):null,gate:obs.choice,
    position:round(obs.post+normal(noise)*.03,3),release:obs.launch};
  return {readout,...(full?{obs,dev,control:engine.execute(plan,obs)}:{})};
}
