import {icon} from './icons.mjs';
import {verifiedBlock,blockRecord} from './proof.mjs';
import {labels} from './core.mjs';
import {fitted,rawFrame,timecode,pathPoints} from './viewer.mjs';
import {download} from './storage.mjs';

const pct=x=>x>.99995?'&gt;99.99%':x<.00005?'&lt;0.01%':(100*x).toFixed(2)+'%';
const col=['#73e2e7','#ffc573'];
const probeName=['26.25','27.75'];
const button=(k,label,glyph)=>'<button class="plain" data-choice="'+k+'" title="'+label+'" aria-label="'+label+'">'+icon(glyph)+'</button>';
const select=(k,n,value,on)=>'<button data-choice="'+k+'" data-n="'+n+'" aria-pressed="'+on+'">'+value+'</button>';
const site='https://github.com/nazeeh111/Reshoot.blood/';
const link=(p,t)=>'<a href="'+site+p+'" target="_blank" rel="noreferrer">'+t+'</a>';
const two=x=>x.toFixed(2);
const series=(s,table)=>{
  const f=s.side?'Twin 2':'Twin 1';
  const samples=table.rows.map((r,i)=>{
    const [a,b,source,target,ok]=r.outcomes[s.side];
    const label='Block '+(i+1)+', '+f+', forecasts of A '+(100*a).toFixed(2)+' and '+(100*b).toFixed(2)+' percent. Gate '+labels[target]+'.';
    return '<button class="block-mark" data-choice="sample" data-n="'+i+'" tabindex="'+(s.i===i?0:-1)+'" aria-label="'+label+'" aria-pressed="'+(s.i===i)+'" title="'+label+'">'+
      '<i class="'+(ok?'pass':'')+'" style="height:'+Math.abs(a-b)*100+'%;bottom:'+Math.min(a,b)*100+'%"></i>'+
      '<b style="bottom:'+100*a+'%"></b><u style="bottom:'+100*b+'%"></u></button>';
  });
  return '<div class="chance-axis" aria-hidden="true"><span>100%</span><span>50%</span><span>0%</span></div>'+
    '<div role="group" class="chance-blocks" aria-label="Select a block by number or arrow keys">'+samples.join('')+'</div>';
};

export function choiceMarkup(s,table){
  const p=table.summary.primary;
  return '<div class="inside compare">'+
    '<div class="page-head"><div><h2>One target, two forecasts</h2>'+
    '<p>Only the observation changes. The learned model and the tested move stay the same.</p></div>'+
    '<div class="actions"><button class="plain" data-action="view" data-value="twins">'+icon('fork')+'Twin lab</button>'+
    '<button data-choice="export" class="outline">'+icon('download')+'Save block</button></div></div>'+
    '<div class="reader-grid"><div class="comparison"><div class="row choice-commands"><div class="controls pair-tabs">'+
    select('stage',0,'Probe 1',s.stage===0)+select('stage',1,'Probe 2',s.stage===1)+select('stage',2,'Test',s.stage===2)+'</div>'+
    '<span id="choiceMeta" class="note">Checking the complete recorded block…</span></div>'+
    '<div class="pixel-stage"><canvas id="choiceCamera" class="pair-camera" width="1052" height="544" role="img" aria-label="Target replay"></canvas></div>'+
    '<div class="reader-player controls">'+button('play','Play selected release','play')+'<time id="choiceTime"></time>'+
    '<input type="range" id="choiceScrub" min="0" max="143" value="'+s.frame+'" aria-label="Replay frame"><span class="mono" id="choiceFrame"></span></div>'+
    '<div class="choice-key"><span><i></i>Observed</span><span><i></i>Probe 1 forecast</span><span><i></i>Probe 2 forecast</span></div></div>'+
    '<section class="reader-side stack"><div class="row choice-switch"><div class="controls pair-tabs">'+
      select('side',0,'Twin 1',!s.side)+select('side',1,'Twin 2',!!s.side)+'</div>'+
      '<span class="note">Layout 29</span></div><div id="choiceSummary" aria-live="polite"></div>'+
    '<div id="choiceVerdict" class="subtle"></div></section></div>'+
    '<div class="row choice-nav"><div><h3>Probability of reaching A</h3><p>Each column is one fresh block. Select one or use the arrow keys.</p></div>'+
      '<div class="controls layout-chooser">'+button('previous','Previous block','previous')+'<label>Block <input id="blockNo" type="number" min="1" max="100" value="'+(s.i+1)+'" aria-label="Block number"> of 100</label>'+
      button('next','Next block','next')+'</div></div>'+
    '<div class="paired-plot" id="choiceChart">'+series(s,table)+'</div>'+
    '<p class="note" id="choiceStory"></p>'+
    '<details class="twin-proof"><summary>What the 100 repeats establish</summary>'+
    '<div class="columns block"><div><h3>'+p.successes+' of '+p.n+' joint events on Twin 2</h3>'+
    '<p>Both original models expected gate B. The move to Y = 27 mm sent Twin 2 to A in all 100 blocks. The 27.75 mm probe produced 86 confident misses. The other probe predicted A with at least 90% probability in 84 of those blocks.</p>'+
    '<p>The one-sided 95% lower confidence limit is '+(p.lower95*100).toFixed(2)+'% for the whole sequence on this selected setup. It assumes independent blocks with stable noise.</p></div>'+
    '<div><h3>What was fixed</h3><p>We chose this setup after seeing a failure. Each block repeats eight calibration releases per surface, then both diagnostics and a fresh source and test in randomized order. All 400 forecasts were public before the scored pairs.</p>'+
    '<p>The 2,400 releases are simulations. The comparison keeps the trained weights fixed and tests the information in each diagnostic on one layout. The selected block is regenerated and checked against its record when opened.</p>'+
    link('blob/main/experiments/probe-choice/PLAN.md','Protocol')+
    link('commit/8d4b136882e1a64ea424c3f29aec33cffdc8d877','Forecasts')+
    link('tree/main/experiments/probe-choice/results','Results')+'</div></div></details></div>';
}

function camera(node,assets,block,s,ms){
  const frame=fitted(node);
  if(!frame)return '';
  const {ctx,width,height}=frame;
  const {clips,record:[before,after]}=block;
  const reading=before.twins[s.side],arm=after.outcomes[s.side];
  const target=[26.25,27.75,27][s.stage];
  const clip=clips[s.side][target];
  const {doc:d}=clip.receipt.frozen;
  const v=clip.receipt.values;
  ctx.save();ctx.scale(width/526,height/272);
  rawFrame(ctx,assets,clip,ms);
  const ordinate=y=>132.4834+y*.92050485345244;
  const line=(points,color,width,dash=[])=>{
    ctx.beginPath();ctx.lineCap='round';ctx.lineJoin='round';
    points.forEach(([x,y],j)=>j?ctx.lineTo(x,y):ctx.moveTo(x,y));
    ctx.setLineDash(dash);ctx.lineWidth=width+1.5;ctx.strokeStyle='#15151a99';ctx.stroke();
    ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke();ctx.setLineDash([]);
  };
  line([[435,ordinate(d.splitY)],[474,ordinate(d.splitY)]],'#fff',1,[5,3]);
  if(s.stage===2)for(const [j,m] of [reading.near,reading.far].entries()){
    const points=m.path.map((y,i)=>[d.postX+33+(410-d.postX)*i/5,ordinate(y)]);
    line(points,col[j],1.8,j?[3,5]:[9,5]);
    for(const [x,y] of points){
      ctx.beginPath();
      if(j)ctx.rect(x-2.6,y-2.6,5.2,5.2);else ctx.arc(x,y,2.8,0,2*Math.PI);
      ctx.fillStyle=col[j];ctx.fill();ctx.strokeStyle='#121216';ctx.lineWidth=.9;ctx.stroke();
    }
  }
  if(ms>v.launch)line(pathPoints(clip.trace,v.launch,Math.min(v.gate,ms),3),'#fff',1.5);
  ctx.restore();
  const phase=s.stage===2?'Test':'Probe '+(s.stage+1);
  const result=ms>=v.gate?'Gate '+labels[s.stage===2?arm.edit:clip.receipt.readout.gate]:ms<v.launch?'Ready':'Rolling';
  const text=phase+' · Y '+two(target)+' mm · '+result;
  node.setAttribute('aria-label','Twin '+(s.side+1)+' '+text+', '+ms+' milliseconds');
  return text;
}

export function installChoice(root,app,ui){
  const s=app.choiceState??={i:0,side:1,frame:99,stage:2};
  const table=app.choice;
  const $=id=>document.getElementById(id);
  root.innerHTML=choiceMarkup(s,table);
  const btn=k=>root.querySelector('[data-choice="'+k+'"]');
  const playButton=btn('play'),scrub=$('choiceScrub'),screen=$('choiceCamera');
  const stop=new AbortController(),signal=stop.signal;
  let raf=0,current,revision=0;
  const pause=()=>{
    if(raf)cancelAnimationFrame(raf);raf=0;playButton.innerHTML=icon('play');
    playButton.setAttribute('aria-label','Play selected release');playButton.title='Play selected release';
  };
  const draw=()=>{
    if(!current||signal.aborted)return;
    const us=app.e.api.rs_pts(s.frame,60);
    const text=camera(screen,ui.assets,current,s,Math.round(us/1000));
    if(text)$('choiceMeta').textContent=text;
    scrub.value=s.frame;scrub.setAttribute('aria-valuetext','Frame '+(s.frame+1)+' of 144');
    $('choiceTime').textContent=timecode(us);$('choiceFrame').textContent=(s.frame+1)+' / 144';
  };
  const seek=i=>{pause();s.frame=Math.max(0,Math.min(143,i));draw()};
  const play=()=>{
    if(!current)return;
    if(raf){pause();return}
    if(s.frame>=143)s.frame=0;
    const start=s.frame,t0=performance.now();
    playButton.innerHTML=icon('pause');playButton.setAttribute('aria-label','Pause selected release');playButton.title='Pause selected release';
    const tick=at=>{
      if(signal.aborted)return;
      const i=Math.min(143,Math.floor(start+(at-t0)*.03));
      if(i!==s.frame){s.frame=i;draw()}
      if(i>=143){pause();ui.say($('choiceMeta').textContent);return}
      raf=requestAnimationFrame(tick);
    };
    raf=requestAnimationFrame(tick);
  };
  function render(){
    const [{twins,order},{outcomes}]=current.record;
    const r=outcomes[s.side],branch=twins[s.side];
    const display=(i,p)=>{
      const input=Number(probeName[i]);
      const o=branch.shots.find(t=>t.y===input).readout;
      return '<div class="forecast-pair"><div class="row"><h3>Probe '+(i+1)+' · '+probeName[i]+' mm</h3><strong>'+pct(p)+'</strong></div>'+
      '<div class="meter"><span style="width:'+100*p+'%"></span></div><p class="note">Measured '+labels[o.gate]+' at '+two(o.exitY)+' mm</p></div>';
    };
    $('choiceSummary').innerHTML='<p class="subtle">Chance of A at 27.00 mm</p>'+display(0,r.near)+display(1,r.far)+
      '<div class="choice-outcome"><div class="note">Recorded test · '+(order.pair[0]===27?'test first':'source first')+'</div>'+
      '<h3>Gate '+labels[r.source]+' → '+labels[r.edit]+'</h3></div>';
    const text=!r.flip?'Both source and test reached B. The reversal criterion was not met.':
      r.rescued?'Probe 2 gave A at most 10%. Probe 1 correctly gave A at least 90%.':
      r.miss?'Probe 2 missed confidently. Probe 1 fell short of 90% for A.':
      'Probe 2 gave A more than 10%. This block did not meet the confident miss criterion.';
    $('choiceVerdict').textContent=text;
    $('choiceStory').textContent=s.side?
      '84 of 100 blocks met both criteria. Cyan circles show Probe 1 and amber squares show Probe 2. The gate changed in all 100.' :
      'Twin 1 reached B in all 100 tests. Both sets of forecasts are concentrated near the lower edge.';
    root.querySelectorAll('[data-choice="stage"]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.n===s.stage)));
    root.querySelectorAll('[data-choice="side"]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.n===s.side)));
    root.querySelector('.choice-key').classList.toggle('observed',s.stage!==2);
    draw();
  }
  async function selectBlock(i,focus=false){
    if(!Number.isInteger(i)||i<0||i>=table.rows.length){$('blockNo').value=s.i+1;throw Error('Choose a block from 1 to 100')}
    const version=++revision;
    pause();current=null;btn('export').disabled=playButton.disabled=true;
    $('choiceMeta').textContent='Verifying all 24 releases…';
    const block=await verifiedBlock(app,i);
    if(version!==revision||signal.aborted)return;
    current=block;s.i=i;
    btn('export').disabled=playButton.disabled=false;
    $('blockNo').value=i+1;
    btn('previous').disabled=i===0;btn('next').disabled=i===table.rows.length-1;
    root.querySelectorAll('[data-choice="sample"]').forEach(b=>{
      const yes=+b.dataset.n===i;
      b.setAttribute('aria-pressed',String(yes));b.tabIndex=yes?0:-1;
      if(yes&&focus)b.focus({preventScroll:true});
    });
    render();ui.sync();
  }
  root.addEventListener('click',ui.safe(async ev=>{
    const b=ev.target.closest('[data-choice]');
    if(!b||b.disabled)return;
    const value=+b.dataset.n;
    switch(b.dataset.choice){
      case 'sample':return selectBlock(value,true);
      case 'previous':return selectBlock(s.i-1);
      case 'next':return selectBlock(s.i+1);
      case 'play':return play();
    }
    if(!current)return;
    if(b.dataset.choice==='side'){
      pause();s.side=value;
      $('choiceChart').innerHTML=series(s,table);render();ui.sync();
    }
    if(b.dataset.choice==='stage'){s.stage=value;seek(99);render()}
    if(b.dataset.choice==='export')download('reshoot-block-'+(s.i+1)+'.json',
      blockRecord(table,s.i,current.record));
  }),{signal});
  root.addEventListener('keydown',ui.safe(ev=>{
    if(ev.target.dataset.choice!=='sample')return;
    const next={ArrowLeft:s.i-1,ArrowRight:s.i+1,Home:0,End:99,PageDown:s.i+10,PageUp:s.i-10}[ev.key];
    if(next!==undefined){ev.preventDefault();return selectBlock(Math.min(99,Math.max(0,next)),true)}
  }),{signal});
  $('blockNo').onchange=ui.safe(ev=>selectBlock(ev.target.valueAsNumber-1));
  $('blockNo').onkeydown=ev=>{if(ev.key==='Enter')ev.target.blur()};
  scrub.oninput=ev=>seek(+ev.target.value);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()},{signal});
  document.addEventListener('keydown',ev=>{
    if(ev.defaultPrevented||app.busy||!current||$('sheet').open||ev.metaKey||ev.ctrlKey||ev.altKey||
      ev.target.closest('input,button,select,a,summary'))return;
    if(ev.key===' '){ev.preventDefault();play()}
    if(ev.key==='ArrowRight'||ev.key==='ArrowLeft'){
      ev.preventDefault();seek(s.frame+(ev.key==='ArrowRight'?1:-1)*(ev.shiftKey?10:1));
    }
  },{signal});
  const resize=new ResizeObserver(draw);resize.observe(screen);
  ui.safe(()=>selectBlock(s.i))();
  return ()=>{stop.abort();pause();resize.disconnect()};
}
