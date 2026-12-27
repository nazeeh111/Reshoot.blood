// Non-energizing reference host. The Blood state machine accepts feedback
// and requests actions. A builder supplies I/O and an independent watchdog.
import {faultText} from '../studio/core.mjs';

function check(ok,message){if(!ok)throw Error(message)}
function numeric(row,n){return Array.isArray(row)&&row.length===n&&row.every(Number.isFinite)}
function homography(points){
  const a=[];
  for(const [u,v,x,y] of points){
    a.push([u,v,1,0,0,0,-u*x,-v*x,x],[0,0,0,u,v,1,-u*y,-v*y,y]);
  }
  for(let k=0;k<8;k++){
    let p=k;
    for(let i=k+1;i<8;i++)if(Math.abs(a[i][k])>Math.abs(a[p][k]))p=i;
    [a[k],a[p]]=[a[p],a[k]];
    const pivot=a[k][k];
    check(Math.abs(pivot)>1e-9,'Degenerate camera marks');
    for(let j=k;j<9;j++)a[k][j]/=pivot;
    for(let i=0;i<8;i++)if(i!==k){
      const fac=a[i][k];
      for(let j=k;j<9;j++)a[i][j]-=a[k][j]*fac;
    }
  }
  return a.map(row=>row[8]);
}
export function boardXY(h,u,v){
  const den=h[6]*u+h[7]*v+1;
  check(Number.isFinite(den)&&Math.abs(den)>1e-8,'Unprojectable point');
  return [(h[0]*u+h[1]*v+h[2])/den,(h[3]*u+h[4]*v+h[5])/den];
}
export function calibrate(e,file){
  check(file?.format==='m1-calibration/1','Unsupported calibration');
  const {axis:a,camera:c}=file;
  check(a?.marks?.length===2&&a.witnesses?.length>=2&&numeric(a.limits,2),'Need two axis marks and independent checks');
  check([...a.marks,...a.witnesses].every(row=>numeric(row,2)&&Number.isSafeInteger(row[1])),'Invalid encoder reading');
  const [[lo,s0],[hi,s1]]=a.marks;
  check(hi-lo>=10&&Math.abs(s1-s0)>=100,'Bad travel calibration');
  const pitch=(s1-s0)/(hi-lo);
  check(new Set(a.witnesses.map(row=>row[0])).size>=2,'Need two distinct axis witnesses');
  const axisError=Math.max(...a.witnesses.map(([mm,step])=>{
    check(mm>lo&&mm<hi,'Witness must be between axis marks');
    return Math.abs(mm-lo-(step-s0)/pitch);
  }));
  check(axisError<=.1,'Axis error exceeds 0.1 mm');
  const axis=[lo,hi,s0,s1,...a.limits,a.stepsPerSecond,a.settleMs,a.resolutionMM];
  check(numeric(axis,9)&&a.stepsPerSecond>=100&&a.stepsPerSecond<=100000&&
    a.settleMs>=30&&a.settleMs<=500&&a.resolutionMM>0&&a.resolutionMM<=.25&&
    s0>=a.limits[0]&&s0<=a.limits[1]&&s1>=a.limits[0]&&s1<=a.limits[1],'Unusable drive limits');
  check(c?.marks?.length===4&&numeric(c.size,2)&&c.witnesses?.length>=2,'Four corners and two optical checks required');
  check([...c.marks,...c.witnesses].every(row=>numeric(row,4)&&row[0]>=0&&row[1]>=0&&
    row[0]<c.size[0]&&row[1]<c.size[1]),'Invalid optical coordinate');
  const h=homography(c.marks);
  const unique=new Set(c.marks.map(row=>row.slice(0,2).join(',')));
  const cameraError=Math.max(...c.witnesses.map(([u,v,x,y])=>{
    const point=[u,v].join(',');
    check(!unique.has(point),'Optical witnesses must be independent');
    unique.add(point);
    const [a,b]=boardXY(h,u,v);return Math.hypot(x-a,y-b);
  }));
  check(cameraError<=.5,'Optical check exceeds 0.5 mm');
  check(c.pulseUs?.length===2&&c.pulseUs.every(p=>numeric(p,2)&&p.every(x=>Number.isSafeInteger(x)&&x>=0&&x<=120000000))&&
    Number.isInteger(c.sensorDelayUs)&&c.sensorDelayUs>=0&&c.sensorDelayUs<=50000,'Invalid timing observations');
  const [[a0,b0],[a1,b1]]=c.pulseUs;
  const align=tick=>e.api.rs_align(tick,c.sensorDelayUs,a0,a1,b0,b1);
  check(align(a1)>=0,'Bad flash order or camera drift');
  return {axis,pitch,axisError,h,cameraError,align};
}

// One isolated module instance per controller. A real adapter sends
// position from an independent sensor, never the commanded value.
export class Port {
  constructor(engine,doc,calibration,feedback){
    check(feedback?.home===true&&feedback.guard===true&&feedback.camera===true&&feedback.manualArm===true,
      'Need fresh home, closed guard, camera and manual arm');
    this.profile=calibrate(engine,calibration);
    this.plan=engine.compile(doc,{axis:[...this.profile.axis,1,1]});
    this.update=engine.controller(this.plan);
    this.closed=false;this.seenEntry=null;this.closeRequested=false;this.returned=false;
  }
  receive(inputs){
    check(!this.closed,'This take is terminal');
    if(!numeric(inputs,8)||!inputs.slice(2).every(x=>x===0||x===1)||
       !Number.isInteger(inputs[1])||inputs[1]<this.profile.axis[4]||inputs[1]>this.profile.axis[5]){
      this.closed=true;return {commands:['halt'],fault:'Invalid or out-of-range feedback'};
    }
    const [ms,,,,entry]=inputs;
    const s=this.update(inputs);
    if(s.fault){this.closed=true;return {ms,commands:['halt'],fault:faultText[s.fault]}}
    if(entry)this.seenEntry=ms;
    const commands=[];
    if(s.cmd&1)commands.push('record');
    if(s.cmd&2)commands.push('move');
    if(s.cmd&4)commands.push('flash');
    if(s.cmd&8)commands.push('release');
    if(s.cmd&16)this.closeRequested=true;
    if(this.closeRequested&&!this.returned&&this.seenEntry!==null&&ms>=this.seenEntry+10){
      this.returned=true;commands.push('pin-return');
    }
    if(s.cmd&32){this.closed=true;commands.push('stop')}
    return {ms,commands,choice:s.choice};
  }
}
