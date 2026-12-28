import {defaultEdit,validate,round} from './core.mjs';

// Recover a candidate authored geometry from a decoded track. This
// routine cannot inspect the simulator state, command file or source seed.
const median=v=>[...v].sort((a,b)=>a-b)[Math.floor(v.length/2)];
const sum=(xs,f)=>xs.reduce((a,r)=>a+f(r),0);
export function opticalDraft(measurement,frame=69){
  const {frames,choice,issues,settle,splitY}=measurement;
  if(!choice||issues.length||!settle)throw Error('Resolve the optical checks before making an edit');
  const rest=frames.filter(r=>r.frame<25&&r.y!==null);
  const rising=frames.filter(r=>r.x>=45&&r.x<=144&&r.y!==null);
  if(rising.length<10||rest.length<20)throw Error('Not enough pre-contact measurements');
  const y0=median(rest.map(r=>r.y)),x0=median(rest.map(r=>r.x));
  // sqrt(2 (x - x0)) = sqrt(a) (t - release). Fitting an intercept
  // avoids treating a gate-opening delay as a change of board slope.
  const xs=rising.map(r=>({t:r.ms/1000,z:Math.sqrt(2*(r.x-x0)),y:r.y-y0}));
  const tell=sum(xs,r=>r.t)/xs.length,zbar=sum(xs,r=>r.z)/xs.length;
  const k=sum(xs,r=>(r.t-tell)*(r.z-zbar))/sum(xs,r=>(r.t-tell)**2);
  const release=tell-zbar/k;
  const fit=xs.map(r=>({t:r.t-release,y:r.y}));
  const a=sum(fit,r=>r.t**2),b=sum(fit,r=>r.t**3/2),c=sum(fit,r=>r.t**4/4);
  const u=sum(fit,r=>r.y*r.t),v=sum(fit,r=>r.y*r.t**2/2);
  const det=a*c-b*b;
  if(!(det>1e-8))throw Error('Unstable approach estimate');
  const velocity=(c*u-b*v)/det,bank=(a*v-b*u)/det;
  const doc=validate({...defaultEdit,title:'Optical reconstruction',postX:round(settle.x,2),splitY,
    acceleration:round(k*k,1),chuteY:round(y0,2),startY:round(settle.y,2),targetY:round(settle.y,2),
    cursorUs:Math.ceil(Math.max(0,Math.min(143,frame))*1e6/60)});
  const site={bank:round(bank,3),kick:round(velocity,3)};
  if(Math.abs(site.bank)>40||Math.abs(site.kick)>8||Math.abs(release-.6)>.035)
    throw Error('The inferred release is outside the editor’s calibrated range');
  return {doc,site,estimatedLaunchMs:round(release*1000,1),fitFrames:fit.length};
}
export function opticalCSV(report){
  const keys=['frame','ms','x','y','postX','postY','score','light','upper','lower'];
  if(report.levels)keys.push('topLuma','bottomLuma');
  return [keys.join(','),...report.frames.map(f=>keys.map(k=>f[k]??'').join(','))].join('\n')+'\n';
}
