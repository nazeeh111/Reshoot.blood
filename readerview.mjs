import {icon} from './icons.mjs';
import {labels,shaHex} from './core.mjs';
import {timecode} from './viewer.mjs';
import {download,clipPlayer} from './storage.mjs';
import {scanner,width,height,interpret} from './vision.mjs';
import {lampSamples,relativeMarkers} from './markers.mjs';
import {opticalDraft,opticalCSV} from './opticalfit.mjs';

const n=(x,d=2)=>x==null?'—':x.toFixed(d);
const gate=i=>i?'Gate '+labels[i]:'Unresolved';
const action=(key,label,glyph,style='outline')=>'<button type="button" class="'+style+'" data-opt="'+key+'">'+
  icon(glyph)+'<span>'+label+'</span></button>';
const field=(label,value)=>'<div><dt>'+label+'</dt><dd>'+value+'</dd></div>';
export function readerMarkup(entries,state){
  const options=entries.map(c=>'<option value="'+c.name+'" '+(state.name===c.name?'selected':'')+'>'+c.title+'</option>').join('');
  return '<div class="inside optical"><div class="page-head"><div><h2>Camera check</h2>'+
    '<p>Follow the marble in the decoded video and check its exit against the indicator light.</p></div>'+
    '<div class="actions">'+action('pick','Local M1 clip','open')+
    '<input hidden id="opticalFile" type="file" accept="video/*">'+
    '<button data-action="camera-clip" data-value="'+(state.name==='02-stress'?'02-native':'02-stress')+'" class="plain">'+
      icon('split')+(state.name==='02-stress'?'Full-size clip':'Compression test')+'</button></div></div>'+
    '<div class="reader-grid"><div><div class="reader-tools row"><select id="cameraTake" aria-label="Camera take">'+options+
    (state.local?'<option value="local" '+(state.name==='local'?'selected':'')+'>Local M1 clip</option>':'')+
    '</select><button id="overlayTrack" aria-pressed="true" class="plain">'+icon('layers')+'Track</button></div>'+
    '<div class="pixel-stage"><canvas id="imageReadout" width="1052" height="544" aria-label="Measured camera track" role="img"></canvas>'+
    '<span id="cameraPending" role="status">Loading camera frames…</span></div>'+
    '<div class="reader-player controls">'+action('play','Play','play','plain')+
    '<time id="pixelClock"></time><input id="pixelScrub" type="range" min="0" max="143" value="'+state.frame+'" aria-label="Camera frame">'+
    '<span class="mono" id="pixelFrame"></span></div>'+
    '<div id="frameData" class="frame-data"></div>'+
    '<div class="reader-key"><span><i></i>Pixel track</span><span><i></i>Post centroid</span><span>60 fps · 144 frames</span></div></div>'+
    '<div class="reader-side stack"><div id="cameraCounts"></div>'+
    '<div class="split-entry row"><label for="splitAt">Gate split Y</label><div class="controls"><input type="number" id="splitAt" min="-65" max="65" step="any" aria-label="Gate split Y in millimeters"><span class="note">mm</span></div></div>'+
    '<div class="controls">'+action('scan','Measure pixels','target','primary wide')+action('cancel','Stop','close')+'</div>'+
    '<div id="scanProgress" role="status" aria-live="polite"></div>'+
    '<div class="actions" id="pixelActions">'+action('json','Report','download')+action('csv','CSV','download')+action('draft','Edit setup','edit')+'</div></div></div>'+
    '<div class="optical-to-study"><button data-action="transfer" data-value="#video-study" class="plain">'+icon('chart')+'How did this reader do on 96 videos?</button></div>'+
    '<details class="twin-proof"><summary>Calibration and limits</summary><div class="columns block">'+
    '<div><h3>What the reader knows</h3><p>One image of the stationary bearing supplies the template. The reader follows its appearance, measures the red post and looks for two white sync flashes. No simulator trajectory is an input.</p><p>The original check uses fixed light thresholds. Measure pixels times the brightness change and separately checks the color of the final signal. It compares both readers on exactly the same frames.</p>'+
    '<p>With the gate split supplied, it checks the measured crossing at X = 410 mm against the lit exit indicator. Weak, missing or inconsistent evidence stays unresolved.</p></div>'+
    '<div><h3>Using your own clip</h3><p>Use the fixed M1 projection for 2.4 seconds at 60 frames per second, with the flashes at 520 and 2,280 ms. The browser samples 144 timestamps. It assumes that exposure rate and projection. It cannot verify either from the video container. Local files stay in the tab.</p>'+
    '<p>Edit setup estimates motion from the approach and uses the settled post as the new starting position. Subsequent releases are simulations. The fit cannot recover a unique material or guarantee that a physical recording is genuine.</p>'+
    '<a href="https://github.com/nazeeh111/Reshoot.blood/blob/main/optics/README.md" target="_blank" rel="noreferrer">Optical protocol</a></div></div></details></div>';
}

export function dataPanel(report,live,local){
  if(!report)return '<h3>Awaiting measurement</h3><p>Enter the calibrated gate split. Then scan all frames of this clip.</p>';
  const {choice,gate:g,settle,tracked,minCorrelation,issues}=report;
  const note=local?'Measured local clip':live?'Decoded in this browser':'Archived pixel measurement';
  const revised=report.format==='reshoot-optical/2';
  const before=revised?interpret(report.frames,report.splitY):null;
  return '<div class="camera-verdict"><div class="note">'+note+'</div><h3 class="'+(choice?'good':'warn')+'">'+gate(choice)+'</h3></div>'+
    '<dl class="metrics">'+field('Tracked frames',tracked+' / 144')+field('Crossing',gate(report.trajectory))+
    field('Indicator timing',gate(report.gateLight))+(revised?field('Final color',gate(report.colorGate)):'')+field('Exit Y',g?n(g.y)+' mm':'—')+
    field('Crossing time',g?n(g.ms,1)+' ms':'—')+field('Settled post Y',settle?n(settle.y)+' mm':'—')+
    field('Lowest match',n(minCorrelation,3))+field('Sync marks',String(report.flashes.length))+
    (revised?field('Original check',gate(before.choice)):'')+'</dl>'+
    (issues.length?'<p class="warn">'+issues.join(' · ')+'</p>':'<p class="subtle">Position and light agree. Both clock marks were visible.</p>')+
    (!revised&&!choice?'<p>Measure pixels to try separate brightness and color checks.</p>':'');
}
// Only complete sequences can become reports. The same adapter also works with
// an external decoder yielding one RGBA frame per request.
export async function scanSequence({read,wasm,calibration,signal,splitY,progress}){
  const observer=scanner(wasm,calibration),preview={splitY,frames:[]};
  for(let i=0;i<144;i++){
    signal.throwIfAborted();
    const rgba=await read(i,signal);
    signal.throwIfAborted();
    preview.frames.push({...observer.add(rgba),...lampSamples(rgba)});
    if(!(i%4)||i===143)progress?.(i,preview);
  }
  signal.throwIfAborted();
  return {...relativeMarkers(preview.frames,splitY),count:144};
}

export function waitForSeek(v,index,signal){
  if(signal.aborted)return Promise.reject(new DOMException('Cancelled','AbortError'));
  const stamp=(index+.25)/60;
  if(!v.seeking&&v.readyState>=2&&Math.abs(v.currentTime-stamp)<.001)return Promise.resolve();
  return new Promise((resolve,reject)=>{
    const cleanup=()=>{
      clearTimeout(timer);v.removeEventListener('seeked',ready);v.removeEventListener('error',error);
      signal.removeEventListener('abort',abort);
    };
    const ready=()=>{
      if(v.seeking||v.readyState<2||Math.abs(v.currentTime-stamp)>.008)return;
      cleanup();resolve();
    };
    const error=()=>{cleanup();reject(Error('Camera seek failed at frame '+(index+1)))};
    const abort=()=>{cleanup();reject(new DOMException('Cancelled','AbortError'))};
    const timer=setTimeout(error,15000);
    signal.addEventListener('abort',abort,{once:true});
    v.addEventListener('seeked',ready);v.addEventListener('error',error,{once:true});
    v.currentTime=stamp;
  });
}
function paintPixels(ctx,video,report,i,show){
  ctx.drawImage(video,0,0,width,height);
  const f=report?.frames[i];
  if(!f||!show)return;
  const u=x=>2*(x+33),v=y=>265+1.841009707*y;
  const ring=(x,y,r,col)=>{
    ctx.strokeStyle=col;ctx.lineWidth=1.8;ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.stroke();
    for(const a of [0,Math.PI/2,Math.PI,Math.PI*1.5]){
      ctx.beginPath();ctx.moveTo(x+(r+3)*Math.cos(a),y+(r+3)*Math.sin(a));
      ctx.lineTo(x+(r+11)*Math.cos(a),y+(r+11)*Math.sin(a));ctx.stroke();
    }
  };
  ctx.save();
  ctx.setLineDash([7,5]);ctx.lineWidth=2;ctx.strokeStyle='white';ctx.beginPath();
  ctx.moveTo(867,v(report.splitY));ctx.lineTo(965,v(report.splitY));ctx.stroke();ctx.setLineDash([]);
  let down=false;ctx.beginPath();
  for(const a of report.frames.slice(0,i+1)){
    if(a.x===null){down=false;continue}
    if(down)ctx.lineTo(u(a.x),v(a.y));else ctx.moveTo(u(a.x),v(a.y));down=true;
  }
  ctx.lineWidth=5;ctx.strokeStyle='#1414198c';ctx.stroke();
  ctx.lineWidth=2.5;ctx.strokeStyle='#71deeb';ctx.stroke();
  if(f.x!==null)ring(u(f.x),v(f.y),22,'#71deeb');
  if(f.postX!==null)ring(u(f.postX),260+1.841009707*f.postY,39,'#ffc573');
  ctx.restore();
}

export function installReader(root,app,ui){
  const s=app.optical??={name:'source',frame:86,local:null,readings:{}};
  const list=app.opticalData.entries;
  const item=list.find(x=>x.name===s.name);
  if(!item&&!s.local)throw Error('Camera take is unavailable');
  const isLocal=!item;
  root.innerHTML=readerMarkup(list,s);
  const $=id=>document.getElementById(id);
  const button=key=>root.querySelector('[data-opt="'+key+'"]');
  const canvas=$('imageReadout'),ctx=canvas.getContext('2d',{willReadFrequently:true});
  const slider=$('pixelScrub'),split=$('splitAt'),progress=$('scanProgress');
  const abort=new AbortController();
  let active=true,video,playing=false,show=true,scanning=false,file,sha,scanJob;
  let report=s.readings[s.name]??item?.data;
  let generation=0,seekJob,raf;
  split.value=report?.splitY??(isLocal?s.localSplit:null)??app.d.splitY;
  split.disabled=!isLocal;
  const controls=()=>{
    $('pixelActions').hidden=!report;
    button('draft').disabled=!report?.choice||!video||scanning;
    button('scan').disabled=!video||scanning;
    button('cancel').hidden=!scanning;
    root.querySelector('[data-action="camera-clip"]').disabled=scanning;
    button('play').disabled=!video||scanning;
    button('json').disabled=button('csv').disabled=!report||scanning;
    split.disabled=scanning||!isLocal;
    $('cameraTake').disabled=button('pick').disabled=slider.disabled=scanning;
    $('cameraCounts').innerHTML=dataPanel(report,!!s.readings[s.name],isLocal);
  };
  const annotate=(index,rec=report)=>{
    const f=rec?.frames[index];
    $('pixelClock').textContent=timecode(Math.ceil(index*1e6/60));
    $('pixelFrame').textContent=(index+1)+' / 144';
    $('frameData').innerHTML='<dl>'+field('X · mm',n(f?.x))+field('Y · mm',n(f?.y))+
      field('Match',n(f?.score,3))+field('Flash',f?(f.light>(rec?.levels?.light.cut??210)?'On':'Off'):'—')+'</dl>';
    slider.value=index;slider.setAttribute('aria-valuetext','Frame '+(index+1)+' of 144');
    canvas.setAttribute('aria-label','Frame '+(index+1)+(f?.x==null?'':', bearing X '+n(f.x)+' and Y '+n(f.y)+' millimeters'));
  };
  const pause=()=>{
    playing=false;cancelAnimationFrame(raf);
    if(video)video.pause();
    button('play').innerHTML=icon('play')+'Play';
  };
  function onError(err){
    if(active&&err.name!=='AbortError')ui.report(err);
  }
  async function seek(n){
    const token=++generation;
    if(!video||scanning)return;
    s.frame=n;seekJob?.abort();seekJob=new AbortController();
    try{
      await waitForSeek(video,n,seekJob.signal);
      if(!active||token!==generation||playing||scanning)return;
      paintPixels(ctx,video,report,n,show);annotate(n);
    }catch(e){onError(e)}
  }
  async function prepare(){
    try{
      if(isLocal)file=s.local;
      else file=new Blob([await ui.bytes(item.asset)],{type:'video/mp4'});
      if(!active)return;
      sha=await shaHex(await file.arrayBuffer());
      if(item&&sha!==item.data.sha256.clip)throw Error('Camera file differs from the measured clip');
      const v=await clipPlayer(file);
      if(!active){URL.revokeObjectURL(v.src);return}
      if(!Number.isFinite(v.duration)||!v.videoHeight||Math.abs(v.duration-2.4)>.02||Math.abs(v.videoWidth/v.videoHeight-width/height)>.01){
        URL.revokeObjectURL(v.src);throw Error('Use the fixed M1 camera format, 144 frames at 60 fps.');
      }
      video=v;
      v.addEventListener('ended',()=>{if(active&&!scanning){pause();void seek(143)}},{signal:abort.signal});
      $('cameraPending').hidden=true;controls();await seek(s.frame);
    }catch(error){
      if(active){$('cameraPending').textContent=error.message;progress.textContent='This clip was not measured.'}
    }
  }
  async function scan(){
    if(scanning||!video)return;
    const cut=split.valueAsNumber;
    if(!Number.isFinite(cut)||Math.abs(cut)>65)throw Error('Use a split from −65 to 65 mm');
    const initial=s.frame;
    generation++;seekJob?.abort();pause();scanning=true;scanJob=new AbortController();controls();
    try{
      const result=await scanSequence({
        wasm:app.readerBytes,calibration:app.calibration,signal:scanJob.signal,splitY:cut,
        read:async(i,signal)=>{
          await waitForSeek(video,i,signal);
          signal.throwIfAborted();
          ctx.drawImage(video,0,0,width,height);
          return ctx.getImageData(0,0,width,height).data;
        },
        progress:(i,preview)=>{
          if(!(i%16)||i===143)progress.textContent='Reading frame '+(i+1)+' of 144';
          paintPixels(ctx,video,preview,i,show);annotate(i,preview);
        }
      });
      if(!active||scanJob.signal.aborted)return;
      report=s.readings[s.name]={...result,
        sha256:{clip:sha,calibration:app.opticalData.calibration,reader:app.opticalData.reader,
          markers:app.opticalData.markers,interpreter:app.opticalData.interpreter}};
      progress.textContent='Measured all 144 frames in this browser. '+gate(report.choice)+'.';
      ui.say(progress.textContent);
    }catch(err){
      if(active){progress.textContent=err.name==='AbortError'?'Scan cancelled. No partial measurement was saved.':err.message}
    }finally{
      scanning=false;
      if(active){controls();await seek(initial)}
    }
  }
  async function play(){
    if(!video||scanning)return;
    if(playing){pause();return}
    if(s.frame>=143)await seek(0);
    if(!active||scanning)return;
    playing=true;video.playbackRate=.5;
    button('play').innerHTML=icon('pause')+'Pause';
    try{await video.play()}catch(e){pause();throw e}
    const tick=()=>{
      if(!active||!playing)return;
      const i=Math.min(143,Math.floor(video.currentTime*60));
      if(s.frame!==i){s.frame=i;paintPixels(ctx,video,report,i,show);annotate(i)}
      raf=requestAnimationFrame(tick);
    };
    raf=requestAnimationFrame(tick);
  }
  button('play').onclick=ui.safe(play);
  button('pick').onclick=()=>{$('opticalFile').value='';$('opticalFile').click()};
  $('opticalFile').onchange=ui.safe(ev=>{
    const f=ev.target.files[0];if(!f)return;
    if(f.size>100e6)throw Error('Choose a clip smaller than 100 MB');
    s.local=f;s.localSplit=app.d.splitY;s.name='local';delete s.readings.local;s.frame=68;ui.refresh('cameraTake');
  });
  $('cameraTake').onchange=ev=>{s.name=ev.target.value;ui.refresh('cameraTake')};
  slider.oninput=ev=>{pause();void seek(+ev.target.value)};
  split.oninput=()=>{
    delete s.readings.local;report=null;s.localSplit=split.value;
    progress.textContent='';controls();pause();void seek(s.frame);
  };
  $('overlayTrack').onclick=()=>{
    show=!show;$('overlayTrack').setAttribute('aria-pressed',String(show));
    if(video&&!scanning)paintPixels(ctx,video,report,s.frame,show);
  };
  button('scan').onclick=ui.safe(scan);
  button('cancel').onclick=()=>scanJob?.abort();
  button('json').onclick=()=>download('reshoot-optical-'+s.name+'.json',report);
  button('csv').onclick=()=>download('reshoot-optical-'+s.name+'.csv',opticalCSV(report),'text/csv');
  button('draft').onclick=ui.safe(async()=>{
    pause();const estimate=opticalDraft(report,s.frame);
    await ui.draft(estimate,file);
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()},{signal:abort.signal});
  document.addEventListener('keydown',ev=>{
    if(ev.defaultPrevented||app.busy||!video||scanning||$('sheet').open||ev.metaKey||ev.ctrlKey||ev.altKey||
      ev.target.closest('input,button,select,a,summary'))return;
    if(ev.key===' '){ev.preventDefault();ui.safe(play)()}
    if(ev.key==='ArrowRight'||ev.key==='ArrowLeft'){
      ev.preventDefault();pause();
      void seek(Math.min(143,Math.max(0,s.frame+(ev.key==='ArrowRight'?1:-1)*(ev.shiftKey?10:1))));
    }
  },{signal:abort.signal});
  annotate(s.frame);controls();void prepare();
  return ()=>{active=false;abort.abort();scanJob?.abort();seekJob?.abort();pause();if(video)URL.revokeObjectURL(video.src)};
}
