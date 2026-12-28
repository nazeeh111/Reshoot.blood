import {verifyBlockFile} from './proof.mjs';
import {installTransfer} from './transferview.mjs';
import {installChoice} from './choiceview.mjs';
import {installReader} from './readerview.mjs';
import {Laboratory} from './surface.mjs';
import {twinState,installTwins} from './labview.mjs';
import {readTwinLink,twinHash} from './link.mjs';
import {replayTwin} from './twins.mjs';
import {certify,verifyBound} from './certificate.mjs';
import {caseBrowser,replayCase} from './catalog.mjs';
import {minimum} from './minimum.mjs';
import {icon,mountIcons} from './icons.mjs';
import {Engine,rigs,labels,validate,mix,round,shaHex,faultText} from './core.mjs';
import {showcase} from './apparatus.mjs';
import {capture,verifyTake,verifyRecording,confirmEdit,searchEdit,samplesCSV} from './experiment.mjs';
import {drawCamera,drawTracks,timecode,rawFrame} from './viewer.mjs';
import {journal,download,clipPlayer} from './storage.mjs';
import {renderPage,dialogContent,commandList} from './panels.mjs';

mountIcons();
const $=id=>document.getElementById(id);
const els=Object.fromEntries(Array.from(document.querySelectorAll('[id]'),el=>[el.id,el]));
const each=(selector,fn)=>document.querySelectorAll(selector).forEach(fn);
const visibleText=(id,text)=>{if($(id).textContent!==text)$(id).textContent=text};
const htmlText=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const fixed=x=>x.toFixed(2);
const signed=x=>(x>=0?'+':'−')+fixed(Math.abs(x));
const pct=x=>x>.999?'›99.9%':(100*x).toFixed(1)+'%';
const randomInt=()=>crypto.getRandomValues(new Uint32Array(1))[0];
const asset=f=>window.reshootFiles?.[f]??f;
const bytes=async file=>{
  const response=await fetch(asset(file));
  if(!response.ok)throw Error('Could not load '+file);
  return response.arrayBuffer();
};
const parse=b=>JSON.parse(new TextDecoder().decode(b));
const app={
  view:'editor',panel:'edit',mode:'overlay',playing:false,loop:false,busy:false,zoom:false,ready:false,
  rig:rigs.A,site:showcase,visible:{actual:true,0:true,1:true},us:0,source:null,take:null,video:null,
  repeat:null,search:null,audit:null,history:journal(),past:[],future:[],demo:null,drag:false
};
const assets={};
const initialHash=location.hash;
function syncLocation(){
  if(!app.ready||!['http:','https:'].includes(location.protocol))return;
  const pair=app.twin?.t.index;
  const section=app.view==='transfer'?(app.transferState?.lens==='optical'?'#video-study':
      '#transfer'+(app.transferState?.rig==='C2'?'=C2':'')):
    app.view==='choice'?'#choice='+((app.choiceState?.i??0)+1)+(app.choiceState?.side===0?',1':''):
    app.view==='twins'&&app.twin?.result?twinHash(app.twin.result.record):
    app.view==='twins'?(pair===28||pair===undefined?'#lab':'#twin='+(pair+1)):
    app.view==='optics'&&app.optical&&!['local','source'].includes(app.optical.name)?'#clip='+app.optical.name:
    app.view==='editor'?(app.selectedCase?'#case='+app.selectedCase.id:''):'#'+app.view;
  if(location.hash!==section)history.replaceState(null,'',location.pathname+location.search+section);
}
function toFile(take){
  const {receipt,receiptHash}=take;
  return {receipt,receiptHash};
}
function packageTake(){
  const view=active();
  return {...toFile(view),...(view===app.take?{source:toFile(app.source)}:{})};
}
const active=()=>app.mode==='source'?app.source:(app.take??app.source);
const referenceVideo=()=>app.video??(app.source===app.sourceReel?app.cameraClip:null);
const pressed=(el,value)=>el.setAttribute('aria-pressed',String(value));
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let toastTimer,anim=0;
function notify(text,error=false){
  clearTimeout(toastTimer);
  $('toast').hidden=false;$('toast').toggleAttribute('data-error',error);
  visibleText('toast',text);toastTimer=setTimeout(()=>$('toast').hidden=true,error?8000:3900);
}
function report(err){notify(err.message??String(err),true)}
function say(text){visibleText('screenReader',text)}
function safe(fn){
  return (...args)=>{try{const result=fn(...args);if(result?.catch)result.catch(report)}catch(err){report(err)}};
}
function undoState(){
  $('undo').disabled=!app.past.length||app.busy;$('redo').disabled=!app.future.length||app.busy;
}
function lockUI(active){
  app.busy=active;
  for(const id of ['run','confirm','file','rigButton','demo','resetEdit','position','offset','minus','plus','handle'])$(id).disabled=active;
  $('labEntry').disabled=active;$('labTools').inert=active;
  $('branch').disabled=active;$('rail').inert=active;$('page').inert=active;
  undoState();
}
async function exclusive(work){
  if(app.busy)return;
  lockUI(true);$('sheet').close();pause();
  try{await work()}finally{lockUI(false);inspector()}
}
function currentSnapshot(){
  return {doc:{...app.d},bound:app.bound,audit:app.audit,selectedCase:app.selectedCase,rig:app.rig,site:app.site,source:app.source,take:app.take,repeat:app.repeat,search:app.search,us:app.us};
}
function remember(){
  app.past.push(currentSnapshot());if(app.past.length>48)app.past.shift();
  app.future=[];undoState();
}
function restore(from,to){
  if(!from.length||app.busy)return;
  pause();to.push(currentSnapshot());const v=from.pop();
  detachVideo();
  Object.assign(app,{bound:v.bound,detailRow:null,audit:v.audit,selectedCase:v.selectedCase,d:v.doc,rig:v.rig,source:v.source,take:v.take,site:v.site,repeat:v.repeat,search:v.search,us:v.us});
  updateForecast();mode('overlay');navigate('editor');undoState();
}
function updateForecast(){
  app.forecast=app.e.pair(app.d,app.rig,true);
  $('properties').scrollTop=0;
  app.n=app.forecast.plan.frames;
  $('scrub').max=app.n-1;
  visibleText('title',app.d.title);
  visibleText('rigName',app.rig.label);
  visibleText('end',timecode(app.d.durationMs*1000));
  visibleText('fps',app.d.fps+' fps');
  const sign=Math.sign(app.d.startY-app.d.chuteY);
  const bounds=[sign>0?app.d.chuteY+13:-58,sign>0?58:app.d.chuteY-13];
  // Restrict the on-frame manipulator to the reachable set for this
  // release deadline. Typed edits still go through the Blood compiler.
  const a=app.rig.axis;
  const mmPerStep=(a[1]-a[0])/Math.abs(a[3]-a[2]);
  const radius=(app.d.releaseMs-180-Math.ceil(a[7]))*a[6]/1000*mmPerStep;
  app.lo=Math.max(bounds[0],app.d.startY-radius);
  app.hi=Math.min(bounds[1],app.d.startY+radius);
  const range=$('offset');
  range.min=Math.ceil((app.lo-app.d.startY)*4)/4;
  range.max=Math.floor((app.hi-app.d.startY)*4)/4;
  $('position').min=app.lo;$('position').max=app.hi;
  range.value=app.d.targetY-app.d.startY;
  $('position').value=fixed(app.d.targetY);
  undoState();
}
function atFrame(i){return app.e.api.rs_pts(clampIndex(i),app.d.fps)}
function clampIndex(i){return Math.min(app.n-1,Math.max(0,Math.round(i)))}
function frameIndex(){return clampIndex(app.e.api.rs_frame(app.us,app.d.fps))}
function paint(){
  if(!app.ready||app.view!=='editor')return;
  const ref=referenceVideo();
  app.ref=ref;
  if(ref&&app.mode!=='overlay'&&!ref.seeking){
    // Place the seek inside the intended frame, away from the decode edge.
    const target=(frameIndex()+.25)/app.d.fps;
    if(Math.abs(ref.currentTime-target)>.35/app.d.fps)ref.currentTime=target;
  }
  drawCamera(app,assets,els);
  const n=frameIndex(),t=timecode(app.us);
  visibleText('current',t);
  visibleText('frameNo','Frame '+String(n+1).padStart(3,'0')+' / '+app.n);
  $('scrub').value=n;
  $('scrub').setAttribute('aria-valuetext','Frame '+(n+1)+' of '+app.n+', '+t);
  $('playhead').style.left=(100*n/(app.n-1))+'%';
  const viewing=app.mode==='source'?app.source:active();
  const result=!!app.take&&app.mode!=='source';
  const gate=app.us>=viewing.receipt.values.gate*1000&&viewing.receipt.values.choice;
  const input=!!app.video&&app.mode==='source';
  const label=input?'Local reference':result?'Rerun':app.mode==='source'?(ref?'Recorded clip':'Source'):'Source + edit';
  visibleText('shotTag',app.mode==='split'?'':label+(input?'':' · '+(gate?'Gate '+labels[gate]:'Simulated')));
  if(app.panel==='signals')liveReadout();
  if(app.take&&app.mode!=='source'){
    const complete=app.us>=app.take.receipt.values.gate*1000;
    if(app.revealed!==complete){app.revealed=complete;inspector()}
  }
}
function render(){
  if(!app.ready)return;
  syncLocation();inspector();paint();
  if(app.view==='editor')drawTracks(app,assets,$('tracks'));
  else pages();
}
function seekUs(us,exact=false){
  const t=Math.max(0,Math.min(app.d.durationMs*1000-1,Math.round(us)));
  app.us=exact?t:atFrame(app.e.api.rs_frame(t,app.d.fps));
  paint();
}
function step(i){pause();seekUs(atFrame(frameIndex()+i))}
function mode(key){
  app.mode=key;
  each('[data-mode]',b=>pressed(b,b.dataset.mode===key));
  each('[data-layer]',b=>b.disabled=key==='source');
  visibleText('actualKey',app.take&&key!=='source'?'Rerun':'Source');
  if(app.ready){inspector();drawTracks(app,assets,$('tracks'))}
  paint();
}
function panel(key){
  app.panel=key;$('properties').hidden=key!=='edit';$('signals').hidden=key==='edit';
  each('[data-panel]',b=>pressed(b,b.dataset.panel===key));inspector();
}
function pause(){
  cancelAnimationFrame(anim);app.playing=false;
  $('play').innerHTML=icon('play');$('play').setAttribute('aria-label','Play');
}
function play(force=false){
  if(app.playing&&!force){pause();paint();return}
  pause();
  if(frameIndex()>=app.n-1)app.us=0;
  app.playing=true;$('play').innerHTML=icon('pause');$('play').setAttribute('aria-label','Pause');
  let last=performance.now(),position=app.us;
  function tick(now){
    if(!app.playing)return;
    position+=Math.max(0,now-last)*1000*Number($('rate').value);last=now;
    if(position>=app.d.durationMs*1000){
      if(app.loop)position=0;
      else{
        pause();seekUs(atFrame(app.n-1));
        if(app.take&&app.mode!=='source')say('Rerun complete. Recorded gate '+labels[app.take.receipt.readout.gate]);
        return;
      }
    }
    const next=app.e.api.rs_frame(Math.floor(position),app.d.fps);
    if(next!==frameIndex())seekUs(position);
    anim=requestAnimationFrame(tick);
  }
  anim=requestAnimationFrame(tick);
}
function setTarget(value,save=true){
  if(app.busy)return;
  const d={...app.d,targetY:round(value),cursorUs:app.us};
  if(d.targetY===app.d.targetY)return;
  app.e.compile(d,app.rig);
  pause();if(save)remember();
  app.d=d;app.take=null;app.repeat=null;app.search=null;app.selectedCase=null;
  updateForecast();if(app.mode==='source')mode('overlay');render();
}
function increment(n){
  const dy=round(app.d.targetY+n*.25);
  if(dy>=app.lo&&dy<=app.hi)setTarget(dy);
}
function editPosition(value){
  try{if(!Number.isFinite(value))throw Error('Enter a valid millimeter position');setTarget(value)}
  catch(err){report(err)}finally{$('position').value=fixed(app.d.targetY)}
}
function metrics(rows){
  return '<dl class="metrics">'+rows.map(([k,v])=>'<div><dt>'+htmlText(k)+'</dt><dd>'+htmlText(v)+'</dd></div>').join('')+'</dl>';
}
function liveReadout(){
  const x=$('liveX'),y=$('liveY');if(!x||!y)return;
  const k=Math.round(app.us/1000)*2,trace=active().trace;
  x.textContent=fixed(trace[k])+' mm';y.textContent=fixed(trace[k+1])+' mm';
}
function inspector(){
  if(!app.ready)return;
  const {d,forecast:f}=app,take=app.mode==='source'?null:app.take,plan=f.plan;
  visibleText('editState',take?'Locked':app.mode==='source'?'Source':'Draft');
  $('caseInfo').hidden=!app.selectedCase;
  $('branch').hidden=!take||!take.receipt.control.ok||!app.revealed||!!app.demo;
  if(app.selectedCase)visibleText('caseInfo','Pair '+app.selectedCase.pair+' · '+app.selectedCase.forward+'/20 flips');
  visibleText('delta',signed(d.targetY-d.startY));
  visibleText('was','From '+fixed(d.startY)+' mm');
  visibleText('actualKey',take&&app.mode!=='source'?'Rerun':'Source');
  $('minus').disabled=app.busy||d.targetY-.25<app.lo;
  $('plus').disabled=app.busy||d.targetY+.25>app.hi;
  $('confirm').disabled=app.busy||!f.eligible||d.startY===d.targetY;
  $('confirm').title=f.eligible?'20 fresh randomized source and edit pairs':'Both models must confidently predict no change';
  $('resetEdit').disabled=app.busy||d.startY===d.targetY;
  $('predictions').innerHTML=f.models.map(({name,base,edit,same},i)=>{
    const p=base.choice===edit.choice?same:Math.abs(base.pA-edit.pA);
    const desc=base.choice===edit.choice?'Unchanged gate':'Changed gate';
    return '<div class="prediction" title="'+desc+' probability lower bound"><div class="model"><b class="line '+(i?'transfer':'impulse')+'"></b>'+name+'</div><span class="mono">'+labels[base.choice]+' → '+labels[edit.choice]+'</span><span class="nums">'+pct(p).replace('›','&gt;')+'</span></div>';
  }).join('');
  const baseGate=app.source.receipt.readout.gate;
  const agreement=baseGate===f.predicted?'Both predict gate '+labels[f.predicted]+' will hold':
    'Both call '+labels[f.predicted]+' twice · source recorded '+labels[baseGate];
  visibleText('agreement',f.eligible?agreement:'Below the joint 90% threshold');
  if(take){
    const r=take.receipt.readout,hit=take.receipt.control.ok;
    const reveal=app.revealed??true;
    visibleText('planTitle',!hit?'Stopped':reveal?'Recorded result':'Capturing');
    if(hit&&reveal){
      const failure=f.eligible&&r.gate!==f.predicted;
      const missText=baseGate===r.gate?'No flip · both missed':'Both predictions missed';
      $('plan').innerHTML='<div class="result"><strong>'+labels[r.gate]+'</strong><span>'+(failure?missText:f.models.filter(m=>m.edit.choice===r.gate).length+' of 2 models matched')+'</span></div>'+
        metrics([['Beam time',r.arrival+' ms'],['Prediction lock',take.receipt.id.slice(0,10)]]);
    }else $('plan').innerHTML=hit?'<p class="subtle">Waiting for the exit beam</p>':'<p class="bad">'+faultText[take.receipt.control.fault]+'</p>';
  }else{
    visibleText('planTitle','Motion plan');
    $('plan').innerHTML=metrics([['Carriage',String(plan.targetSteps-plan.startSteps)+' steps'],['Settled by',plan.settledMs+' ms'],['Release',plan.releaseMs+' ms']]);
  }
  $('confirm').innerHTML=icon('repeat')+(app.repeat?app.repeat.forward+'/20 flips · View results':'Test 20 pairs');
  if(app.panel==='signals'){
    const t=active(),v=t.receipt.values;
    $('signals').innerHTML='<div class="group"><h2>'+(t===take?'Rerun':'Source')+' · simulated</h2><div class="metrics"><div>Marble X<span id="liveX" class="mono"></span></div><div>Marble Y<span id="liveY" class="mono"></span></div></div>'+
      metrics([['Post Y',fixed(v.post)+' mm'],['Approach Y',fixed(v.approach)+' mm'],['Exit Y',v.choice?fixed(v.y)+' mm':'—']])+
      '<button class="plain" data-action="view" data-value="optics">'+icon('target')+'Check camera footage</button></div><div class="group"><h2>Sensor events</h2><p class="note">Corrected video times</p>'+eventList()+'</div>';
    liveReadout();
  }
}
function eventList(){
  return '<ol>'+active().receipt.clock.events.map(ev=>'<li><button class="option" data-action="seek" data-value="'+ev.relativeUs+'">'+
    '<span>'+htmlText(({A:'Gate A',B:'Gate B',entry:'Entry beam',move:'Move carriage',record:'Record',release:'Release',flash:'Sync flash',approach:'Approach',contact:'Contact',stop:'Stop',close:'Request closure',halt:'Halt'})[ev.type]??ev.type)+'</span><time>'+timecode(ev.relativeUs)+'</time></button></li>').join('')+'</ol>';
}
function navigate(view){
  if(!app.ready)return;
  pause();$('sheet').close();
  const prev=app.view;app.view=view;
  unmount();
  const isTwin=view==='twins',pageOnly=['twins','bound','study','original','optics','choice','transfer'].includes(view);
  $('mast').classList.toggle('lab-mast',pageOnly);
  $('labTools').hidden=!pageOnly;
  $('labTools').querySelector('.sim').textContent=isTwin||view==='choice'?'Simulated C2':view==='optics'?'Video analysis':'Simulation';
  $('page').classList.toggle('lab-screen',isTwin||view==='optics'||view==='choice');
  const home=view==='choice'?'twins':view==='bound'?'discover':view==='original'||view==='transfer'?'study':view;
  visibleText('title',pageOnly?({twins:'Twin lab',bound:'Repeatability',study:'Twin study',original:'Original study',optics:'Camera check',choice:'Probe choice',transfer:'Transfer tests'})[view]:app.d.title);
  document.querySelector('.skip').href=view==='editor'?'#editor':'#page';
  each('[data-view]',b=>{if(b.dataset.view===home)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});
  $('editor').hidden=view!=='editor';$('page').hidden=view==='editor';
  if(prev!==view){
    $('page').scrollTop=0;
    if(window.innerWidth<=900)window.scrollTo(0,0);
    (view==='editor'?$('editor'):$('page')).focus({preventScroll:true});
  }
  render();
}
let disposePage=null;
function unmount(){
  if(disposePage)disposePage();
  disposePage=null;
}
function refresh(focusId){
  syncLocation();pages();
  if(focusId)requestAnimationFrame(()=>$(focusId)?.focus({preventScroll:true}));
}
function pages(){
  unmount();
  if(app.view==='transfer'){
    disposePage=installTransfer($('page'),app,{say,refresh});
    return;
  }
  if(app.view==='choice'){
    disposePage=installChoice($('page'),app,{assets,safe,say,sync:syncLocation});
    return;
  }
  if(app.view==='optics'){
    disposePage=installReader($('page'),app,{bytes,report,refresh,safe,say,draft:acceptOpticalDraft});
    return;
  }
  if(app.view==='twins'){
    disposePage=installTwins($('page'),app,{assets,notify,say,safe,exclusive,refresh,reduced,
      send:doc=>exclusive(async()=>{await loadDoc(doc,rigs.A,showcase);notify('Geometry copied to A. Its simulated surface is different.');})});
    return;
  }
  $('page').innerHTML=renderPage(app,htmlText,metrics);
  if(app.view==='setup')bindSettings();
  if(app.view==='bound')$('boundBudget').onchange=ev=>app.boundBudget=Number(ev.target.value);
}
async function auditProbability(){
  return exclusive(async()=>{
    const progress=async({index,total,releases})=>{
      const node=$('boundProgress');
      if(node)node.textContent='Setting '+(index+1)+' of '+total+' · '+releases+' simulated releases';
      await new Promise(resolve=>setTimeout(resolve,0));
    };
    app.bound=await certify(app.e,app.lab,{doc:app.d,site:app.site,namespace:randomInt(),hashes:app.labHashes,
      budget:app.boundBudget??4800},app.history.persist,progress);
    app.history.finish();app.detailRow=null;refresh();
    const r=app.bound;
    say('Audit finished after '+r.releases+' releases. '+(r.lower?'Lower endpoint '+r.lower+' millimeters. ':'No reliable edit found. ')+(r.upper?'Upper endpoint '+r.upper+' millimeters.':''));
  });
}
function selectStudy(key,value){
  app[key]=value;refresh();
  const name=key==='cross'?'cross':key==='profile'?'dataset':'row';
  document.querySelector('[data-action="'+name+'"][aria-pressed="true"]')?.focus({preventScroll:true});
}
function openCamera(name){
  if(!app.opticalData.entries.some(x=>x.name===name))throw Error('Unknown camera take');
  app.optical??={readings:{},local:null};
  Object.assign(app.optical,{name,frame:86});
  navigate('optics');
}
function acceptOpticalDraft(estimate,file){
  return exclusive(async()=>{
    const v=await clipPlayer(file);
    try{await loadDoc(estimate.doc,rigs.A,estimate.site)}
    catch(err){URL.revokeObjectURL(v.src);throw err}
    app.video=v;
    v.addEventListener('seeked',()=>{if(app.video===v)paint()});
    mode('split');
    notify('Estimated setup on A. The left clip is a reference. Reruns are simulated.');
  });
}
async function verifyLinkedTake(hash){
  return exclusive(async()=>{
    const replay=await readTwinLink(app.e,app.lab,app.twins,hash);
    app.twin=twinState(app,replay.t.index,replay);
    navigate('twins');
    notify('Replay verified. Both forecasts and simulated exits match.');
  });
}
function routeLab(hash) {
  if(['#video-study','#transfer','#transfer=C2'].includes(hash)){
    app.transferState={lens:hash==='#video-study'?'optical':'transfer',rig:hash==='#transfer=C2'?'C2':'B',mode:'matched'};
    navigate('transfer');return true;
  }
  if(hash==='#choice'||hash.startsWith('#choice=')){
    const [number,side]=hash.slice(8).split(',').map(Number);
    const i=Number.isInteger(number)&&number>0&&number<=100?number-1:0;
    app.choiceState={i,side:side===1?0:1,stage:2,frame:99};navigate('choice');return true;
  }
  if(hash==='#optics'||hash.startsWith('#clip=')){
    const ref=hash==='#optics'?'source':hash.slice(6);
    openCamera(app.opticalData.entries.some(x=>x.name===ref)?ref:'source');return true;
  }
  if(hash==='#lab'||hash.startsWith('#twin=')){
    const number=hash==='#lab'?29:Number(hash.slice(6));
    const index=Number.isInteger(number)&&number>0&&number<=app.twins.count?number-1:28;
    app.twin=twinState(app,index);navigate('twins');return true;
  }
  if(['#bound','#study','#original','#discover','#setup','#trials'].includes(hash)){
    navigate(hash.slice(1));return true;
  }
  return false;
}
function detachVideo(){
  if(app.video){URL.revokeObjectURL(app.video.src);app.video.removeAttribute('src');app.video=null}
}
async function loadDoc(doc,rig=app.rig,site=app.site,{take=null,save=true,sourceOverride=null,selectedCase=null}={}){
  validate(doc);
  const d={...doc};app.e.pair(d,rig);
  const sourceDoc={...d,targetY:d.startY};
  const useReel=rig.id==='A'&&site.bank===showcase.bank&&site.kick===showcase.kick&&
    ['postX','startY','chuteY','splitY','acceleration','releaseMs','fps','durationMs'].every(k=>d[k]===app.reel.doc[k]);
  const source=sourceOverride??(useReel?app.sourceReel:await capture(app.e,sourceDoc,rig,site,
    mix('source',rig.id,site.bank,site.kick,d.startY,d.chuteY,d.postX,d.acceleration),app.hashes,app.history.persist,true));
  if(!useReel&&!sourceOverride)app.history.finish();
  if(save&&app.ready)remember();
  detachVideo();
  Object.assign(app,{d,rig,site,source,take,selectedCase,us:take?app.e.api.rs_pts(take.receipt.frozen.plan.frames-1,d.fps):doc.cursorUs,audit:null,search:null,repeat:null,revealed:true,bound:null,detailRow:null});
  updateForecast();mode('overlay');navigate('editor');panel('edit');
}
function bindSettings(){
  const form=$('geometry');
  if(!form)return;
  form.onsubmit=safe(async event=>{
    event.preventDefault();
    const fd=new FormData(form),d={...app.d};
    for(const k of ['postX','chuteY','splitY','acceleration','startY','targetY','fps','releaseMs','durationMs'])d[k]=Number(fd.get(k));
    d.cursorUs=Math.min(d.cursorUs,d.durationMs*1000-1);
    d.title=String(fd.get('title')).trim();
    const site={bank:Number(fd.get('bank')),kick:Number(fd.get('kick'))};
    if(Math.abs(site.bank)>40||Math.abs(site.kick)>8)throw Error('Unsupported transverse motion');
    await exclusive(()=>loadDoc(d,rigs[fd.get('rig')],site));
  });
}

async function acquireEdit(){
  return exclusive(async()=>{
    const d={...app.d};
    const entry=await capture(app.e,d,app.rig,app.site,randomInt(),app.hashes,app.history.persist,true);
    app.history.finish({...toFile(entry),source:toFile(app.source)});
    remember();app.selectedCase=null;app.take=entry;app.revealed=false;app.us=0;
    navigate('editor');mode('overlay');panel('edit');
    if(!entry.receipt.control.ok){notify('Stopped. '+faultText[entry.receipt.control.fault],true);return}
    notify(app.history.warning||'Predictions locked · '+entry.receipt.id.slice(0,10));
    if(reduced.matches){seekUs(atFrame(app.n-1));say('Result gate '+labels[entry.receipt.readout.gate])}
    else play(true);
  });
}

async function confirm(){
  if(app.repeat)return openSheet('repeat');
  return exclusive(async()=>{
    const task=confirmEdit(app.e,app.d,app.rig,app.site,'studio/'+randomInt(),app.hashes,app.history.persist,undefined,true);
    app.repeat=await task;app.history.finish();openSheet('repeat');
  });
}
async function discover(){
  return exclusive(async()=>{
    const result=await searchEdit(app.e,app.d,app.rig,app.site,'studio/'+randomInt(),app.hashes,app.history.persist,true);
    app.history.finish();
    if(result.candidate!==undefined){
      remember();app.selectedCase=null;app.d={...app.d,targetY:result.candidate};app.take=null;app.repeat=null;updateForecast();
    }
    app.search=result;navigate('discover');
    say(result.reject||'Candidate at '+fixed(result.candidate)+' millimeters. Ready for confirmation.');
  });
}
async function auditMinimum(){
  return exclusive(async()=>{
    const progress=async(done,n,bill)=>{
      const node=$('progressAudit');
      if(node)node.textContent=done+' of '+n+' eligible settings checked · '+bill+' simulated releases';
      await new Promise(resolve=>setTimeout(resolve,0));
    };
    app.audit=await minimum(app.e,app.d,app.site,'studio/grid/'+randomInt(),app.hashes,app.history.persist,progress);
    app.history.finish();
    navigate('discover');
    const section=$('auditSummary');
    if(section){
      section.focus({preventScroll:true});
      section.scrollIntoView({block:'nearest'});
    }
    say(app.audit.confirmed?'Found a shared passing edit at '+signed(app.audit.fresh.delta)+' millimeters':'No shared edit passed the audit');
  });
}
function useMinimum(){
  if(!app.audit?.confirmed)return;
  const result=app.audit;
  remember();
  app.d={...app.d,targetY:result.fresh.targetY};app.take=null;app.repeat=null;app.search=null;app.selectedCase=null;
  updateForecast();mode('overlay');navigate('editor');panel('edit');seekUs(app.d.cursorUs,true);
}
async function importJSON(file){
  if(!file)return;
  if(file.size>8000000)throw Error('Choose a Reshoot document under eight megabytes');
  let obj;try{obj=JSON.parse(await file.text())}catch{throw Error('This file is not valid JSON')}
  if(obj?.format==='reshoot-choice-block/1'){
    const i=await verifyBlockFile(app,obj);
    app.choiceState={i,side:1,stage:2,frame:99};navigate('choice');
    notify('Verified 24 releases and all four forecasts in block '+(i+1));return;
  }
  if(obj?.format==='reshoot-twin-record/1'){
    const restored=await replayTwin(app.e,app.lab,app.twins,obj);
    app.twin=twinState(app,restored.t.index,restored);
    navigate('twins');notify('Both twins and prediction locks verified');return;
  }
  if(obj?.frozen?.format==='reshoot-bound/1'){
    app.bound=await verifyBound(app.e,app.lab,obj,app.labHashes);
    app.detailRow=null;navigate('bound');notify('Verified every randomized pair');return;
  }
  if(obj?.receipt)return restoreTake(obj);
  await loadDoc(obj);notify('Experiment loaded on '+app.rig.label);
}
async function branch(){
  if(!app.take?.receipt.control.ok)return;
  const shot=app.take;
  const d={...app.d,startY:app.d.targetY,cursorUs:app.us};
  await loadDoc(d,app.rig,app.site,{sourceOverride:shot});
  notify('Rerun is now the source. Move the post to create a new edit.');
}
async function restoreTake(obj){
  const {take,source:sourceOverride}=await verifyRecording(app.e,obj,app.hashes);
  const {doc,rig,site}=take.receipt.frozen;
  await loadDoc(doc,rigs[rig],site,{take,sourceOverride});
  notify('Replayed and verified · '+take.receipt.id.slice(0,10));
}
function catalogPanel(filter=-1,start=0){
  pause();
  app.filter=filter;
  visibleText('sheetTitle',app.cases.entries.length+' confirmed failures');
  $('sheetBody').innerHTML=caseBrowser(app.cases,filter,start);
  if(!$('sheet').open)$('sheet').showModal();
  $('sheet').scrollTop=0;
  $('sheetBody').querySelector('[data-filter="'+filter+'"]')?.focus({preventScroll:true});
}
async function loadCase(id){
  const row=app.cases.entries.find(c=>c.id===id);
  if(!row)throw Error('This layout is absent from the published study.');
  const {source,take}=await replayCase(app.e,row,app.hashes);
  await loadDoc(row.doc,rigs.A,row.site,{take,sourceOverride:source,selectedCase:row});
  app.us=atFrame(Math.floor((take.receipt.values.gate+60)*row.doc.fps/1000));
  mode('overlay');
  notify('Verified pair '+row.pair+' · '+row.forward+' of 20 flipped');
}
function openSheet(key){
  pause();
  const [title,body]=dialogContent(key,app,htmlText,metrics,eventList());
  visibleText('sheetTitle',title);$('sheetBody').innerHTML=body;
  if(!$('sheet').open)$('sheet').showModal();
  $('sheet').scrollTop=0;
  if(key==='commands'){
    $('find').focus();
    $('find').oninput=()=>{$('commandList').innerHTML=commandList($('find').value)};
    $('find').onkeydown=ev=>{if(ev.key==='Enter')$('commandList').querySelector('button')?.click()};
  }
}
function setDemoUI(on){
  for(const sel of ['.transport','.tracks','.inspector','.legend','#handle','.monitor-head .modes','.zoom','#export','.history']){
    document.querySelector(sel).inert=on;
  }
  if(on)$('demo').focus();
}
function closeDemo(){
  if(!app.demo)return;
  cancelAnimationFrame(anim);app.demo=null;$('demoCaption').hidden=true;
  $('demo').innerHTML=icon('film')+'<span>Play demo</span>';$('demo').setAttribute('aria-label','Play demo');
  setDemoUI(false);$('editor').classList.remove('presenting');$('handle').disabled=false;lockUI(false);pause();render();
}
async function demo(){
  if(app.demo){closeDemo();return}
  if(app.busy)return;
  pause();$('sheet').close();lockUI(true);
  let rerun;
  try{
    await loadDoc(app.reel.doc,rigs.A,showcase);
    rerun=await verifyTake(app.e,app.reel.shots.rerun,app.hashes);
  }catch(err){lockUI(false);throw err}
  app.demo={};lockUI(true);$('demo').disabled=false;
  $('demo').innerHTML=icon('close')+'<span>Stop demo</span>';$('demo').setAttribute('aria-label','Stop demo');
  setDemoUI(true);$('editor').classList.add('presenting');$('demoCaption').hidden=false;
  const started=performance.now();
  let previous=-1;
  function run(now){
    if(!app.demo)return;
    const t=now-started;
    const step=t<3100?0:t<5800?1:t<9300?2:t<14500?3:4;
    if(step!==previous){
      previous=step;
      if(step===0)mode('source');
      if(step===1){mode('overlay');app.us=app.d.cursorUs}
      if(step===3){app.take=rerun;app.us=0;app.revealed=false;render()}
      if(step===4){app.us=atFrame(app.n-1);app.revealed=true;inspector()}
      const captions=['Original roll · Watch the marble reach A',
        'Pause before contact · Move the deflector +1.25 mm',
        'Both models predict A · Lock '+rerun.receipt.id.slice(0,10),
        'Recorded simulation · Rerun the edited release',
        'Gate B · 20 of 20 fresh pairs flipped on rig A'];
      visibleText('demoCaption',captions[step]);say(captions[step]);
    }
    if(step===0)seekUs(Math.min(2399000,t*900));
    else if(step===3)seekUs((t-9300)*500);
    else paint();
    if(t>18500){closeDemo();openSheet('evidence');return}
    anim=requestAnimationFrame(run);
  }
  anim=requestAnimationFrame(run);
}

function focus(){
  const on=$('editor').classList.toggle('focused');pressed($('focus'),on);render();
}
function magnify(){app.zoom=!app.zoom;pressed($('magnify'),app.zoom);paint()}
function toggleLoop(){app.loop=!app.loop;pressed($('loop'),app.loop)}
function dispatch(action,value){
  if(!app.ready||app.demo||app.busy)return;
  $('sheet').close();
  switch(action){
    case 'certify':return auditProbability();
    case 'row':return selectStudy('detailRow',+value);
    case 'dataset':return selectStudy('profile',value);
    case 'cross':return selectStudy('cross',value);
    case 'frontier-json':return download('reshoot.research.json',app.frontier);
    case 'bound-json':return download('reshoot.certificate.json',JSON.stringify(app.bound??app.exampleBound));
    case 'bound-example':app.bound=null;app.detailRow=null;return refresh();
    case 'apply-bound':{
      const b=app.bound??app.exampleBound;
      return exclusive(()=>loadDoc({...b.frozen.doc,targetY:b.frozen.candidates.find(c=>c.delta===b.accepted).target},app.rig,b.frozen.site));
    }
    case 'minimum':return auditMinimum();
    case 'minimum-json':return download('reshoot.minimum.json',app.audit);
    case 'apply-minimum':return useMinimum();
    case 'case':return exclusive(()=>loadCase(value));
    case 'catalog':return catalogPanel();
    case 'transfer':return routeLab(value==='#video-study'?value:'#transfer');
    case 'camera-clip':return openCamera(value);
    case 'view':return navigate(value);
    case 'sheet':return openSheet(value);
    case 'run':return acquireEdit();
    case 'demo':return demo();
    case 'repeat':return confirm();
    case 'retest':app.repeat=null;return confirm();
    case 'discover':return discover();
    case 'reset':return setTarget(app.d.startY);
    case 'edit':navigate('editor');return panel('edit');
    case 'seek':navigate('editor');return seekUs(Number(value));
    case 'source':navigate('editor');mode('source');return seekUs(0);
    case 'rig':return exclusive(()=>loadDoc(app.d,rigs[value],app.site));
    case 'example':return exclusive(()=>loadDoc(app.reel[value],app.rig,showcase));
    case 'restore':return exclusive(()=>restoreTake(value==='example'?app.reel.shots.rerun:app.history.takes[Number(value)]));
    case 'import':$('openFile').value='';$('openFile').click();return;
    case 'attach':$('videoFile').value='';$('videoFile').click();return;
    case 'detach':detachVideo();return render();
    case 'experiment':return download('reshoot.experiment.json',app.d);
    case 'take':return download('reshoot.take.json',packageTake());
    case 'csv':return download('reshoot.samples.csv',samplesCSV(app.e,active()),'text/csv');
    case 'plan':return download('reshoot.plan.json',{rig:app.rig,doc:app.d,plan:app.forecast.plan});
    case 'repeat-json':return download('reshoot.confirmation.json',app.repeat);
    case 'search-json':return download('reshoot.search.json',app.search);
    case 'metrics':return download('reshoot.study.json',app.study);
    case 'frame':return $('camera').toBlob(blob=>blob&&download('reshoot-overlay.png',blob),'image/png');
    case 'lock':return download('reshoot.pending.json',app.history.pending);
    case 'movie':return saveMovie();
  }
}

async function saveMovie(){
  if(!window.MediaRecorder||!HTMLCanvasElement.prototype.captureStream)throw Error('This browser cannot record video. Export the take and use the offline renderer.');
  if(document.hidden)throw Error('Keep this tab visible during recording.');
  await exclusive(async()=>{
    const clip=active(),{doc}=clip.receipt.frozen;
    const canvas=document.createElement('canvas');
    canvas.width=1578;canvas.height=816;
    const ctx=canvas.getContext('2d');ctx.scale(3,3);
    const fps=Math.min(60,doc.fps);
    const mime=['video/webm;codecs=vp9','video/webm;codecs=vp8','video/mp4'].find(t=>MediaRecorder.isTypeSupported(t));
    if(!mime)throw Error('This browser has no supported local video encoder.');
    const stream=canvas.captureStream(fps);
    const parts=[],rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:7500000});
    try{
      rec.ondataavailable=event=>{if(event.data.size)parts.push(event.data)};
      const ready=new Promise((resolve,reject)=>{rec.onstop=resolve;rec.onerror=()=>reject(Error('Encoder failed'))});
      rawFrame(ctx,assets,clip,0);
      rec.start();
      const t0=performance.now();
      notify('Recording the simulated camera…');
      await new Promise(resolve=>{
        const update=t=>{
          rawFrame(ctx,assets,clip,Math.min(doc.durationMs,Math.max(0,t-t0)));
          if(t-t0>=doc.durationMs)return resolve();
          requestAnimationFrame(update);
        };
        requestAnimationFrame(update);
      });
      rec.stop();await ready;
      if(!parts.length)throw Error('Recording was empty');
      download('reshoot-simulation.'+(mime.startsWith('video/webm')?'webm':'mp4'),new Blob(parts,{type:mime}));
      notify('Video exported. Use the CSV for exact timing.');
    }finally{
      stream.getTracks().forEach(t=>t.stop());
    }
  });
}

function setupControls(){
  const mapping={
    run:acquireEdit,branch:()=>exclusive(branch),confirm,undo:()=>restore(app.past,app.future),redo:()=>restore(app.future,app.past),
    play:()=>play(),home:()=>{pause();seekUs(0)},next:()=>step(1),previous:()=>step(-1),
    snap:()=>{pause();seekUs(app.d.cursorUs,true)},loop:toggleLoop,demo,magnify,focus,resetEdit:()=>setTarget(app.d.startY),
    plus:()=>increment(1),minus:()=>increment(-1),dismiss:()=>$('sheet').close()
  };
  for(const [id,fn] of Object.entries(mapping))$(id).onclick=safe(fn);
  for(const [id,key] of Object.entries({export:'export',commands:'commands',help:'help',file:'file',rigButton:'rig',
    details:'commandsPlan',trackMenu:'events',aboutModels:'models'}))$(id).onclick=safe(()=>openSheet(key));
  each('[data-view]',b=>b.onclick=safe(()=>navigate(b.dataset.view)));
  each('[data-mode]',b=>b.onclick=safe(()=>mode(b.dataset.mode)));
  each('[data-panel]',b=>b.onclick=safe(()=>panel(b.dataset.panel)));
  each('[data-layer]',b=>b.onclick=()=>{
    const k=b.dataset.layer;app.visible[k]=!app.visible[k];pressed(b,app.visible[k]);paint();
  });
  $('sheet').onclick=ev=>{if(ev.target===$('sheet')){
    const b=ev.target.getBoundingClientRect();
    if(ev.clientX<b.left||ev.clientX>b.right||ev.clientY<b.top||ev.clientY>b.bottom)ev.target.close();
  }};
  document.addEventListener('click',safe(event=>{
    const filter=event.target.closest('[data-filter]'),page=event.target.closest('[data-page]');
    if(filter)return catalogPanel(Number(filter.dataset.filter));
    if(page&&!page.disabled)return catalogPanel(app.filter,Number(page.dataset.page));
    const b=event.target.closest('[data-action]');if(!b||b.disabled)return;
    return dispatch(b.dataset.action,b.dataset.value);
  }));
  $('openFile').onchange=safe(()=>{const file=$('openFile').files[0];if(file)return exclusive(()=>importJSON(file))});
  $('videoFile').onchange=safe(async()=>{
    const file=$('videoFile').files[0];if(!file)return;
    const video=await clipPlayer(file);
    if(!Number.isFinite(video.duration)||video.duration*1000<app.d.durationMs-1000/app.d.fps){
      URL.revokeObjectURL(video.src);throw Error('Recording must cover the full take.');
    }
    detachVideo();app.video=video;
    video.addEventListener('seeked',()=>{if(app.video===video)paint()});
    navigate('editor');mode('split');
    notify('Local video attached as reference. Measurements remain simulated.');
  });
  $('position').onchange=()=>editPosition($('position').valueAsNumber);
  $('position').onkeydown=ev=>{if(ev.key==='Enter')ev.target.blur()};
  let draggingSlider=false;
  $('offset').onpointerdown=()=>{draggingSlider=true;remember()};
  for(const type of ['pointerup','pointercancel','lostpointercapture'])$('offset').addEventListener(type,()=>draggingSlider=false);
  $('offset').oninput=safe(ev=>setTarget(app.d.startY+Number(ev.target.value),!draggingSlider));
  let drag=null;
  const handle=$('handle');
  handle.onpointerdown=ev=>{
    if(app.busy||ev.button!==0)return;
    ev.preventDefault();pause();handle.setPointerCapture(ev.pointerId);
    drag={id:ev.pointerId,start:ev.clientY,base:app.mode==='source'?app.d.startY:app.d.targetY,scale:app.scale,saved:false};
  };
  handle.onpointermove=safe(ev=>{
    if(!drag||drag.id!==ev.pointerId)return;
    const dist=(ev.clientY-drag.start)/(.92050485345*drag.scale);
    const target=drag.base+Math.round(dist*(ev.shiftKey?.2:1)*4)/4;
    const mm=Math.min(Math.floor(app.hi*4)/4,Math.max(Math.ceil(app.lo*4)/4,target));
    if((mm!==drag.base||drag.saved)&&mm!==app.d.targetY){setTarget(mm,!drag.saved);drag.saved=true}
  });
  handle.onlostpointercapture=()=>drag=null;
  handle.onkeydown=ev=>{
    if(['ArrowUp','ArrowDown','ArrowRight','ArrowLeft'].includes(ev.key)){
      ev.preventDefault();ev.stopPropagation();increment(['ArrowDown','ArrowRight'].includes(ev.key)?1:-1);
    }
  };
  const scrub=$('scrub');
  scrub.oninput=()=>{pause();seekUs(atFrame(Number(scrub.value)))};
  scrub.onpointermove=ev=>{
    const {left,width}=scrub.getBoundingClientRect(),at=Math.max(0,Math.min(1,(ev.clientX-left)/width));
    const hover=$('hoverTime');
    hover.hidden=false;hover.style.left=Math.max(40,Math.min(width-40,at*width))+'px';
    hover.textContent=timecode(atFrame(at*(app.n-1)));
  };
  scrub.onpointerleave=()=>{$('hoverTime').hidden=true};
  document.addEventListener('keydown',safe(ev=>{
    if(app.demo){if(ev.key==='Escape'){ev.preventDefault();closeDemo()}return}
    if($('sheet').open||app.busy)return;
    const key=ev.key.toLowerCase(),mod=ev.metaKey||ev.ctrlKey;
    if(mod&&key==='k'){ev.preventDefault();openSheet('commands');return}
    if(ev.target.closest('input,textarea,select,[contenteditable]'))return;
    if(mod&&key==='z'){ev.preventDefault();(ev.shiftKey?mapping.redo:mapping.undo)();return}
    if(mod||ev.altKey)return;
    if(key==='?'){ev.preventDefault();openSheet('help');return}
    if(/^[1-7]$/.test(key)){navigate(['editor','trials','discover','study','setup','twins','optics'][Number(key)-1]);return}
    if(key==='escape'){
      if(app.view!=='editor')navigate('editor');else if($('editor').classList.contains('focused'))focus();
      else if(app.zoom)magnify();
      return;
    }
    if(app.view!=='editor')return;
    if(key===' '&&ev.target.closest('button,a'))return;
    const action={' ':()=>play(),arrowright:()=>step(ev.shiftKey?10:1),arrowleft:()=>step(ev.shiftKey?-10:-1),
      home:mapping.home,end:()=>{pause();seekUs(atFrame(app.n-1))},l:toggleLoop,m:mapping.snap,f:focus,z:magnify,
      '[':()=>increment(-1),']':()=>increment(1),r:acquireEdit}[key];
    if(action){ev.preventDefault();if(!ev.repeat||key!=='r')return action()}
  }));
  const redraw=()=>{
    if(!app.ready||app.view!=='editor')return;
    paint();drawTracks(app,assets,$('tracks'));
  };
  const ro=new ResizeObserver(redraw);
  ro.observe($('stage'));ro.observe($('strip'));
  document.fonts.ready.then(redraw);
  document.addEventListener('visibilitychange',()=>{if(document.hidden){if(app.demo)closeDemo();pause()}});
}

async function boot(){
  const [wasm,reference,reel,study,weights,cases,laboratory,catalog,second,example,reader,calibration,cameras,repeats,transfer]=await Promise.all([
    'engine.wasm','reference.json','data/reel.json','data/study.json','data/weights.json','data/cases.json',
    'lab.wasm','data/twins.json','data/frontier.json','data/grazing.json',
    'reader.wasm','data/optics.json','data/cameras.json','data/choice.json','data/transfer.json'].map(bytes));
  app.transfer=parse(transfer);
  app.choice=parse(repeats);
  app.readerBytes=reader;app.calibration=parse(calibration);app.opticalData=parse(cameras);
  if(app.opticalData.reader!==await shaHex(reader)||app.opticalData.calibration!==await shaHex(calibration)||
     app.opticalData.entries.some(({data})=>data.sha256.reader!==app.opticalData.reader||data.sha256.calibration!==app.opticalData.calibration))
    throw Error('Camera measurements and reader versions disagree');
  app.hashes={engine:await shaHex(wasm),reference:await shaHex(reference)};
  app.labHashes={...app.hashes,laboratory:await shaHex(laboratory)};
  app.lab=new Laboratory(laboratory);app.twins=parse(catalog);app.frontier=parse(second);app.exampleBound=parse(example);
  if(app.choice.model!==app.twins.modelHash||app.frontier.study.lock!==app.twins.lock||app.frontier.study.weightsHash!==app.twins.modelHash||
     app.exampleBound.receipt!==app.frontier.study.audit.example.receipt||
     Object.entries(app.labHashes).some(([k,v])=>app.twins.hashes[k]!==v))
    throw Error('Inconsistent study or module version');
  app.e=new Engine(wasm,parse(reference).table);app.reel=parse(reel);app.study=parse(study);app.weights=parse(weights);app.cases=parse(cases);
  if(app.cases.lockId!==app.study.lockId)throw Error('Study and case archive disagree');
  const images=['plate','post','ball','chute','pin'].map(async name=>{
    const image=new Image();image.src=asset('media/'+name+'.webp');await image.decode();assets[name]=image;
  });
  app.sourceReel=await verifyTake(app.e,app.reel.shots.source,app.hashes);
  await Promise.all(images);
  await loadDoc(app.reel.doc,rigs.A,showcase,{save:false});
  setupControls();app.ready=true;$('loading').hidden=true;
  lockUI(false);render();
  // Decode the raw clip for source and split views. The synchronized
  // trajectory renderer remains available when H.264 cannot be decoded.
  const movie=document.createElement('video');
  movie.playsInline=true;movie.muted=true;movie.preload='auto';
  movie.addEventListener('loadeddata',()=>{app.cameraClip=movie;paint()},{once:true});
  movie.addEventListener('seeked',()=>{if(referenceVideo()===movie)paint()});
  movie.src=asset('media/source.mp4');
  if(app.history.warning)notify(app.history.warning,true);
  if(app.history.pending)notify('A prior lock has no saved result. Inspect it in Takes. No automatic retry.',true);
  if(initialHash.startsWith('#case=')){
    try{await exclusive(()=>loadCase(initialHash.slice(6)))}catch(err){report(err)}
  }
  if(initialHash.startsWith('#replay=')){
    try{await verifyLinkedTake(initialHash)}catch(err){report(err)}
  }else routeLab(initialHash);
  if(initialHash==='#demo'){
    if(reduced.matches)openSheet('evidence');else await demo();
  }
  window.addEventListener('hashchange',safe(async()=>{
    if(app.busy)return;
    const hash=location.hash;
    if(hash.startsWith('#case='))await exclusive(()=>loadCase(hash.slice(6)));
    else if(hash.startsWith('#replay='))await verifyLinkedTake(hash);
    else if(routeLab(hash))return;
    else if(hash==='#demo'){if(reduced.matches)openSheet('evidence');else await demo()}
    else if(hash==='#editor')navigate('editor');
  }));
}
boot().catch(err=>{
  visibleText('loading','Could not start Reshoot. '+err.message+' · Use the standalone edition or serve the studio folder over HTTP.');
  $('loading').setAttribute('role','alert');console.error(err);
});
