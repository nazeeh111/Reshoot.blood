import {vector} from './core.mjs';
import {score} from './search.mjs';

export const featureNames=['bias','impulse margin','transfer margin','rigid corrected','learned corrected',
  'approach drift','transverse speed','contact clearance','rebound','rebound × drift','fork','horizon'];
const clip=(x,cap=3)=>Math.max(-cap,Math.min(cap,x));
export const logistic=z=>1/(1+Math.exp(-clip(z,32)));
const dot=(u,v)=>u.reduce((s,x,j)=>s+x*v[j],0);

// Pre-release features, canonicalized so a mirrored board has the same
// representation. The only empirical predictors are from earlier controls.
export function features(e,d,stats) {
  const side=Math.sign(d.targetY-d.chuteY);
  const x=vector(d);
  const u=e.forecast(x,0),v=e.forecast(x,1);
  const {a,b}=score(e,d,stats,u.choice);
  const margin=y=>clip((d.splitY-y)*side/16);
  const dist=Math.abs(d.targetY-d.chuteY)-stats.drift*side;
  const drift=stats.drift*side/3, rebound=+(dist<=22);
  return [1,margin(u.y),margin(v.y),margin(a),margin(b),drift,
    stats.vy*side/10,clip((dist-26)/2),rebound,rebound*drift,
    ((d.chuteY-d.splitY)*side-34)/16,(d.postX-220)/40];
}

export function predictA(weights,x,side) {
  const p=logistic(dot(weights,x));
  return side>0?p:1-p;
}

function solve(a,b) {
  const n=a.length;
  for(let j=0;j<n;j++){
    const pivot=a[j][j];
    if(!(pivot>1e-12))throw Error('Degenerate regularized Hessian');
    for(let k=j;k<n;k++)a[j][k]/=pivot;
    b[j]/=pivot;
    for(let i=0;i<n;i++)if(i!==j){
      const f=a[i][j];
      for(let k=j;k<n;k++)a[i][k]-=f*a[j][k];
      b[i]-=f*b[j];
    }
  }
  return b;
}

// Damped Newton steps, L2 penalty on all coefficients. Multiple repeated
// commands in a single layout share unit weight to avoid dominating fits.
export function fit(e,training,onlyConfirmed=false) {
  const rows=[];
  let examples=0;
  for(const {doc,stats,samples,confirmed} of training){
    if(!stats || samples.length<=8 || (onlyConfirmed&&!confirmed))continue;
    const grouped=new Map();
    for(const [targetY,r] of samples.slice(8)){
      if(!r.gate)continue;
      if(!grouped.has(targetY))grouped.set(targetY,[]);
      grouped.get(targetY).push(r.gate);
    }
    for(const [targetY,choices] of grouped){
      const side=Math.sign(targetY-doc.chuteY);
      const y=choices.filter(c=>c===(side>0?1:2)).length/choices.length;
      const x=features(e,{...doc,targetY},stats);
      rows.push({x,y}); examples+=choices.length;
    }
  }
  const n=featureNames.length, w=Array(n).fill(0);
  for(let step=0;step<18;step++){
    const h=Array.from({length:n},(_,i)=>w.map((_,j)=>+(i===j)*.5));
    const g=w.map(x=>-.5*x);
    for(const {x,y} of rows) {
      const p=logistic(dot(w,x));
      for(let i=0;i<n;i++){
        g[i]+=x[i]*(y-p);
        for(let j=0;j<n;j++)h[i][j]+=x[i]*x[j]*p*(1-p);
      }
    }
    const update=solve(h,g);
    for(let i=0;i<n;i++)w[i]+=.8*update[i];
    if(Math.max(...update.map(Math.abs))<1e-8)break;
  }
  return {weights:w,examples,unique:rows.length};
}
