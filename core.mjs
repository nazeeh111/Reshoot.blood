// Thin ABI adapter. All kinematics, exposure arithmetic, motion constraints
// and controller transitions run inside the same Blood module in Node and UI.
export const releaseVersion = '0.1.0';
export const names = ['Impulse', 'Transfer map'];
export const rigs = {
  'A': { id:'A', label:'Rig A', axis:[-58,58,0,4640,0,4640,8000,75,0.02,1,1],
    clock:[520000,2280000,525000,2285900], delay:800 },
  'B': { id:'B', label:'Rig B', axis:[-58,58,9280,0,0,9280,15400,90,0.02,1,1],
    clock:[520000,2280000,522800,2281500], delay:1450 }
};
export const defaultEdit = {
  format:'reshoot/1', title:'Grazing contact', postX:222, chuteY:0, splitY:-29,
  acceleration:840, startY:21.5, targetY:24.5, releaseMs:600, durationMs:2400,
  fps:60, cursorUs:1120000
};
export const labels = ['No gate', 'A', 'B'];
export const faultText = ['','Invalid controller data','Guard, camera or stop','Clock gap or replay',
  'Start position unverified','Obstructed beam','Carriage missed target','Release deadline',
  'Unexpected entry','Missing entry','Ambiguous gate','No exit'];
const planErrors = ['', 'Malformed calibration or edit', 'Invalid axis calibration',
  'Home or interlock missing', 'Beyond calibrated travel', 'Move below calibrated resolution',
  'Unsupported take timing', 'Insufficient time to settle'];
export const round = (x, d = 4) => Math.round(x * 10 ** d) / 10 ** d;
export const mean = xs => xs.reduce((s,x) => s+x,0) / xs.length;
export const sd = xs => {const m=mean(xs); return Math.sqrt(xs.reduce((s,x)=>s+(x-m)**2,0)/Math.max(1,xs.length-1))};
export function validate(doc) {
  if (!doc || typeof doc !== 'object' || Array.isArray(doc) || doc.format!=='reshoot/1'
    || typeof doc.title!=='string' || !doc.title.trim() || doc.title.length>70 || /[\u0000-\u001f]/.test(doc.title)
    || Object.keys(doc).some(key=>!Object.hasOwn(defaultEdit,key))) throw Error('Expected a reshoot/1 experiment');
  for(const [key,lo,hi,integer] of [['postX',175,270],['chuteY',-12,12],['splitY',-65,65],
      ['acceleration',700,1100],['startY',-58,58],['targetY',-58,58],['releaseMs',450,1200,true],
      ['durationMs',1950,4000,true],['fps',24,240,true],['cursorUs',0,3999999,true]]){
    const n=doc[key];
    if(!Number.isFinite(n) || n<lo || n>hi || (integer && !Number.isInteger(n))) throw Error('Invalid '+key);
  }
  if(doc.durationMs<doc.releaseMs+1500 || doc.cursorUs>=doc.durationMs*1000) throw Error('Invalid timing');
  for(const y of [doc.startY,doc.targetY]) if(Math.abs(y-doc.chuteY)<13) throw Error('Keep 13 mm clear of the chute axis');
  if((doc.startY-doc.chuteY)*(doc.targetY-doc.chuteY)<0) throw Error('Re-home before crossing the chute axis');
  return doc;
}
export const vector = (d,y=d.targetY) => [d.postX,d.chuteY,y,d.splitY,d.acceleration,d.releaseMs,d.durationMs];

export class Engine {
  constructor(bytes, table=[]) {
    const mod = new WebAssembly.Module(bytes);
    this.api = new WebAssembly.Instance(mod).exports;
    this.api.__wasm_call_ctors?.();
    // A single owned, aligned workspace. No borrowed view survives a call.
    const n = 32768;
    this.base=this.api.blood_alloc(n*8,16)>>>0;
    if(!this.base) throw Error('Could not allocate the Blood workspace');
    this.buf=new Float64Array(this.api.memory.buffer,this.base,n);
    this.table=table;
  }
  ptr(offset){return this.base+offset*8}
  compile(doc,rig=rigs.A) {
    validate(doc);
    const a=rig.axis;
    if(!Array.isArray(a)||a.length!==11||!a.every(Number.isFinite)) throw Error('Invalid axis data');
    this.buf.set(a);
    this.buf.set([doc.startY,doc.targetY,doc.releaseMs,doc.fps,doc.cursorUs,doc.durationMs],16);
    const rc=this.api.rs_compile(this.base,11,this.ptr(16),6,this.ptr(32),12);
    if(rc) throw Error(planErrors[rc]);
    const values=Array.from(this.buf.subarray(32,44));
    const [startSteps,targetSteps,realizedY,slewMs,settledMs,flashMs,releaseMs,closeMs,tailMs,stopMs,editFrame,frames]=values;
    return {startSteps,targetSteps,realizedY,slewMs,settledMs,flashMs,releaseMs,closeMs,tailMs,stopMs,editFrame,frames,values};
  }
  seek(times,t) {
    if(!times.length||times.length>this.buf.length) return -1;
    this.buf.set(times);
    return this.api.rs_seek(this.base,times.length,t);
  }
  roll(v,dev,full=false) {
    if(v.length!==7||dev.length!==10) throw Error('Bad roll input');
    this.buf.set(v);
    this.buf.set(dev,16);
    const n=full?(v[6]+1)*2:0;
    if(n>this.buf.length-128) throw Error('Take too long');
    const rc=this.api.rs_roll(this.base,7,this.ptr(16),10,this.ptr(32),14,this.ptr(128),n);
    if(rc) throw Error('Blood rejected the world inputs ('+rc+')');
    const [entry,approach,contact,gate,y,choice,launch,vx,vy,post,hitX,approachMs,hitY,approachVy]=this.buf.subarray(32,46);
    return {entry,approach,contact,gate,y,choice,launch,vx,vy,post,hitX,approachMs,hitY,approachVy,
      ...(full?{trace:this.buf.slice(128,128+n)}:{})};
  }
  forecast(v,index,full=false) {
    const table=index===0?[]:this.table;
    if((index!==0&&index!==1)||v.length!==7||(index===1&&table.length!==76))throw Error('Missing transfer map');
    this.buf.set(v);
    this.buf.set(table,16);
    const n=full?(v[6]+1)*2:0;
    if(n>this.buf.length-128)throw Error('Take too long');
    const rc=this.api.rs_forecast(this.base,7,this.ptr(16),table.length,this.ptr(100),5,this.ptr(128),n);
    if(rc) throw Error('Blood rejected forecast ('+rc+')');
    const [pA,y,gate,contact,hitX]=this.buf.subarray(100,105);
    return {name:names[index],pA,y,gate,contact,hitX,choice:pA>=.5?1:2,...(full?{trace:this.buf.slice(128,128+n)}:{})};
  }
  pair(doc,rig=rigs.A,full=false) {
    const plan=this.compile(doc,rig);
    const origin=this.compile({...doc,targetY:doc.startY},rig);
    const models=names.map((name,i)=>{
      const base=this.forecast(vector(doc,origin.realizedY),i,full);
      const edit=this.forecast(vector(doc,plan.realizedY),i,full);
      const same=Math.max(0,base.pA+edit.pA-1,1-base.pA-edit.pA);
      return {name,base,edit,same};
    });
    const predicted=models[0].base.choice;
    const eligible=models.every(m=>m.same>=.9 && m.base.choice===predicted && m.edit.choice===predicted);
    return {plan,models,predicted,eligible};
  }
  // Replay a controller stream without issuing physical commands. A real
  // adapter may instead feed individual ticks using controller().
  controller(plan) {
    const offset=30000, input=offset+16, state=offset+32;
    const b=this.buf;
    b.set(plan.values,offset); b.fill(0,state,state+7);
    if(plan.values.length!==12)throw Error('Invalid plan');
    return (channels)=>{
      if(channels.length!==8)throw Error('Expected eight controller channels');
      b.set(channels,input);
      const cmd=this.api.rs_tick(this.ptr(offset),12,this.ptr(input),8,this.ptr(state),7);
      return {cmd,phase:b[state],choice:b[state+4],fault:b[state+6]};
    };
  }
  execute(plan,obs,inject=null) {
    const tick=this.controller(plan), events=[];
    const signals=['record','move','flash','release','close','stop','halt'];
    let status;
    for(let ms=0;ms<=plan.stopMs;ms++){
      const u=Math.max(0,Math.min(1,(ms-40)/plan.slewMs));
      const pos=Math.round(plan.startSteps+(plan.targetSteps-plan.startSteps)*u);
      const row=[ms,pos,1,1,+(ms===obs.entry),+(ms===obs.gate&&obs.choice===1),+(ms===obs.gate&&obs.choice===2),0];
      if(inject)inject(row);
      status=tick(row);
      for(let i=0;i<signals.length;i++)if(status.cmd&(1<<i))events.push({ms,type:signals[i]});
      if(status.fault)break;
    }
    return {...status,events,ok:status.phase===7 && status.choice===obs.choice};
  }
}

// A deterministic stream per observation. Reusing a discovery stream in
// confirmation is forbidden by the benchmark ledger.
export function random(seed) {
  let x=seed>>>0;
  return ()=>{
    x=(x+0x6D2B79F5)|0;
    let t=Math.imul(x^(x>>>15),1|x);
    t^=t+Math.imul(t^(t>>>7),61|t);
    return ((t^(t>>>14))>>>0)/4294967296;
  };
}
export function normal(rng) {
  return Math.sqrt(-2*Math.log(1-rng()))*Math.cos(2*Math.PI*rng());
}
export function mix(...parts) {
  let h=2166136261;
  for(const ch of parts.join('/')) h=Math.imul(h^ch.charCodeAt(0),16777619);
  return h>>>0;
}
export function shaHex(bytes) {
  return crypto.subtle.digest('SHA-256',bytes).then(b=>Array.from(new Uint8Array(b),n=>n.toString(16).padStart(2,'0')).join(''));
}
export function canonical(value) {
  if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';
  if(value!==null&&typeof value==='object')return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+canonical(value[k])).join(',')+'}';
  if((typeof value==='number'&&!Number.isFinite(value))||value===undefined)throw Error('Invalid receipt value');
  return JSON.stringify(value);
}
export const digest=value=>shaHex(new TextEncoder().encode(canonical(value)));
