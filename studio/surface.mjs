// This independent Blood module can be swapped without changing the v1 lock.
export class Laboratory {
  constructor(bytes) {
    this.api=new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports;
    this.api.__wasm_call_ctors?.();
    this.base=this.api.blood_alloc(5000*8,16)>>>0;
    if(!this.base)throw Error('Cannot allocate the laboratory');
    this.buf=new Float64Array(this.api.memory.buffer,this.base,5000);
  }
  update(capital,success) {
    if(capital.length!==10 || typeof success!=='boolean')throw Error('Malformed pair');
    this.buf.set(capital);
    if(this.api.lab_update(this.base,10,+success))throw Error('Invalid betting state');
    capital.set(this.buf.subarray(0,10));
  }
  flight(p,full=false) {
    if(p.length!==15)throw Error('Incorrect surface parameter count');
    this.buf.set(p);
    const code=this.api.lab_flight(this.base,15,this.base+16*8,18,this.base+40*8,full?4802:0);
    if(code)throw Error('Outside twin simulator domain ('+code+')');
    const [entry,approach,contact,gate,y,choice,launch,vx,vy,post,hitX,approachMs,hitY,approachVy,
      wall,wallX,energy,stop]=this.buf.subarray(16,34);
    return {entry,approach,contact,gate,y,choice,launch,vx,vy,post,hitX,approachMs,hitY,approachVy,
      wall,wallX,energy,stop,...(full?{trace:this.buf.slice(40,4842)}:{})};
  }
}

// One-to-one permutation on 32-bit indices. The study assigns disjoint
// integer addresses first. The same address intentionally repeats only
// for identical paired commands or an explicit counterfactual twin.
export function permute(x) {
  x=Math.imul(x^(x>>>16),0x7feb352d);
  x=Math.imul(x^(x>>>15),0x846ca68b);
  return (x^(x>>>16))>>>0;
}
