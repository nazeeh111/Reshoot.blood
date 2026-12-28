import {icon} from './icons.mjs';
import {labels} from './core.mjs';
import {rawFrame,fitted,pathPoints,timecode} from './viewer.mjs';
import {download} from './storage.mjs';
import {noProbe,openTwins,runProbe,runTarget,twinPolicies} from './twins.mjs';

const format=y=>y.toFixed(2);
const chance=p=>p<.00005?'<0.01%':p>.99995?'>99.99%':(p*100).toFixed(2)+'%';
const pct=p=>chance(p).replace('<','&lt;').replace('>','&gt;');
const colors=['#ffc573','#71deeb'];
const button=(key,name,glyph,style='outline')=>'<button type="button" data-twin="'+key+'" class="'+style+'">'+
  (glyph?icon(glyph):'')+'<span>'+name+'</span></button>';
const monoButton=(key,name,glyph,off=false)=>'<button type="button" data-twin="'+key+'" title="'+name+'" aria-label="'+name+'" '+(off?'disabled':'')+'>'+icon(glyph)+'</button>';
const selected=(a,b)=>a===b?' selected':'';
const pressed=value=>'aria-pressed="'+Boolean(value)+'"';
const siteURL='https://nazeeh111.github.io/Reshoot.blood/';
const which=(t,r)=>r?t.targets.indexOf(r.record.test.frozen.target):t.index===28?4:
  t.targets.reduce((best,y,j,ys)=>Math.abs(y-t.options.contrast)<Math.abs(ys[best]-t.options.contrast)?j:best,0);
export function twinState(app,index=28,restored=null) {
  const t=restored?.t??openTwins(app.e,app.lab,app.twins,index);
  const q=restored?.probe?.receipt.frozen.target??t.options.contrast;
  const method=Object.keys(t.options).find(k=>t.options[k]===q)??'manual';
  const j=which(t,restored?.result);
  return {t,q,method,j,probe:restored?.probe??null,result:restored?.result??null,
    rep:restored?.result?.record.test.frozen.rep??0,frame:restored?143:69,
    display:restored?'test':'source',speed:.5,dots:true};
}

function twinHeading(s,count){
  const {t}=s,n=t.index+1;
  return '<div class="twin-title"><div><h2>Hidden contact</h2>'+
    '<p>Two identical source clips hide different impact responses. Use one probe to tell them apart.</p></div>'+
    '<div class="layout-chooser controls">'+monoButton('previous','Previous layout','previous',n===1)+
      '<label>Layout <input id="layoutNo" type="number" min="1" max="'+count+'" value="'+n+'" aria-label="Layout number"> of '+count+'</label>'+
      monoButton('next','Next layout','next',n===count)+monoButton('share','Copy layout link','copy')+'</div></div>';
}
function filmstrip(s){
  return '<div class="twin-transport"><div class="controls">'+monoButton('start','First frame','home')+monoButton('back','Previous frame','previous')+
    '<button id="pairedPlay" class="primary" aria-label="Play both cameras" data-twin="play">'+icon('play')+'</button>'+
    monoButton('step','Next frame','next')+'</div><time id="pairTime"></time>'+
    '<input type="range" min="0" max="143" value="'+s.frame+'" id="pairedScrub" aria-label="Synchronized frame">'+
    '<select id="pairSpeed" aria-label="Twin playback speed">'+[.1,.25,.5,1,2].map(v=>'<option value="'+v+'"'+selected(s.speed,v)+'>'+v+'×</option>').join('')+'</select>'+
    '<div class="pair-tabs controls">'+['source','probe','test'].map((name,i)=>
      '<button data-twin="clip" data-clip="'+name+'" '+pressed(s.display===name)+' '+(i===1&&!s.probe||i===2&&!s.result?'disabled':'')+'>'+['Source','Probe','Test'][i]+'</button>').join('')+'</div></div>';
}
function instrument(s,k){
  return '<section class="twin-monitor"><div class="row"><h3><i></i>Twin '+(k+1)+'</h3><span class="mono" id="reading'+k+'"></span></div>'+
    '<canvas class="pair-camera" id="twin'+k+'" width="1052" height="544" role="img" aria-label="Twin '+(k+1)+' simulated view"></canvas>'+
    '<div id="prediction'+k+'" class="twin-forecast"></div></section>';
}
function choices(s){
  const {t,q,probe,j,result,method}=s;
  if(result){
    const record=result.record;
    const delta=Math.abs(record.test.records[1].readout.exitY-record.test.records[0].readout.exitY);
    const pair=record.test.records.map(r=>labels[r.readout.gate]);
    return '<div id="pairPending" role="status">Both predictions locked · Recording the test</div><div class="twin-answer"><div><h3 id="answerHead" tabindex="-1">'+(pair[0]===pair[1]?'Both twins reached '+pair[0]:'Twin 1 reached '+pair[0]+' and Twin 2 reached '+pair[1])+'</h3>'+
      '<p>Exit separation <strong>'+delta.toFixed(2)+' mm</strong> · Test Y '+format(t.targets[j])+' mm · Repeat '+(s.rep+1)+' of 3</p></div>'+
      '<div class="actions">'+button('again','Change test','reset')+button('record','Save twin record','download','primary')+'</div></div>';
  }
  if(!probe){
    const max=Math.max(1e-9,...t.gains);
    return '<div class="probe-picker"><div class="probe-select"><label for="probePolicy">Pick a diagnostic release</label>'+
      '<select id="probePolicy">'+Object.entries({...twinPolicies,manual:'Manual position'}).map(([v,n])=>
        '<option value="'+v+'"'+selected(v,method)+'>'+n+'</option>').join('')+'</select></div>'+
      '<div class="query-rail"><div class="row"><span>Expected error reduction</span><span id="probeY" class="mono">Y '+format(q)+' mm</span></div>'+
      '<div class="gain-bars" role="group" aria-label="Probe positions">'+t.probes.map((y,i)=>
        '<button type="button" '+pressed(q===y)+' data-twin="position" data-idx="'+i+'" aria-label="Probe Y '+y+' millimeters, estimated reduction '+t.gains[i].toFixed(4)+'" title="Y '+format(y)+' mm · '+t.gains[i].toFixed(4)+' expected reduction"><b style="height:'+Math.max(4,100*t.gains[i]/max)+'%"></b></button>').join('')+'</div></div>'+
        button('probe','Run probe','pulse','primary')+'</div>'+
        '<p class="note">Each bar is one reachable position. A taller bar means this probe could teach the model more about other moves. The ring marks the proposed post.</p>';
  }
  return '<div class="probe-picker"><div class="probe-select"><label for="repeatNo">Choose a different edit</label>'+
    '<select id="repeatNo" aria-label="Scored repetition">'+[0,1,2].map(i=>'<option value="'+i+'"'+selected(s.rep,i)+'>Repeat '+(i+1)+' of 3</option>').join('')+'</select></div>'+
    '<div class="query-rail"><div class="row"><label for="scoredY">Test position</label><span class="mono" id="targetY">Y '+format(t.targets[j])+' mm</span></div>'+
    '<input id="scoredY" type="range" min="0" max="'+(t.targets.length-1)+'" value="'+j+'"></div>'+
    button('test','Lock &amp; test','lock','primary')+'</div>'+
    '<p class="note">The test is a new position. Both predictions lock before either test runs. The graphic shows a replay of the probe until you press Lock &amp; test.</p>';
}
function table(s){
  const {t,q,probe,j,result}=s;
  const data=result?.record.test;
  const line=(k,a,b='')=>'<tr><th scope="row">'+k+'</th><td>'+a+'</td><td>'+b+'</td></tr>';
  const values=(rows,fn)=>rows.map(fn);
  const locks=[probe?.receipt.id,data?.id].filter(Boolean);
  return '<details class="twin-proof"><summary>Inspect the evidence</summary>'+
    '<div class="columns block"><div><div class="table-scroll"><table><thead><tr><th>Measurement</th><th>Twin 1</th><th>Twin 2</th></tr></thead><tbody>'+
    line('Source Y',...t.source.map(v=>format(v.receipt.readout.exitY)+' mm'))+
    line('Source controls','8 / 8','8 / 8')+
    (probe?line('Probe exit at '+format(q)+' mm',...values(probe.receipt.records,r=>labels[r.readout.gate]+' · '+format(r.readout.exitY))):'')+
    (data?line('Test exit at '+format(t.targets[j])+' mm',...values(data.records,r=>labels[r.readout.gate]+' · '+format(r.readout.exitY)))+
      line('Exit time',...values(data.records,r=>r.readout.arrival+' ms'))+
      line('Post contact',...result.clips.map(c=>c.receipt.values.contact?Math.round(c.receipt.values.contact)+' ms':'None')):'')+
    '</tbody></table></div></div><div><p>These are archived C2 simulations. Their sleeves look alike. The source misses both posts, so every measured source frame matches. The same random disturbances are applied to each twin.</p>'+
    '<p>Test probabilities come from a model fitted on other layouts. A different probe changes the measured input while keeping those weights fixed.</p>'+
    (locks.length?'<p class="mono note">Locks · '+locks.map(k=>k.slice(0,12)).join(' / ')+'</p>':'')+
    '<a href="https://github.com/nazeeh111/Reshoot.blood/blob/main/frontier/PLAN.md" target="_blank" rel="noreferrer">Read the protocol</a></div></div></details>';
}
export function twinMarkup(s,count){
  return '<div class="inside lab-inside">'+twinHeading(s,count)+
    '<div class="twin-instruments">'+instrument(s,0)+instrument(s,1)+'</div>'+filmstrip(s)+
    '<div class="twin-controls">'+choices(s)+'</div>'+
    '<div class="row twin-foot"><div class="actions">'+button('reset','Start over','reset','plain')+
    (s.result?button('send','Try geometry on A','edit','plain'):'')+
    '<button data-action="view" data-value="study" class="plain">'+icon('chart')+'Compare methods</button></div>'+
    '<span class="note">C2 simulation · '+(s.probe?('Probe Y '+format(s.q)+' mm'):'8 controls per twin')+'</span></div>'+
    table(s)+'</div>';
}

function drawMonitor(s,k,ms,assets,node){
  const clip=(s.display==='source'?s.t.source:s.display==='probe'?s.probe.clips:s.result.clips)[k];
  const {doc:d}=clip.receipt.frozen,v=clip.receipt.values;
  const frame=fitted(node);
  if(!frame)return;
  const {ctx,width,height}=frame;
  ctx.save();ctx.scale(width/526,height/272);
  rawFrame(ctx,assets,clip,ms);
  const y=(b,z=9)=>136+b*.92050485345-z*.39073112849;
  ctx.beginPath();ctx.setLineDash([3,2]);ctx.lineWidth=1;
  ctx.moveTo(437,y(d.splitY));ctx.lineTo(476,y(d.splitY));ctx.strokeStyle='#ebeef5';ctx.stroke();
  if(ms>=v.launch){
    const coords=pathPoints(clip.trace,v.launch,Math.min(ms,v.gate),3);
    ctx.beginPath();ctx.setLineDash([]);
    coords.forEach(([x,z],i)=>i?ctx.lineTo(x,z):ctx.moveTo(x,z));
    ctx.lineWidth=2.8;ctx.strokeStyle='#1212149c';ctx.stroke();
    ctx.lineWidth=1.45;ctx.strokeStyle='#fcfcfe';ctx.stroke();
  }
  if(s.display==='test'){
    const path=s.result.record.test.frozen.predictions[k].path;
    ctx.strokeStyle=colors[k];ctx.lineWidth=1.6;ctx.setLineDash([4,4]);ctx.beginPath();
    const points=path.map((o,i)=>[33+d.postX+(410-d.postX)*i/5,y(o)]);
    points.forEach(([x,z],i)=>i?ctx.lineTo(x,z):ctx.moveTo(x,z));ctx.stroke();
    ctx.setLineDash([]);ctx.fillStyle=colors[k];ctx.strokeStyle='#171719';
    for(const [x,z] of points){ctx.beginPath();ctx.arc(x,z,3.2,0,Math.PI*2);ctx.fill();ctx.stroke()}
  }else if(!s.result){
    const cy=y(s.probe?s.t.targets[s.j]:s.q,16),cx=d.postX+33;
    ctx.setLineDash([5,3]);ctx.strokeStyle=colors[k];ctx.lineWidth=1.5;
    ctx.beginPath();ctx.arc(cx,cy,22,0,2*Math.PI);ctx.stroke();
    ctx.setLineDash([]);ctx.beginPath();ctx.moveTo(cx-3,cy);ctx.lineTo(cx+3,cy);
    ctx.moveTo(cx,cy-3);ctx.lineTo(cx,cy+3);ctx.stroke();
  }
  ctx.restore();
  const read=clip.receipt.readout;
  const gate=ms>=v.gate?'Gate '+labels[read.gate]+' · '+format(read.exitY)+' mm':ms<v.launch?'Ready':v.contact&&ms>=v.contact?'Contact':'Rolling';
  document.getElementById('reading'+k).textContent=gate;
  node.setAttribute('aria-label','Twin '+(k+1)+', '+s.display+' at '+ms+' milliseconds. '+gate);
}
export function installTwins(root,app,ui){
  const s=app.twin??=twinState(app);
  const t=s.t;
  root.innerHTML=twinMarkup(s,app.twins.count);
  const $=id=>document.getElementById(id);
  const scrub=$('pairedScrub'),playButton=$('pairedPlay');
  let raf=0,observing=true;
  const repaint=()=>{
    if(!observing)return;
    const us=app.e.api.rs_pts(s.frame,60);
    scrub.value=s.frame;scrub.setAttribute('aria-valuetext',timecode(us)+' · Frame '+(s.frame+1)+' of 144');
    $('pairTime').textContent=timecode(us);
    const pending=$('pairPending');
    if(pending){
      const wait=s.display==='test'&&s.result.clips.some(v=>us<v.receipt.values.gate*1000);
      pending.hidden=!wait;pending.nextElementSibling.hidden=wait;
      root.querySelector('.twin-proof').hidden=wait;
    }
    for(let k=0;k<2;k++)drawMonitor(s,k,Math.round(us/1000),ui.assets,$('twin'+k));
  };
  function forecasts(){
    for(let k=0;k<2;k++){
      const node=$('prediction'+k),prior=noProbe(t,app.twins,t.targets[s.j]);
      const post=s.probe?.receipt.predictions[s.j][k];
      const probability=post??prior;
      const sub=post?'Flip chance at Y '+format(t.targets[s.j])+' mm':'Flip at Y '+format(t.targets[s.j])+' mm';
      node.innerHTML='<div><span>'+sub+'</span><strong>'+pct(probability.p)+'</strong></div>'+
        '<span class="note">'+(post?'Before probe '+pct(prior.p):'8 matched sources')+'</span>';
    }
    if($('scoredY'))$('scoredY').setAttribute('aria-valuetext',format(t.targets[s.j])+' millimeters');
  }
  const pause=()=>{
    if(raf)cancelAnimationFrame(raf);raf=0;
    playButton.innerHTML=icon('play');playButton.setAttribute('aria-label','Play both cameras');
  };
  function play(){
    if(raf){pause();return}
    if(s.frame===143)s.frame=0;
    playButton.innerHTML=icon('pause');playButton.setAttribute('aria-label','Pause both cameras');
    let position=s.frame,last=performance.now();
    const tick=now=>{
      if(!observing)return;
      position+=(now-last)*.06*s.speed;last=now;
      const n=Math.min(143,Math.floor(position));
      if(n!==s.frame){s.frame=n;repaint()}
      if(position>=144){pause();ui.say('Both cameras finished. '+$('reading0').textContent+' and '+$('reading1').textContent);return}
      raf=requestAnimationFrame(tick);
    };
    raf=requestAnimationFrame(tick);
  }
  const seek=i=>{pause();s.frame=Math.min(143,Math.max(0,i));repaint()};
  const changeLayout=index=>{
    if(!Number.isInteger(index)||index<0||index>=app.twins.count){$('layoutNo').value=t.index+1;throw Error('Choose a layout from 1 to '+app.twins.count)}
    app.twin=twinState(app,index);ui.refresh('layoutNo');ui.say('Layout '+(index+1)+' loaded');
  };
  function setProbe(y,method){
    s.q=y;s.method=method;$('probePolicy').value=method;$('probeY').textContent='Y '+format(y)+' mm';
    root.querySelectorAll('[data-twin="position"]').forEach(b=>b.setAttribute('aria-pressed',String(t.probes[+b.dataset.idx]===y)));
    repaint();ui.say('Diagnostic position '+format(y)+' millimeters');
  }
  function arrive(display){
    s.display=display;s.frame=ui.reduced.matches?143:0;s.autoplay=!ui.reduced.matches;
    ui.refresh('pairedPlay');
  }
  const click=ui.safe(async ev=>{
    const b=ev.target.closest('[data-twin]');
    if(!b||b.disabled||app.busy)return;
    switch(b.dataset.twin){
      case 'play':return play();
      case 'back':return seek(s.frame-1);
      case 'step':return seek(s.frame+1);
      case 'start':return seek(0);
      case 'previous':return changeLayout(t.index-1);
      case 'next':return changeLayout(t.index+1);
      case 'position':return setProbe(t.probes[+b.dataset.idx],'manual');
      case 'share':{
        const url=siteURL+'#twin='+(t.index+1);
        try{await navigator.clipboard.writeText(url);ui.notify('Layout link copied')}
        catch{ui.notify(url)}return;
      }
      case 'clip':s.display=b.dataset.clip;return ui.refresh('pairedPlay');
      case 'reset':return changeLayout(t.index);
      case 'again':s.result=null;s.display='probe';s.frame=143;return ui.refresh('scoredY');
      case 'probe':return ui.exclusive(async()=>{
        pause();s.probe=await runProbe(t,app.twins,s.q,app.history.persist);
        app.history.finish();arrive('probe');ui.say('Probe recorded on both twins. Choose a test position.');
      });
      case 'test':return ui.exclusive(async()=>{
        pause();s.result=await runTarget(t,s.probe,t.targets[s.j],s.rep,app.history.persist);
        app.history.finish();arrive('test');ui.say('Test recorded. Use the shared playhead to compare the paths.');
      });
      case 'record':return download('reshoot-twin-'+(t.index+1)+'.json',s.result.record);
      case 'send':return ui.send({...t.doc,title:'Twin '+(t.index+1)+' on A',targetY:t.targets[s.j]});
    }
  });
  root.addEventListener('click',click);
  $('layoutNo').onchange=ui.safe(ev=>changeLayout(ev.target.valueAsNumber-1));
  $('layoutNo').onkeydown=ev=>{if(ev.key==='Enter')ev.target.blur()};
  if($('probePolicy'))$('probePolicy').onchange=ev=>setProbe(t.options[ev.target.value]??(s.q===t.doc.startY?t.options.contrast:s.q),ev.target.value);
  if($('scoredY'))$('scoredY').oninput=ev=>{
    s.j=+ev.target.value;$('targetY').textContent='Y '+format(t.targets[s.j])+' mm';forecasts();repaint();
  };
  if($('repeatNo'))$('repeatNo').onchange=ev=>s.rep=+ev.target.value;
  $('pairSpeed').onchange=ev=>s.speed=Number(ev.target.value);
  scrub.oninput=ev=>seek(+ev.target.value);
  const keyboard=ev=>{
    if(ev.defaultPrevented||app.busy||$('sheet').open||ev.metaKey||ev.ctrlKey||ev.altKey||
      ev.target.closest('input,button,select,a,summary'))return;
    if(ev.key===' '){ev.preventDefault();play()}
    if(ev.key==='ArrowRight'||ev.key==='ArrowLeft'){ev.preventDefault();seek(s.frame+(ev.key==='ArrowRight'?1:-1))}
  };
  const visibility=()=>{if(document.hidden)pause()};
  const observer=new ResizeObserver(repaint);
  observer.observe($('twin0'));
  document.addEventListener('keydown',keyboard);document.addEventListener('visibilitychange',visibility);
  forecasts();repaint();
  if(s.autoplay){s.autoplay=false;play()}
  return ()=>{
    observing=false;pause();observer.disconnect();root.removeEventListener('click',click);
    document.removeEventListener('keydown',keyboard);document.removeEventListener('visibilitychange',visibility);
  };
}
