import {defaultEdit,rigs,round} from './core.mjs';
import {permute} from './surface.mjs';
import {resample,stream} from './streams.mjs';

// The evaluator owns the mechanism, latent sleeve and draw addresses.
// Policy functions receive only documents, frozen forecast grids and
// readouts. The address width permits 1,024 geometries per split.
export const stage={scene:0,baseline:1,probe:2,order:3,confirm:4,support:5,design:6,outcome:7};
export function draw(domain,index,phase,setting=0,rep=0) {
  const fields=[domain,index,phase,setting,rep],limits=[16,1024,32,128,64];
  if(!fields.every((n,i)=>Number.isInteger(n)&&n>=0&&n<limits[i]))throw Error('Bad draw address');
  return permute(fields.reduce((k,n,i)=>k*limits[i]+n,0)^0xa327bc15);
}
export function board(domain,index){
  const r=stream(draw(domain,index,stage.scene));
  const pick=(a,b)=>a+Math.floor(r()*(b-a+1));
  const side=r()>.5?1:-1;
  const chuteY=pick(-8,8);
  const startY=chuteY+side*pick(141,152)/4;
  const doc={...defaultEdit,title:'Hidden contact',postX:pick(205,253),
    chuteY,splitY:chuteY-side*pick(21,46),acceleration:pick(800,985),startY,targetY:startY};
  const site={bank:round(side*(4.5+9.15*r())),kick:round(side*(.12+.94*r())),
    bend:round(side*(r()-.5)*10),amplitude:round(.02+.83*r())};
  return {doc,site};
}
export function axis(profile){
  if(!['C1','C2','B'].includes(profile))throw Error('Unknown simulated profile');
  return profile==='C1'?rigs.A:rigs.B;
}

// The materials are deliberately latent, with identical optical geometry.
// Effective impulse radius models compliance, not a visible size change.
// Positive and negative sleeves share the entire exogenous tape.
export function physics(doc,site,profile,sleeve,seed,realizedY){
  if(![1,-1].includes(sleeve)||!['C1','C2'].includes(profile))throw Error('Invalid twin');
  const r=stream(seed),shift=profile==='C2',side=Math.sign(doc.startY-doc.chuteY);
  const noise=()=>2*(r()+r()+r())/3-1; // bounded, centred
  const post=realizedY+(shift?-.04:.02)+noise()*(shift?.14:.10);
  const acceleration=doc.acceleration*((shift?1.012:1)+.008*noise());
  const amplitude=shift?.63:site.amplitude;
  const radius=26+amplitude*sleeve+.04*noise();
  const restitution=(shift?.54:.58)+(.04+.12*amplitude)*sleeve+.035*noise();
  const mu=.07-.025*sleeve+.01*noise();
  const rail=(shift?.55:.47)+noise()*.04;
  const launch=doc.releaseMs+Math.round(4*noise());
  const bank=site.bank*(shift?.95:1)+.45*noise();
  const kick=site.kick+(shift?.13*side:0)+.30*noise();
  const bend=site.bend*(shift?-1.1:1)+.45*noise();
  const p=[doc.postX,doc.chuteY,post,doc.splitY,acceleration,launch,
    noise()*(shift?.32:.24),kick,bank,bend,radius,restitution,mu,rail,noise()*28];
  const camera=stream(seed,1);
  const err=()=>2*(camera()+camera()+camera())/3-1;
  return {p,errors:[.12*err(),.53*err(),.18*err(),.05*err()]};
}
export function measure(e,lab,doc,site,profile,sleeve,seed,full=false){
  const rig=axis(profile);
  if(profile==='B')return resample(e,doc,rig,site,seed,full);
  const plan=e.compile(doc,rig);
  const {p,errors}=physics(doc,site,profile,sleeve,seed,plan.realizedY);
  const obs=lab.flight(p,full);
  const readout={y:round(obs.approach+errors[0],3),ms:Math.round(obs.approachMs),
    vy:round(obs.approachVy+errors[1],3),arrival:Math.round(obs.gate),
    exitY:obs.choice?round(obs.y+errors[2],3):null,gate:obs.choice,
    position:round(obs.post+errors[3],3),release:obs.launch};
  if(!full)return {readout};
  if(full==='path')return {readout,obs};
  const ticks={...obs,gate:readout.arrival,entry:Math.round(obs.entry)};
  return {readout,obs,plan,control:e.execute(plan,ticks)};
}
export const keyOf=(doc,target)=>Math.round((doc.startY-target)*Math.sign(doc.startY-doc.chuteY)*4);
export function trial(e,lab,w,phase,target,rep=0,full=false){
  const {domain,index,profile,sleeve,doc,site}=w;
  const key=draw(domain,index,stage[phase],keyOf(doc,target),rep);
  return {key,...measure(e,lab,{...doc,targetY:target},site,profile,sleeve,key,full)};
}
