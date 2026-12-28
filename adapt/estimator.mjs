// Same inputs for every method. The estimator accepts no environment
// label, sleeve code, scoring observations, simulator or release seed.
// All geometric calculations use mm and seconds.
const mean=xs=>xs.reduce((s,x)=>s+x,0)/xs.length;
const cap=(v,limit=1)=>Math.min(limit,Math.max(-limit,v));
const dot=(x,y)=>x.reduce((s,v,j)=>s+v*y[j],0);
const sigmoid=x=>1/(1+Math.exp(-cap(x,30)));
const points=Array.from({length:41},(_,i)=>i/20-1);

// First-order transport of a pre-contact measurement. Subtract the same
// operation averaged over controls, cancelling a constant transverse bias.
export function inversion({doc,cal,controls,shot},adjust=true){
  if(controls.length!==8)throw Error('Expected eight controls');
  const r=shot.readout;
  if(![r,...controls].every(o=>[o.ms,o.release,o.y,o.vy,o.position,o.exitY].every(Number.isFinite)
    &&[1,2].includes(o.gate)))throw Error('Incomplete calibration or diagnostic');
  const free=(x,o)=>o.y+(o.ms-o.release)*.001*(Math.sqrt((x-32)/112)-1)*o.vy;
  const departure=x=>cal.side*(free(x,r)-mean(controls.map(b=>free(x,b))));
  const motor=cal.side*(r.position-shot.target-mean(controls.map(b=>b.position-doc.startY)));
  const deviation=adjust?departure(doc.postX)-motor:0;
  const delta=26+cal.drift-Math.abs(shot.target-doc.chuteY)+deviation;
  const amplitude=cal.side*(cal.free-r.exitY)+(adjust?departure(410):0);
  const depth=13*(amplitude/cal.scale)**2;
  // Saturate the small-compression approximation before a large rebound.
  const offset=depth/(1+.20*depth)-delta;
  return {delta,offset,hit:amplitude>7,rail:amplitude>cal.side*cal.free+85,amplitude};
}
export const fallback=Object.freeze({mu:0,s:.5,n:0});
export function estimatePopulation(input){
  const observations=input.filter(f=>Math.abs(f.delta)<=1.3&&!f.rail);
  if(observations.length<9)return {...fallback,n:observations.length};
  const noise=.125;
  // The likelihood for a near miss constrains the shift from above.
  // Treating a miss as a measurement of zero would hide population spread.
  const likelihood=observations.map(r=>points.map(x=>r.hit?
    Math.exp(-.5*((r.offset-x)/noise)**2):sigmoid((-r.delta-x)*1.7/noise)));
  let mu=0,s=.45;
  for(let i=0;i<12;i++){
    const prior=points.map(x=>Math.exp(-.5*((x-mu)/s)**2));
    let first=0,second=0;
    for(const row of likelihood){
      const w=row.map((v,j)=>v*prior[j]),sum=w.reduce((a,b)=>a+b,0);
      if(!Number.isFinite(sum)||sum<=0)throw Error('Degenerate calibration');
      first+=dot(points,w)/sum;second+=dot(points.map(x=>x*x),w)/sum;
    }
    mu=first/observations.length;
    s=Math.max(.045,Math.sqrt(Math.max(0,second/observations.length-mu*mu)));
  }
  return {mu,s,n:observations.length};
}
export function shrink(f,prior=fallback){
  const {mu,s}=prior;
  if(!Number.isFinite(s)||s<0||!Number.isFinite(mu))throw Error('Invalid population');
  const weight=s*s/(s*s+.13**2);
  const local=f.hit?cap(f.offset,.88):-Math.min(.75,Math.max(.08,.42+f.delta*.4));
  const level=f.hit&&f.rail?.53:local;
  const quality=Math.abs(f.delta)>1.4?0:f.hit&&f.rail?.85:1;
  return mu+quality*weight*(level-mu);
}
// Only three coefficients. In the no-population comparison the same
// fitted model is evaluated with the same fixed default as during training.
export function basis({doc,cal},f,target,prior){
  const scale=.18/Math.hypot(.1,cal.scatter);
  const margin=cal.center-Math.abs(target-doc.chuteY);
  const effect=shrink(f,prior);
  return [scale,cap((margin+effect)*scale,1.5),cap(effect*scale,1.5)];
}
export const predict=(weights,x)=>Math.round(sigmoid(dot(x,weights))*1e9)/1e9;
export function fit(rows){
  if(!rows.length)throw Error('Missing training labels');
  const n=3,w=Array(n).fill(0),penalty=.40;
  for(let j=0;j<12;j++){
    const a=Array.from({length:n},(_,i)=>Array.from({length:n+1},(_,k)=>k===n?-penalty*w[i]:k===i?penalty:0));
    for(const [x,y] of rows){
      const p=sigmoid(dot(x,w));
      for(let i=0;i<n;i++){
        for(let k=0;k<n;k++)a[i][k]+=x[i]*p*(1-p)*x[k];
        a[i][n]+=x[i]*(y-p);
      }
    }
    for(let i=0;i<n;i++){
      const pivot=a[i][i];
      if(!(pivot>1e-10))throw Error('Unstable regularized fit');
      for(let k=i;k<=n;k++)a[i][k]/=pivot;
      for(let z=0;z<n;z++)if(i!==z){
        const factor=a[z][i];for(let k=i;k<=n;k++)a[z][k]-=factor*a[i][k];
      }
    }
    for(let i=0;i<n;i++)w[i]+=.85*a[i][n];
  }
  if(!w.every(Number.isFinite))throw Error('Non-finite weights');
  return {weights:w,commands:rows.length};
}
