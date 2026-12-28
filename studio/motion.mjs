import {mean,round} from './core.mjs';
import {evidence,sigmoid} from './probing.mjs';

// Predict six future ordinates at known stations and a gate probability.
// All motion targets come from sampled tracks. No sleeve or solver state
// appears in the fit. The signed basis makes mirrored boards comparable.
export const stations=[0,.2,.4,.6,.8,1];
export function track(doc,trace) {
  if(!trace||trace.length!==4802)throw Error('Expected the complete 1 kHz trajectory');
  return stations.map(f=>{
    const x=doc.postX+(410-doc.postX)*f;
    let lo=0,hi=2400;
    if(trace[2*hi]<x)throw Error('Missing trajectory crossing');
    while(hi-lo>1){const m=(lo+hi)>>1;if(trace[2*m]<x)lo=m;else hi=m}
    const t=(x-trace[2*lo])/(trace[2*hi]-trace[2*lo]);
    return round(trace[2*lo+1]+t*(trace[2*hi+1]-trace[2*lo+1]),3);
  });
}
const clip=(x,m=3)=>Math.max(-m,Math.min(m,x));
const dot=(x,w)=>x.reduce((s,v,i)=>s+v*w[i],0);
export function basis(doc,cal,probe,target) {
  const {w,shift}=evidence(doc,cal,probe);
  const z=cal.center-Math.abs(target-doc.chuteY);
  const s=z+shift;
  const h=(cal.horizon-180)/30,g=(cal.fork-36)/17;
  const v=(cal.side*cal.stats.vy-6)/5;
  const mid=2*w-1;
  const xc=[1,clip(z),shift,mid,clip(s),clip(s*3,1),clip(s*1.4,1),
    clip(z-.78,1),clip(z+.78,1),g,h,v,cal.drift-2,clip((cal.scatter-.17)*10),
    (cal.free-doc.chuteY)*cal.side/8,mid*g,shift*h,mid*clip(z,1)];
  // A smooth step basis represents the two possible contact onsets
  // without forcing rail rebounds to be monotone in the deflector position.
  const xm=[1,h,g,v,cal.drift-2,(cal.free-doc.chuteY)*cal.side,shift,mid];
  for(const c of [-1.2,-.7,-.35,-.1,.1,.3,.6,1,1.5,2,2.75,3.5]){
    const t=sigmoid((s-c)*7);
    xm.push(t,t*h,t*mid);
  }
  return {xc,xm};
}

function matrix(n,k){
  return Array.from({length:n},(_,i)=>Array.from({length:n+k},(_,j)=>i===j?.45:0));
}
function solve(a,n){
  // Positive regularization makes each normal matrix positive definite.
  for(let j=0;j<n;j++){
    const q=a[j][j];
    if(!(q>1e-10))throw Error('Singular model fit');
    for(let k=j;k<a[j].length;k++)a[j][k]/=q;
    for(let i=0;i<n;i++)if(i!==j){
      const f=a[i][j];
      for(let k=j;k<a[i].length;k++)a[i][k]-=f*a[j][k];
    }
  }
  return a.map(r=>r.slice(n));
}
export function fitMotion(rows){
  if(!rows.length)throw Error('No training labels');
  const m=rows[0].xm.length,n=rows[0].xc.length,k=stations.length;
  const a=matrix(m,k);
  for(const {xm:x,path} of rows){
    for(let i=0;i<m;i++){
      for(let j=0;j<m;j++)a[i][j]+=x[i]*x[j];
      for(let j=0;j<k;j++)a[i][m+j]+=x[i]*path[j];
    }
  }
  const solved=solve(a,m);
  const paths=stations.map((_,j)=>solved.map(t=>t[j]));
  const gate=Array(n).fill(0);
  for(let step=0;step<20;step++){
    const h=matrix(n,1);
    for(let i=0;i<n;i++)h[i][n]=-.45*gate[i];
    for(const {xc:x,label} of rows){
      const p=sigmoid(dot(x,gate));
      for(let i=0;i<n;i++){
        h[i][n]+=x[i]*(label-p);
        for(let j=0;j<n;j++)h[i][j]+=x[i]*x[j]*p*(1-p);
      }
    }
    const dw=solve(h,n);
    for(let i=0;i<n;i++)gate[i]+=.8*dw[i][0];
  }
  return {gate,paths,rows:rows.length};
}
export function forecastMotion(fit,doc,cal,probe,target){
  const {xc,xm}=basis(doc,cal,probe,target);
  const p=round(sigmoid(dot(xc,fit.gate)),9);
  const path=fit.paths.map(w=>round(clip(doc.chuteY+cal.side*dot(xm,w),95),4));
  return {p,path};
}
export function trainingRow(doc,cal,probe,target,shots,predicted){
  // One unit of training weight per command, including the nominee's
  // repeated outcomes, so common commands are not counted 24 times.
  return {...basis(doc,cal,probe,target),
    label:mean(shots.map(r=>+(r.readout.gate===3-predicted))),
    path:stations.map((_,i)=>cal.side*(mean(shots.map(r=>r.path[i]))-doc.chuteY))};
}
