// Models and policies are deliberately separate from the latent simulator.
import {mean,sd,round} from './core.mjs';
import {estimate,grid,score} from './search.mjs';

export const strategies={
  contrast:'Contrast probe', binary:'Gate only', median:'Binary information gain', random:'Random probe', uncertainty:'Uncertainty',
  disagreement:'Disagreement', drift:'Drift bracket score', repeat:'One more control'
};
export const flip=(readout,predicted)=>+(readout.gate===3-predicted);
export function design(e,d,rig) {
  const side=Math.sign(d.startY-d.chuteY);
  const pair=e.pair(d,rig);
  const pool=grid(e,d,rig).filter(c=>{
    const gap=side*(c.targetY-d.chuteY);
    return gap>=26.75&&gap<=32.75;
  });
  const probes=pool.filter(c=>Math.round(c.targetY*4)%2!==0);
  const targets=pool.filter(c=>Math.round(c.targetY*4)%2===0);
  if(!pair.eligible||!probes.length||targets.length<4||!pool.every(c=>c.predicted===pair.predicted))
    throw Error('Insufficient frozen probe and test support');
  return {predicted:pair.predicted,side,probes,targets};
}

// The line at 144 mm sees only the approach. The free source also
// measures a gate coordinate. Use that residual to extrapolate a late
// cross-slope, after removing the linear launch term.
export function calibrate(e,d,controls) {
  if(controls.length!==8||controls.some(x=>!x.gate||!Number.isFinite(x.exitY)))throw Error('Eight complete source observations required');
  const side=Math.sign(d.startY-d.chuteY);
  const stats=estimate(e,d,controls);
  const offsets=controls.map(o=>{
    const t=(o.ms-o.release)/1e3;
    const dt=x=>t*Math.sqrt((x-32)/112);
    const a=2*(o.vy*t-o.y+d.chuteY)/(t*t);
    const observed=x=>o.y-d.chuteY+o.vy*(dt(x)-t)+a*(dt(x)-t)**2/2;
    const late=o.exitY-d.chuteY-observed(410);
    const correction=late*((dt(d.postX)-dt(156))/(dt(410)-dt(156)))**2;
    return side*(observed(d.postX)+correction-(o.position-d.startY));
  });
  const drift=mean(offsets);
  const scatter=Math.hypot(sd(offsets),.10);
  const horizon=410-d.postX;
  const fork=side*(mean(controls.map(o=>o.exitY))-d.splitY);
  // Glancing impact scales as the square root of compression. Approximate
  // the compression needed for a deflection reaching the gate split.
  const back=2/(1+Math.sqrt(378/(d.postX-32)));
  const depth=13*(fork/(1.55*horizon*back))**2;
  return {stats,drift,scatter,fork,horizon,depth,center:26+drift-depth,side,
    free:mean(controls.map(o=>o.exitY)),scale:1.55*horizon*back};
}
const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
export const sigmoid=x=>1/(1+Math.exp(-clamp(x,-32,32)));
const entropy=p=>p<=0||p>=1?0:-p*Math.log2(p)-(1-p)*Math.log2(1-p);
const gap=(doc,y)=>Math.abs(y-doc.chuteY);
export function response(doc,cal,y) {
  const z=cal.center-gap(doc,y);
  const sigma=Math.max(.10,cal.scatter*.63);
  const low=sigmoid((z-.78)/sigma),high=sigmoid((z+.78)/sigma);
  const p=(low+high)/2;
  const info=entropy(p)-(entropy(low)+entropy(high))/2;
  return {low,high,p,info,z,sigma};
}

export function choose(e,doc,design,cal,method,uniform){
  if(!Object.hasOwn(strategies,method))throw Error('Unknown probe strategy');
  if(method==='repeat')return doc.startY;
  if(method==='random'){
    if(!(uniform>=0&&uniform<1))throw Error('Expected one independent uniform draw');
    return design.probes[Math.floor(uniform*design.probes.length)].targetY;
  }
  const value=c=>{
    if(method==='drift')return score(e,{...doc,targetY:c.targetY},cal.stats,c.predicted).value;
    if(method==='uncertainty'||method==='disagreement')return c[method];
    return gain(doc,cal,c.targetY,design.targets,method==='median');
  };
  return design.probes.map(c=>({target:c.targetY,info:value(c),d:Math.abs(c.delta)}))
    .sort((a,b)=>b.info-a.info||a.d-b.d)[0].target;
}
export function belief(doc,cal,probe) {
  if(!probe||probe.target===doc.startY)return .5;
  const {low,high}=response(doc,cal,probe.target);
  const a=probe.flip?high:1-high,b=probe.flip?low:1-low;
  return (a+.0001)/(a+b+.0002);
}
// Integrated reduction in squared prediction error. For a categorical
// measurement Q and Bernoulli target T, Var(E[T|Q]) equals the sum of
// Cov(T, 1{Q=q})^2 / P(Q=q). Approximate each term on a nine-point
// compliance prior. The probe's exit is binned in units of compression.
const shifts=[-.9,-.72,-.56,-.30,0,.30,.56,.72,.9];
export function gain(doc,cal,target,targets,binary=false) {
  const sigma=Math.max(.10,cal.scatter*.7);
  const probability=(y,edge)=>shifts.map(s=>sigmoid((cal.center-gap(doc,y)+s-edge)/sigma));
  const edges=binary?[0]:[.05,.22,.45,.78,1.12].map(z=>z-cal.depth);
  const tails=[shifts.map(()=>1),...edges.map(edge=>probability(target,edge)),shifts.map(()=>0)];
  const categories=tails.slice(1).map((u,i)=>u.map((v,j)=>tails[i][j]-v));
  return mean(targets.map(t=>{
    const v=probability(t.targetY,0);
    let sum=0;
    for(const q of categories){
      const p=mean(q);
      if(p<1e-10)continue;
      const covariance=mean(v.map((x,i)=>x*(q[i]-p)));
      sum+=covariance*covariance/p;
    }
    return sum;
  }));
}

// Invert a glancing deflection while the free and contact responses are
// separable. A wide hit can rebound off a rail, making the inverse ambiguous.
// In that case use only the binary gate update. No ground truth material,
// approach after impact or hidden generator field is available here.
export function evidence(doc,cal,probe){
  if(!probe||probe.target===doc.startY)return {w:.5,shift:0,guard:-.78,observed:false};
  const w=belief(doc,cal,probe);
  const {z}=response(doc,cal,probe.target);
  const lateral=(cal.free-probe.exitY)*cal.side;
  const prior={w,shift:.78*(2*w-1),guard:w>.995?.70:-.78,observed:false};
  if(!Number.isFinite(lateral)||Math.abs(z)>.85||lateral<6)return prior;
  const inferred=gap(doc,probe.target)-cal.drift-26+13*(lateral/cal.scale)**2;
  const shift=clamp(.68*(inferred-.20*z),-.78,.78);
  return {w,shift,guard:Math.min(shift-.10,probe.flip?.68:-.44),observed:true};
}

// All acquisition methods use the same decision rule after the probe.
// The binary ablation removes the measured exit coordinate throughout.
export function nominate(doc,design,cal,probe){
  const {w,guard}=evidence(doc,cal,probe);
  const floor=.24+1.40*cal.scatter;
  const rows=design.targets.map(c=>{
    const {high,low,z}=response(doc,cal,c.targetY);
    return {target:c.targetY,distance:Math.abs(c.delta),p:w*high+(1-w)*low,margin:z+guard-floor};
  }).sort((a,b)=>a.distance-b.distance);
  const safe=rows.find(c=>c.margin>=0);
  const pick=safe??rows.at(-1);
  return {...pick,margin:round(pick.margin,8),p:round(pick.p,8),belief:round(w,8)};
}
