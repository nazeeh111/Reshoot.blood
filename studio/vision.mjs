// Pixel-only observation. This module intentionally imports no simulator,
// receipt, prediction, trajectory or case archive.
export const width=1052,height=544,pixels=width*height*4;
const cosine=.92050485345244;
const round=(x,n=4)=>Math.round(x*10**n)/10**n;
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const median=xs=>[...xs].sort((a,b)=>a-b)[Math.floor(xs.length/2)];
const ratio=2*cosine;
export function referencePatch(frame){
  if(frame.length!==pixels)throw Error('Wrong calibration frame size');
  const t=[];
  for(let y=-15;y<=15;y+=3)for(let x=-15;x<=15;x+=3){
    const i=((265+y)*width+130+x)*4;
    t.push((frame[i]+2*frame[i+1]+frame[i+2])/4);
  }
  const offset=t.reduce((s,v)=>s+v,0)/t.length;
  const norm=Math.sqrt(t.reduce((s,v)=>s+(v-offset)**2,0));
  if(norm<110)throw Error('Blank bearing calibration');
  return t.map(v=>round((v-offset)/norm,12));
}

export class CameraReader{
  constructor(wasm,patch){
    if(!Array.isArray(patch)||patch.length!==121||!patch.every(Number.isFinite))throw Error('Incomplete bearing calibration');
    const api=this.api=new WebAssembly.Instance(new WebAssembly.Module(wasm)).exports;
    api.__wasm_call_ctors?.();
    this.base=api.blood_alloc(pixels+1280,16)>>>0;
    if(!this.base)throw Error('Image workspace unavailable');
    this.image=new Uint8Array(api.memory.buffer,this.base,pixels);
    new Float64Array(api.memory.buffer,this.base+pixels,121).set(patch);
    this.box=new Int32Array(api.memory.buffer,this.base+pixels+1024,4);
    this.features=new Float64Array(api.memory.buffer,this.base+pixels+1088,9);
  }
  read(frame,last=null,misses=0){
    if(frame.length!==pixels)throw Error('Expected a calibrated RGBA frame');
    this.image.set(frame);
    const u=last?Math.round(last.u):130,v=last?Math.round(last.v):265;
    const spread=Math.min(3,misses+1);
    this.box.set([clamp(u-8*spread,80,976),clamp(v-36*spread,42,480),
      clamp(u+42*spread,80,976),clamp(v+36*spread,42,480)]);
    const a=this.base,b=a+pixels;
    if(this.api.camera_scan(a,pixels,b,121,b+1024,4,b+1088,9))throw Error('Camera rejected the search window');
    const [x,y,score,postU,postV,area,light,top,bottom]=this.features;
    return {u:round(x),v:round(y),score:round(score),postU:round(postU),postV:round(postV),
      support:area,flash:round(light,2),top:round(top,2),bottom:round(bottom,2)};
  }
}

export function calibrateCamera(wasm,frame){
  const patch=referencePatch(frame);
  const f=new CameraReader(wasm,patch).read(frame);
  if(f.score<.9||f.support<100000)throw Error('Missing calibration marks');
  return {format:'m1-optics/1',width,height,fps:60,frames:144,patch,
    u0:f.u-64,v0:f.v,postU0:round(f.postU-444),postV0:round(f.postV-21.5*ratio)};
}
export function scanner(wasm,cal){
  if(cal.format!=='m1-optics/1'||cal.width!==width||cal.height!==height)throw Error('Unsupported optical calibration');
  const reader=new CameraReader(wasm,cal.patch);
  let last=null,misses=0;
  const frames=[];
  return {
    add(rgba){
      if(frames.length>=144)throw Error('More than 144 frames');
      const f=reader.read(rgba,last,misses);
      const ok=f.score>=.72;
      if(ok){last=f;misses=0}else misses++;
      const post=f.support>105000&&f.support<560000;
      const row={frame:frames.length,ms:round(frames.length*1000/60,3),
        x:ok?round((f.u-cal.u0)/2):null,y:ok?round((f.v-cal.v0)/ratio):null,
        postX:post?round((f.postU-cal.postU0)/2):null,postY:post?round((f.postV-cal.postV0)/ratio):null,
        score:f.score,light:f.flash,upper:f.top,lower:f.bottom};
      frames.push(row);return row;
    },
    done(splitY){return interpret(frames,splitY)}
  };
}
function pulses(frames,select){
  const rows=[];
  for(const f of frames)if(select(f)){
    const last=rows.at(-1);
    if(!last||last.end!==f.frame-1)rows.push({start:f.frame,end:f.frame});
    else last.end=f.frame;
  }
  return rows;
}
function crossing(frames,station){
  for(let i=1;i<frames.length;i++){
    const a=frames[i-1],b=frames[i];
    if(a.x===null||b.x===null||a.x>=station||b.x<station)continue;
    const k=(station-a.x)/(b.x-a.x);
    return {frame:i,ms:round(a.ms+k*(b.ms-a.ms)),y:round(a.y+k*(b.y-a.y))};
  }
  return null;
}
export function interpret(frames,splitY){
  if(!Number.isFinite(splitY)||Math.abs(splitY)>65)throw Error('Scoring line outside calibrated range');
  const issues=[];
  if(frames.length!==144||!frames.every((r,i)=>r.frame===i))issues.push('Incomplete 60 fps take');
  const tracked=frames.filter(f=>f.x!==null&&f.y!==null);
  const posts=frames.filter(f=>f.frame>=20&&f.postY!==null&&f.postX!==null);
  if(tracked.length<140)issues.push('Too many missing bearing observations');
  if(posts.length<117)issues.push('Post is not consistently visible');
  if(!tracked.length||Math.abs(tracked[0].x-32)>1.5||Math.abs(tracked.at(-1).x-439)>2)
    issues.push('Unrecognized start or end position');
  const settle=posts.length?{x:round(median(posts.map(f=>f.postX))),y:round(median(posts.map(f=>f.postY)))}:null;
  if(settle&&posts.filter(f=>Math.hypot(f.postX-settle.x,f.postY-settle.y)>1.5).length>6)
    issues.push('Unstable deflector');
  for(let j=1;j<tracked.length;j++){
    const curr=tracked[j],prev=tracked[j-1],dt=curr.frame-prev.frame;
    if(curr.x<prev.x-2*dt||Math.hypot(curr.x-prev.x,curr.y-prev.y)>22*dt){
      issues.push('Implausible track jump');break;
    }
  }
  const flashes=pulses(frames,f=>f.light>210);
  const top=pulses(frames,f=>f.upper>36);
  const bottom=pulses(frames,f=>f.lower>36);
  const timing=flashes.length===2&&flashes.every(p=>p.end>p.start&&p.end-p.start<=3);
  const times=timing?flashes.map(p=>round((p.start+p.end)*500/60-21)):null;
  if(!timing||Math.abs(times[0]-520)>18||Math.abs(times[1]-2280)>18||
     Math.abs((times[1]-times[0])/1760-1)>.02)issues.push('Unresolved clock markers');
  const gateLight=top.length===1&&!bottom.length?1:bottom.length===1&&!top.length?2:0;
  const edge=gateLight?(top[0]??bottom[0]):null;
  if(!gateLight||edge.end!==frames.length-1||edge.end-edge.start<2)issues.push('Missing or ambiguous exit light');
  const gate=crossing(frames,410),approach=crossing(frames,144);
  const trajectory=gate&&Math.abs(gate.y-splitY)>.5?(gate.y<splitY?1:2):0;
  if(!trajectory||!approach)issues.push('Missing or ambiguous crossing');
  if(trajectory&&gateLight&&trajectory!==gateLight)issues.push('Position and light disagree');
  if(edge&&gate&&Math.abs(edge.start-gate.frame)>1)issues.push('Exit light and crossing are out of sync');
  const choice=issues.length?0:trajectory;
  return {format:'reshoot-optical/1',source:'decoded pixels',splitY,choice,issues,tracked:tracked.length,
    minCorrelation:tracked.length?Math.min(...tracked.map(f=>f.score)):0,settle,flashes,times,
    gateLight,trajectory,gate,approach,frames};
}
