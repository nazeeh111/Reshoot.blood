// One orthographic projection for the camera plates, in-frame manipulator,
// motion trails and video export. Reverse projection preserves millimetres.
const cosine=.92050485345244,sine=.39073112848927;
const accent='#ff6757', gold='#ffc573',cyan='#71deeb',white='#f7f7fa';
const optical=(x,y,z=9)=>[x+33,136+y*cosine-z*sine];
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const short=x=>Number(x.toFixed(2)).toString();
export function timecode(us){
  const t=Math.floor(us/1000);
  return String(Math.floor(t/60000)).padStart(2,'0')+':'+String(Math.floor(t/1000)%60).padStart(2,'0')+'.'+String(t%1000).padStart(3,'0');
}
export function fitted(canvas){
  const {width,height}=canvas.getBoundingClientRect(),dpr=Math.min(2,window.devicePixelRatio||1);
  if(!width||!height)return null;
  const w=Math.round(width*dpr),h=Math.round(height*dpr);
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  const ctx=canvas.getContext('2d');
  ctx.setTransform(dpr,0,0,dpr,0,0);
  ctx.clearRect(0,0,width,height);
  return {ctx,width,height};
}
function line(ctx,x,y,u,v,color,width=1,dash=[]){
  ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.strokeStyle=color;
  ctx.lineWidth=width;ctx.setLineDash(dash);ctx.stroke();ctx.setLineDash([]);
}
function circle(ctx,x,y,r,color,stroke=0){
  ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);
  if(stroke){ctx.lineWidth=stroke;ctx.strokeStyle=color;ctx.stroke()}
  else{ctx.fillStyle=color;ctx.fill()}
}
function strokePath(ctx,coords,color,dash,width) {
  ctx.beginPath();
  coords.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
  ctx.lineJoin='round';ctx.lineCap='round';
  ctx.strokeStyle='rgba(10,13,16,.53)';ctx.lineWidth=width+1.25;ctx.stroke();
  ctx.setLineDash(dash);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();ctx.setLineDash([]);
}
function dot(ctx,x,y,col,sz){
  circle(ctx,x,y,sz,'#22232a');circle(ctx,x,y,sz-1,col);
}
export function pathPoints(trace,first,last,stride=6) {
  const a=Math.max(0,Math.floor(first)),b=Math.min(trace.length/2-1,Math.round(last));
  const points=[];
  for(let i=a;i<b;i+=stride)points.push(optical(trace[2*i],trace[2*i+1]));
  if(b>=a)points.push(optical(trace[2*b],trace[2*b+1]));
  return points;
}
function platePosition(take,ms){
  const {frozen:{doc,plan},values}=take.receipt;
  const k=clamp((ms-40)/plan.slewMs,0,1);
  return doc.startY+(values.post-doc.startY)*k;
}

// Draw a camera exposure without any vector predictions, scores or captions.
export function rawFrame(ctx,assets,take,ms,{postOverride,skipBall=false}={}){
  const {frozen:{doc,plan},values}=take.receipt;
  const t=clamp(Math.round(ms),0,doc.durationMs);
  ctx.drawImage(assets.plate,0,0,526,272);
  const sprite=(name,x,y,w=80,h=80)=>{
    const [px,py]=optical(x,y,0);
    ctx.drawImage(assets[name],px-w/2,py-h/2,w,h);
  };
  sprite('chute',0,doc.chuteY,128);
  if(t<values.launch||(values.entry&&t>=Math.max(plan.closeMs,values.entry+10)))sprite('pin',43.6,doc.chuteY);
  sprite('post',doc.postX,postOverride??platePosition(take,t));
  if(!skipBall)sprite('ball',take.trace[2*t],take.trace[2*t+1]);
  if([plan.flashMs,plan.tailMs].some(t0=>t>=t0&&t<t0+42)){
    circle(ctx,26,136-83,3.2,'white');
  }
  if(values.gate&&t>=values.gate){
    const y=values.choice===1?-109:109;
    circle(ctx,...optical(414,y,19),1.85,'#92ffbc');
  }
}

export function drawCamera(state,assets,els){
  const {camera,handle,editTag}=els;
  const frame=fitted(camera);
  if(!frame)return;
  const {width:w,height:h,ctx}=frame;
  const {d,source,take,mode,zoom,us,forecast,visible}=state;
  handle.hidden=true;editTag.hidden=true;
  const dual=mode==='split',landscape=w/h>2.1;
  const slots=dual?2:1;
  const cw=dual&&landscape?w/2:w,ch=dual&&!landscape?h/2:h;
  const ms=Math.min(d.durationMs,Math.round(us/1000));
  const scale=Math.min(cw/526,ch/272)*(zoom?1.92:1);
  const px=1/scale;
  state.scale=scale;
  for(let j=0;j<slots;j++){
    const orig=mode==='source'||(dual&&j===0);
    const recorded=orig?source:(take??source);
    const moving=!orig&&!take;
    const y=moving?d.targetY:platePosition(recorded,ms);
    const left=landscape?cw*j:0,top=landscape?0:ch*j;
    const shiftX=zoom?clamp(d.postX+33,137,389):263;
    const shiftY=zoom?clamp(136+y*cosine,73,201):136;
    const tx=left+cw*.5-scale*shiftX,ty=top+ch*.5-scale*shiftY;
    ctx.save();ctx.beginPath();ctx.rect(left,top,cw,ch);ctx.clip();
    ctx.translate(tx,ty);ctx.scale(scale,scale);
    ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
    const video=orig&&state.ref;
    if(video&&video.readyState>=2)ctx.drawImage(video,0,0,526,272);
    else rawFrame(ctx,assets,recorded,ms,moving?{postOverride:y}:{});
    // A recorded take remains editable. Its transparent hit target is
    // visible on hover and focus. The new edit goes on a copy.
    if(!moving&&(!dual||j===1)&&!state.demo){
      const [hx,hy]=optical(d.postX,y,16);
      handle.hidden=false;
      handle.style.left=(tx+hx*scale)+'px';handle.style.top=(ty+hy*scale)+'px';
      handle.style.width=handle.style.height=(43*scale)+'px';
      handle.setAttribute('aria-label','Edit recorded deflector. Drag or use the arrow keys.');
    }
    if(!orig){
      const actual=recorded.receipt.values;
      const maxTime=actual.gate||d.durationMs;
      const end=moving?maxTime:Math.min(ms,maxTime);
      if(visible.actual&&end>actual.launch){
        const pts=pathPoints(recorded.trace,actual.launch,end);
        strokePath(ctx,pts,'rgba(255,255,255,.93)',[],1.55*px);
        if(end===maxTime)dot(ctx,...pts.at(-1),white,4.5*px);
      }
      // The two nearly coincident predictions have different dash patterns.
      forecast.models.forEach(({edit},i)=>{
        if(!visible[i])return;
        const pts=pathPoints(edit.trace,d.releaseMs,edit.gate,3);
        ctx.lineDashOffset=i?3*px:0;
        strokePath(ctx,pts,i?cyan:gold,(i?[1,7]:[9,6]).map(k=>k*px),px*(i?2.6:2));
        ctx.lineDashOffset=0;
        dot(ctx,...pts.at(-1),i?cyan:gold,px*(i?4:5));
      });
      const [gx,gy]=optical(410,d.splitY);
      line(ctx,gx-6,gy,gx+32,gy,'#ffffffce',1.2*px,[4*px,3*px]);
      const [cx,cy]=optical(d.postX,y,16);
      if(moving){
        circle(ctx,cx,cy,21.4,white,1.1*px);
        for(const s of [-1,1]){
          const oy=cy+s*25;
          line(ctx,cx-3,oy,cx,oy+3*s,white,1.35*px);
          line(ctx,cx,oy+3*s,cx+3,oy,white,1.35*px);
        }
        handle.hidden=false;
        handle.style.left=(tx+cx*scale)+'px';handle.style.top=(ty+cy*scale)+'px';
        handle.style.width=handle.style.height=(43*scale)+'px';
        handle.setAttribute('aria-label','Deflector Y '+short(y)+' millimeters. Drag or press up and down arrows.');
        if(!dual&&w>=420){
          editTag.textContent=(y>=d.startY?'+':'−')+Math.abs(y-d.startY).toFixed(2)+' mm';
          editTag.hidden=false;
          editTag.style.left=clamp(tx+cx*scale,65,w-65)+'px';
          const pos=ty+(cy+31)*scale;
          editTag.style.top=(pos+28<top+ch?pos:ty+(cy-30)*scale-25)+'px';
        }
      }
      // Bring the bearing in front of the trajectory ink, without drawing
      // its soft shadow twice.
      ctx.save();
      const [bx,by]=optical(recorded.trace[ms*2],recorded.trace[ms*2+1]);
      ctx.beginPath();ctx.arc(bx,by,9.02,0,2*Math.PI);ctx.clip();
      const [ox,oy]=optical(recorded.trace[ms*2],recorded.trace[ms*2+1],0);
      ctx.drawImage(assets.ball,ox-40,oy-40,80,80);
      ctx.restore();
    }
    ctx.restore();
    if(dual){
      ctx.fillStyle='#171719dd';ctx.fillRect(left+8,top+8,128,22);
      ctx.fillStyle=white;ctx.font='12px "IBM Plex Mono", monospace';
      ctx.fillText(orig?(state.video?'Local video':'Original'):(take?'Rerun':'Proposed edit'),left+15,top+23);
    }
  }
}

export function drawTracks(state,assets,canvas){
  const frame=fitted(canvas);
  if(!frame)return;
  const {width:w,height:h,ctx}=frame;
  const {d,source,take,forecast}=state;
  const clip=state.mode==='source'?source:(take??source);
  const film=parseFloat(getComputedStyle(canvas).getPropertyValue('--film'));
  const ruler=30,row=(h-ruler-film)/3;
  const xp=ms=>w*ms/d.durationMs;
  const unit=w>910?200:w>570?400:800;
  ctx.font='11px "IBM Plex Mono", monospace';ctx.textBaseline='middle';
  for(let i=0;i<=d.durationMs;i+=unit/4){
    const x=Math.floor(xp(i))+.5;
    const major=i%unit===0;
    line(ctx,x,ruler-1,x,ruler-(major?9:5),'#4c4c51');
    if(major){
      line(ctx,x,ruler,x,h,'#2e2e32');
      ctx.fillStyle='#afafb6';
      if(x<w-37)ctx.fillText((i/1000).toFixed(1)+'s',x+4,12);
    }
  }
  const n=Math.ceil(w/(film*1.82));
  const band=w/n;
  const sample=state.filmCanvas??=document.createElement('canvas');
  sample.width=310;sample.height=160;
  const thumb=sample.getContext('2d');
  thumb.scale(310/526,160/272);
  ctx.save();ctx.beginPath();ctx.roundRect(.5,ruler+2,w-1,film-4,4);ctx.clip();
  for(let i=0;i<n;i++){
    const t=Math.floor(d.durationMs*(i+.5)/n);
    rawFrame(thumb,assets,clip,t);
    ctx.drawImage(sample,0,0,sample.width,sample.height,Math.round(i*band),ruler+2,Math.ceil(band)-1,film-4);
  }
  ctx.restore();
  ctx.lineWidth=1;ctx.strokeStyle='#69696f';ctx.stroke();
  let start=ruler+film;
  const p=forecast.plan;
  const move=xp(40),end=xp(40+p.slewMs);
  const off=clamp((d.targetY-d.startY)*1.3,-row*.24,row*.24);
  ctx.fillStyle='#302221';
  ctx.fillRect(move,start+4,w-move,row-8);
  const y=start+row*.56,v=y-off;
  line(ctx,0,y,move,y,accent,1.3);
  line(ctx,move,y,end,v,accent,1.3);
  line(ctx,end,v,w,v,accent,1.3);
  for(const [x,a] of [[move,y],[end,v]]){
    ctx.save();ctx.translate(x,a);ctx.rotate(Math.PI/4);ctx.fillStyle=accent;ctx.fillRect(-3,-3,6,6);ctx.restore();
  }
  ctx.font='11px "IBM Plex Mono",monospace';
  const label=short(d.targetY)+' mm';
  const xx=Math.min(Math.max(end+10,35),w-75);
  ctx.fillStyle='#302221';ctx.fillRect(xx-2,start+5,ctx.measureText(label).width+6,row-10);
  ctx.fillStyle='#ffc4bc';ctx.fillText(label,xx,start+row*.5);
  start+=row;
  const {values}=clip.receipt;
  const events=[['Release',p.releaseMs],['Entry',values.entry],['Gate '+(values.choice===1?'A':'B'),values.gate]];
  const baseline=start+row*.72;
  line(ctx,0,baseline,w,baseline,'#5c6369');
  let previous=-1;
  for(const [name,t] of events){
    if(!t)continue;
    const x=xp(t),top=start+row*.24;
    for(const [a,b,c,l] of [[x,baseline,x,top],[x,top,x+5,top],[x+5,top,x+5,baseline]])line(ctx,a,b,c,l,'#e4e6eb',1.4);
    const txt=w>500?name:name.replace('Release','R').replace('Entry','E');
    if(x>previous&&x+8+ctx.measureText(txt).width<w){
      ctx.fillStyle='#cfced2';ctx.fillText(txt,x+10,start+row*.4);
      previous=x+ctx.measureText(txt).width+10;
    }
  }
  start+=row;
  for(const [i,m] of forecast.models.entries()){
    const points=[];
    for(let t=0;t<d.durationMs;t+=5)points.push([xp(t),start+row*(.5+m.edit.trace[2*t+1]/260)+(i?1.8:-1.8)]);
    strokePath(ctx,points,i?cyan:gold,i?[2,3]:[],1.25);
  }
  for(let j=0;j<4;j++){
    const yy=Math.round(ruler+film+j*row)+.5;
    line(ctx,0,yy,w,yy,'#2d2d30');
  }
  const mark=xp(d.cursorUs/1000);
  ctx.fillStyle='#f7f7f8';ctx.beginPath();ctx.moveTo(mark-4,22);ctx.lineTo(mark+4,22);ctx.lineTo(mark,28);ctx.closePath();ctx.fill();
}
