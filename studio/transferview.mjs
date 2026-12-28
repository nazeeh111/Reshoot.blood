import {icon} from './icons.mjs';
import {strategies} from './probing.mjs';
import {download} from './storage.mjs';

const label={...strategies,discoveries:'Confirmed sites',uncorrected:'No motion correction'};
const order=['contrast','random','uncertainty','disagreement','median','drift','repeat'];
const fmt=x=>x.toLocaleString('en-US');
const loss=x=>x.toFixed(5);
const percent=x=>(x*100).toFixed(2)+'%';
const signed=x=>(x>0?'+':'')+x.toFixed(5);
const link=(path,title)=>'<a href="https://github.com/nazeeh111/Reshoot.blood/'+path+'" rel="noreferrer" target="_blank">'+title+'</a>';
const control=(group,id,title,current)=>'<button data-summary="'+group+'" data-value="'+id+'" aria-pressed="'+(id===current)+'">'+title+'</button>';
const selector=(group,opts,selection)=>'<div class="study-tabs controls">'+opts.map(([id,title])=>control(group,id,title,selection)).join('')+'</div>';
const metrics=values=>'<dl class="kpis">'+values.map(([title,value])=>'<div><dt>'+title+'</dt><dd>'+value+'</dd></div>').join('')+'</dl>';
const modes=[
  ['matched','By policy'],['common','Same probe'],['fixed','Fixed prior'],['original','Original fit']
];
const explanation={
  matched:'Each policy uses its own training data, calibration group and one probe on the new setup.',
  fixed:'Use the new model with a fixed population estimate. Ignore readings from the 64 calibration setups. Cost remains matched.',
  original:'Use the earlier model with its own diagnostic, on these same fresh layouts. It ignores the calibration group.',
  common:'Every fit sees the Contrast probe and population estimate. Only the fitted coefficients differ.'
};
function bars(series){
  const max=Math.max(.00001,...series.map(([,r])=>r.brier));
  return '<div class="report-bars" role="table" aria-label="Gate forecasts on different moves">'+
    '<div class="method-row method-head" role="row"><span role="columnheader">Method</span><span aria-hidden="true">Smaller error is better</span>'+
    '<span role="columnheader">Brier</span><span role="columnheader">Accuracy</span><span role="columnheader">Misses</span></div>'+
    series.map(([title,r],i)=>'<div role="row" class="method-row'+(i===0?' highlight':'')+'"><span role="rowheader">'+title+'</span>'+
      '<i aria-hidden="true"><b style="width:'+100*r.brier/max+'%"></b></i>'+
      '<span role="cell">'+loss(r.brier)+'</span><span role="cell">'+percent(r.accuracy)+'</span><span role="cell">'+fmt(r.confidentMisses)+'</span></div>').join('')+'</div>';
}
function forecast(view,state){
  const {data}=view,{rig,mode}=state;
  const profile=data.metrics[rig],prior=data.populations[rig].contrast;
  const prefix=mode==='matched'?'':mode+'-';
  const series=order.map(m=>[label[m],profile[prefix+m]]);
  if(mode==='matched')series.splice(1,0,...['discoveries','uncorrected'].map(m=>[label[m],profile[m]]));
  const contrasts=data.contrasts.filter(c=>c.installation===rig);
  const diff=profile['fixed-contrast'].brier-profile.contrast.brier;
  const notice=rig==='B'?'On B, Contrast predicted probabilities more accurately on average. Random had slightly higher gate accuracy and made 2 confident mistakes to Contrast’s 38.':'On C2, pooling changed loss by less than 0.00004. The updated fit and per-probe correction account for most of the change compared with the earlier model.';
  const rows=contrasts.map(c=>'<tr><th scope="row">'+label[c.control]+'</th><td>'+signed(c.meanGain)+'</td><td>'+signed(c.interval[0])+' to '+signed(c.interval[1])+'</td><td>'+c.adjusted.toFixed(5)+'</td></tr>').join('');
  return '<div class="row study-options"><h3>Gate predictions on '+rig+'</h3>'+
    selector('rig',[['C2','Variable contact · C2'],['B','Fixed response · B']],rig)+'</div>'+
    '<div class="study-mast">'+metrics([['Earlier model · Brier',loss(profile['original-contrast'].brier)],['Fixed prior · Brier',loss(profile['fixed-contrast'].brier)],
    ['Pooled · Brier',loss(profile.contrast.brier)],['Pooled accuracy',percent(profile.contrast.accuracy)]])+'</div>'+
    '<p>We measured eight controls and one diagnostic per setup. The first 64 setups estimate how much impact response varies. The model then predicts different moves on 320 unseen layouts.</p><p class="transfer-note">'+notice+'</p>'+
    '<section class="block">'+selector('mode',modes,mode)+'<p class="subtle">'+explanation[mode]+'</p>'+
    bars(series)+'<p class="note">Brier is mean squared probability error. Misses are incorrect predictions with at least 90% confidence, out of 11,520 target releases. The bars use the largest displayed error as the scale.</p></section>'+
    '<section class="block"><h3>What did the calibration group add?</h3><div class="columns">'+
    '<div><p>The Contrast estimate used '+prior.n+' of 64 calibration setups. '+(prior.usingDefault?'Too few measurements passed, so the default was used.':
      'The estimated response spread was '+prior.s.toFixed(3)+' mm. The local measurement gets less influence when spread is small.')+'</p>'+
      '<p class="note">This is an inferred model parameter. It is not an actuator tolerance.</p></div>'+
    '<div><p>Holding the model fixed, pooling '+(diff>0?'reduced':diff<0?'increased':'left unchanged')+' Brier loss'+(diff?' by '+loss(Math.abs(diff)):'')+
      '. The same 14,976 releases per policy include all calibration setups, controls, diagnostics and tests.</p>'+
    '<p>The confirmed-site fit uses 447 C1 sites, including three support commands per site. The primary fits use all 512 sites. Each collection cost 30,720 releases.</p></div></div></section>'+
    '<section class="block"><h3>Paired differences · '+rig+'</h3><p>Positive differences favor Contrast. These are the predeclared by-policy comparisons, independent of the display filter above.</p>'+
    '<div class="table-scroll"><table><thead><tr><th>Comparison</th><th>Brier gain</th><th>95% interval</th><th>Adjusted p</th></tr></thead><tbody>'+rows+'</tbody></table></div>'+
    '<p class="note">Intervals resample whole layouts, holding the training data and calibration group fixed. The sign test uses 16 blocks. Holm correction covers six comparisons. Identical baselines are dependent.</p>'+
    '<div class="actions">'+link('blob/main/adapt/PLAN.md','Design')+link('commit/'+view.publication,'Forecast commitment')+
    link('tree/main/adapt/results','Release records')+'</div></section>';
}
function camera(view){
  const {video:v,plots}=view;
  const scores=v.scores,actions=[['originalNative','Original · native'],['revisedNative','Revised · native'],
    ['originalStress','Original · stress'],['revisedStress','Revised · stress'],['discoveries','Confirmed sites'],['swapped','Swapped observation']];
  const max=Math.max(...plots.flat());
  const signals=['native','stress'].flatMap(k=>v.gate[k].map(x=>[k,x]));
  const failed=Object.values(v.controls).reduce((s,o)=>s+Object.values(o.falseAccepts).reduce((x,y)=>x+y,0),0);
  return '<div class="row study-options"><h3>Can video support a different prediction?</h3>'+
    '<button class="outline" data-action="camera-clip" data-value="02-stress">'+icon('video')+'Try a compressed clip</button></div>'+
    '<div class="study-mast">'+metrics([['Scored releases',fmt(v.cost.scored)],['Revised accuracy',percent(scores.revisedStress.accuracy)],
    ['Layouts improved',v.diagnostic.improved+' / '+plots.length],['False accepts',failed+' / 480']])+'</div>'+
    '<p>Two encodings of the same probe were read without the simulator label. The older check failed on every compressed clip. Timing by brightness and checking color separately recovered the exits. The eight source readings still came from instruments.</p>'+
    '<section class="block"><h3>Probability error by layout</h3><div class="optical-comparison">'+
    plots.map(([a,b],i)=>'<div class="optical-pair" role="img" aria-label="Layout '+(i+1)+', original error '+loss(a)+', revised error '+loss(b)+'" title="Layout '+(i+1)+' · '+loss(a)+' → '+loss(b)+'">'+
      '<i style="height:'+a*100/max+'%"></i><b style="height:'+b*100/max+'%"></b></div>').join('')+'</div>'+
    '<div class="reader-key"><span><i></i>Revised</span><span><i></i>Original</span><span>24 paired layouts</span></div>'+
    '<p class="note">Each pair of bars is one layout. The vertical scale runs from zero to '+loss(max)+' Brier loss. Lower is better.</p></section>'+
    '<div class="columns block"><section><h3>Probe exit decisions</h3><div class="table-scroll"><table><thead><tr><th>Reader</th><th>Right</th><th>Wrong</th><th>Unresolved</th></tr></thead><tbody>'+
    signals.map(([k,x])=>'<tr><th scope="row">'+(x.name==='original'?'Original':'Revised')+' · '+k+'</th><td>'+x.correct+'</td><td>'+x.wrong+'</td><td>'+x.unresolved+'</td></tr>').join('')+
    '</tbody></table></div><p>Stress combined a smaller image, lower brightness, reduced contrast and recompression. The test does not separate those effects.</p></section>'+
    '<section><h3>Other commands</h3><div class="table-scroll"><table><thead><tr><th>Evidence</th><th>Brier</th><th>Accuracy</th><th>Path mm</th></tr></thead><tbody>'+
    actions.map(([key,t])=>'<tr><th scope="row">'+t+'</th><td>'+loss(scores[key].brier)+'</td><td>'+percent(scores[key].accuracy)+'</td><td>'+scores[key].rmse.toFixed(2)+'</td></tr>').join('')+
    '</tbody></table></div><p>An unreadable diagnostic falls back to the original no-update fit. The swapped control gives each model the other surface’s observation.</p></section></div>'+
    '<div class="actions">'+link('blob/main/optics/TRANSFER.md','Design')+link('commit/9e1396f251b21961dd9d0bc9f134a1071e084231','Forecast commitment')+link('tree/main/optics/transfer','Raw video and tests')+'</div>';
}
export function transferMarkup(view,state){
  return '<div class="inside research report"><div class="page-head"><div><h2>Transfer tests</h2><p>Simulated releases · forecasts published before scoring</p></div>'+
    '<div class="actions"><button class="plain" data-action="view" data-value="study">'+icon('chart')+'Twin study</button>'+
    '<button class="outline" data-summary="export">'+icon('download')+'Data</button></div></div>'+
    '<div class="report-tabs">'+selector('lens',[['transfer','Second rig'],['optical','Video evidence']],state.lens)+'</div>'+
    (state.lens==='transfer'?forecast(view,state):camera(view))+'</div>';
}
export function installTransfer(root,app,ui){
  const s=app.transferState??={lens:'transfer',rig:'B',mode:'matched'};
  root.innerHTML=transferMarkup(app.transfer,s);
  const click=ev=>{
    const b=ev.target.closest('[data-summary]');if(!b)return;
    const {summary,value}=b.dataset;
    if(summary==='export')return download('reshoot.transfer.json',app.transfer);
    s[summary]=value;
    ui.refresh();
    root.querySelector('[data-summary="'+summary+'"][aria-pressed="true"]')?.focus({preventScroll:true});
    ui.say(s.lens==='transfer'?'Showing '+s.rig+' with '+modes.find(([key])=>key===s.mode)[1]:'Showing optical evidence');
  };
  root.addEventListener('click',click);
  return ()=>root.removeEventListener('click',click);
}
