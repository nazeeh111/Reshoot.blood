import {correction,startBound,researchPage,boundPage} from './resultsview.mjs';
import {icon} from './icons.mjs';
import {rigs,labels,round,vector} from './core.mjs';
import {policies} from './search.mjs';
import {features,predictA} from './learning.mjs';
import {timecode} from './viewer.mjs';

const repo='https://github.com/nazeeh111/Reshoot.blood';
const docs=repo+'/blob/main/';
const action=(name,label,value='',style='outline',glyph='')=>'<button class="'+style+'" data-action="'+name+'" data-value="'+value+'">'+(glyph?icon(glyph):'')+label+'</button>';
const option=(name,glyph,label,text='',value='')=>'<button class="option" data-action="'+name+'" data-value="'+value+'">'+icon(glyph)+'<span>'+label+(text?'<small>'+text+'</small>':'')+'</span><span class="fill"></span>'+icon('right')+'</button>';
const external=(path,title)=>'<a class="option btn" target="_blank" rel="noreferrer" href="'+docs+path+'">'+icon('external')+title+'</a>';
const big=entries=>'<dl class="kpis">'+entries.map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+v+'</dd></div>').join('')+'</dl>';
const table=(headers,body)=>'<div class="table-scroll"><table><thead><tr>'+headers.map(h=>'<th scope="col">'+h+'</th>').join('')+'</tr></thead><tbody>'+body.map(row=>'<tr>'+row.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
const head=(title,summary,control='')=>'<div class="page-head"><div><h2>'+title+'</h2><p>'+summary+'</p></div>'+control+'</div>';
const decimal=x=>x.toFixed(2);
const sign=x=>(x>0?'+':'')+decimal(x);
const fmt=n=>n.toLocaleString('en-US');
const yes=v=>v?'Pass':'Miss';
const back=action('view','Back to studio','editor');
const runBtn=action('run','Lock &amp; run','','primary','lock');
const q=y=>Math.abs(y)<1e-7?'0':y.toFixed(5);
const evidence=app=>{
  const r=app.reel;
  return '<p>Both models called A. Moving the deflector '+decimal(r.doc.targetY-r.doc.startY)+' mm made the recorded marble miss it and reach B on simulated rig A.</p>'+
    '<section class="block"><h3>How small is reproducible?</h3><p class="subtle">Eligible edits in both directions, ordered by size. Each needs 19 of 20 matched reversals.</p>'+
    table(['Edit','Flips','Decision'],r.tests.map(t=>[sign(t.mm)+' mm',t.forward+'/'+t.n,yes(t.passed)]))+'</section>'+
    '<section class="block"><h3>Fresh repeats</h3>'+table(['Experiment','Rig A','Rig B'],[[sign(r.doc.targetY-r.doc.startY)+' mm',r.fresh.A.forward+'/20',r.fresh.B.forward+'/20'],[sign(r.shared.targetY-r.doc.startY)+' mm',r.portableRepeats.A.forward+'/20',r.portableRepeats.B.forward+'/20']])+
    '<p>The +1.25 mm move failed the repeat test on B. A separate sweep found a common passing edit at +'+decimal(r.shared.targetY-r.shared.startY)+' mm. This minimum applies to the tested grid and simulated builds.</p></section>'+
    option('example','edit','Open the shared edit','Load it on the current rig','shared')+
    option('restore','film','Replay the verified take','Open the saved prediction and outcome','example');
};

const commands=[
  ['view','fork','Open the twin lab','twins'],['view','pulse','Audit the minimum repeatable edit','bound'],
  ['transfer','chart','Second-rig transfer tests','#transfer'],['transfer','video','Video evidence and optical benchmarks','#video-study'],
  ['view','pulse','Compare probes across 100 fresh repeats','choice'],
  ['view','video','Camera check · measure video pixels','optics'],
  ['view','chart','Original benchmark and replication','original'],
  ['view','edit','Return to studio','editor'],['run','lock','Lock predictions and run'],['demo','film','Play demonstration'],
  ['view','search','Search for a failure','discover'],['view','stack','Open takes','trials'],['view','chart','View benchmark','study'],
  ['view','chip','Change rig or layout','setup'],['sheet','target','Read the example evidence','evidence'],
  ['sheet','export','Export a take','export'],['import','open','Import experiment or take'],['sheet','help','Keyboard shortcuts','help']
];
export function commandList(query=''){
  const matches=commands.filter(([, ,label])=>label.toLowerCase().includes(query.toLowerCase()));
  return matches.map(([name,symbol,title,key])=>option(name,symbol,title,'',key)).join('')||'<p class="subtle">No commands match this filter.</p>';
}

export function dialogContent(key,app,escape,metrics,events){
  const {d,forecast:f,rig,repeat}=app,p=f.plan,take=app.mode==='source'?null:app.take;
  switch(key){
    case 'case':{
      const c=app.selectedCase;
      return ['Board '+c.id+' · recorded pair',
        '<p>These two simulated releases are the first forward reversal in the randomized confirmation block. The full test recorded '+c.forward+' of 20 reversals.</p>'+
        metrics([['Campaign',c.id.split('-')[0]],['Paired trial',c.pair],['Source release',c.samples[0].ordinal],['Edited release',c.samples[1].ordinal],['Source gate',labels[c.samples[0].gate]],['Edited gate',labels[c.samples[1].gate]]])+
        '<a class="option btn" href="https://nazeeh111.github.io/Reshoot.blood/#case='+c.id+'" target="_blank" rel="noreferrer">'+icon('external')+'Open permanent case link</a>'+
        option('catalog','list','Browse all failures')];
    }
    case 'file':return ['Experiments',
      option('transfer','chart','Transfer tests','Compare fresh rig and video evidence','#transfer')+
      option('view','pulse','Probe choice','Inspect all 100 randomized blocks from layout 29','choice')+
      option('view','video','Camera check','Track a recording and estimate an editable setup','optics')+
      option('view','fork','Twin lab','Compare the hidden responses on two matching worlds','twins')+
      option('example','target','Grazing contact','Smallest passing edit on rig A · +1.25 mm','doc')+
      option('example','fork','Repeat on both rigs','Common passing edit · +1.75 mm','shared')+
      option('catalog','stack','Browse confirmed failures','Replay 250 pairs from the public benchmark')+
      option('view','chip','Edit layout','Move the chute, post station or scoring line','setup')+
      option('import','open','Open experiment or take','Read a local Reshoot JSON file')+
      option('attach','video','Attach local video','Compare a calibrated, full-length clip with this simulation')+
      (app.video?option('detach','close','Remove attached video'):'')+
      option('sheet','help','Help and shortcuts','How to use the studio','help')];
    case 'rig':return ['Simulated builds',
      Object.values(rigs).map(r=>option('rig',rig===r?'check':'chip',r.label,r.id==='A'?'40 steps/mm · direct axis':'80 steps/mm · reversed axis',r.id)).join('')+
      option('view','target','Rig and layout','Calibration, dimensions and release timing','setup')];
    case 'export':return ['Export',
      '<p class="note">The experiment contains the current edit. Take exports contain the '+(take?'locked rerun':'recorded source')+'. All measurements are simulated.</p>'+
      option('experiment','file','Portable experiment','Millimeters and timing · JSON')+
      option('take','lock','Verified take','Prediction lock, seed, commands and observations · JSON')+
      option('csv','pulse','Sensor and model traces','1 kHz X and Y samples · CSV')+
      option('movie','video','Simulated camera video','Real-time browser encoding · timing may vary')+
      (app.view==='editor'?option('frame','layers','Current viewer frame','Includes visible trajectory overlays · PNG'):'')+
      option('plan','list','Compiled motion plan',rig.label+' · JSON')+
      (repeat?option('repeat-json','repeat','Confirmation record','Randomized pairs and readings · JSON'):'')];
    case 'commands':return ['Command menu','<input class="wide" type="search" placeholder="Find a command" id="find" aria-label="Filter commands"><div id="commandList">'+commandList()+'</div>'];
    case 'help':return ['Using Reshoot.blood',
      '<div class="stack"><p>Pause at a frame. Drag the red post up or down, or change the offset in 0.25 mm steps. The lines show where two models expect the edited marble to go.</p>'+
      '<p><strong>Lock &amp; run</strong> saves both forecasts before a new simulated take. Each edit resets the rig and moves the post before release. Test 20 pairs to check whether the change repeats.</p>'+
      '<div class="keys">'+[['Space','Play or pause'],['←  →','Step a frame'],['Shift + ←  →','Step 10 frames'],['[  ]','Move the post'],['Z  /  F','Magnify or focus'],['R','Lock and run'],['M','Go to the edit'],['⌘ / Ctrl + K','Command menu'],['1 – 5','Change workspace'],['6','Twin lab'],['7','Camera check'],['Esc','Close or stop demo']].map(([k,t])=>'<div class="row"><span>'+t+'</span><kbd>'+k+'</kbd></div>').join('')+'</div></div>'+
      option('demo','film','Play the demonstration')+option('sheet','list','View commands','','commands')+external('README.md','Documentation on GitHub')];
    case 'commandsPlan':return ['Compiled motion',
      '<p>'+rig.label+' · Simulation only. The edit is anchored to frame '+(p.editFrame+1)+'. The carriage moves before the new release.</p>'+
      metrics([['Source',p.startSteps+' steps'],['Target',p.targetSteps+' steps'],['Realized position',decimal(p.realizedY)+' mm'],['Travel time',p.slewMs+' ms']])+
      table(['Controller action','Time'],[['Record','0 ms'],['Move','40 ms'],['Check position',p.settledMs+' ms'],['Flash 1',p.flashMs+' ms'],['Release',p.releaseMs+' ms'],['Request close',p.closeMs+' ms'],['Flash 2',p.tailMs+' ms'],['Stop',p.stopMs+' ms']])+
      option('plan','download','Export plan')+option('view','chip','Change layout','','setup')];
    case 'events':return ['Timeline events','<p class="note">Jump to a synchronized event in the '+(take?'rerun':'source')+'.</p><div id="events">'+events+'</div>'];
    case 'models':return ['Reading the forecasts',
      '<div class="stack"><p><strong>Impulse</strong> solves a rigid collision. <strong>Transfer map</strong> interpolates contact responses learned from 912 separate simulated calibration rolls.</p>'+
      table(['P(gate A)','Source','Edit'],f.models.map(m=>[m.name,(m.base.pA*100).toFixed(3)+'%',(m.edit.pA*100).toFixed(3)+'%']))+
      '<p>The inspector reports a lower bound for the displayed direction of change. To qualify, both models must agree on one gate with a bound of at least 90% for each model.</p>'+
      '<p>Both assume a level transverse axis. A small sideways drift can make them wrong together. The search uses control measurements to rank edits while the forecasts stay frozen.</p></div>'+
      option('view','search','Search for an edit','','discover')];
    case 'repeat':return ['Randomized repeats',
      '<div class="stack"><h3>'+repeat.forward+' of '+repeat.n+' matched pairs flipped</h3><p>'+(repeat.confirmed?'This edit passed the repeat test.':'This edit did not reach the 19-pair criterion.')+
      ' Each pair compares one fresh source with one edit in randomized order.</p>'+
      metrics([['Edit',sign(d.targetY-d.startY)+' mm'],['Reverse flips',repeat.reverse],['One-sided sign p',repeat.p.toPrecision(4)],['Lock',repeat.id.slice(0,12)]])+
      '<p class="note">One exploratory test. Repeating the search can inflate false positives.</p>'+
      table(['Pair','Order','Source','Edit'],repeat.pairs.map(([a,b],i)=>[i+1,repeat.frozen.order[i][0]?'Edit first':'Source first',labels[a],labels[b]]))+
      option('repeat-json','download','Export all 40 readings')+option('retest','repeat','Test again with fresh draws')+'</div>'];
    case 'evidence':return ['Grazing contact · simulation',evidence(app)];
    default:throw Error('Unknown dialog');
  }
}

function rigPage(app,escape,metrics){
  const {rig:r,d,site}=app;
  const input=(label,k,lo,hi,step=1,v=d[k])=>'<label>'+label+'<input type="number" name="'+k+'" min="'+lo+'" max="'+hi+'" step="'+step+'" value="'+v+'" required></label>';
  return head('Rig and layout','Apply a new layout to record a simulated source. The current take stays in the history.',back)+
    '<form id="geometry"><div class="formrow block"><div><h3>Experiment</h3><p>Board coordinates stay fixed across builds. Positive Y points toward the lower rail. A rerun always starts from reset.</p>'+
    metrics([['Active rig',r.label],['Reference',r.axis[2]+' steps'],['Axis direction',r.axis[3]>r.axis[2]?'Direct':'Reversed'],['Encoder pitch',Math.abs((r.axis[3]-r.axis[2])/(r.axis[1]-r.axis[0]))+' step/mm'],['Sensor delay',r.delay+' µs']])+'</div>'+
    '<div class="panel stack"><label>Experiment name<input name="title" required maxlength="70" value="'+escape(d.title)+'"></label><label>Simulation profile<select name="rig">'+Object.values(rigs).map(x=>'<option value="'+x.id+'" '+(r===x?'selected':'')+'>'+x.label+'</option>').join('')+'</select></label>'+
    '<div class="columns">'+input('Post station X · mm','postX',175,270,'any')+input('Chute Y · mm','chuteY',-12,12,'any')+
    input('Source Y · mm','startY',-58,58,'any')+input('Target Y · mm','targetY',-58,58,'any')+
    input('Gate split Y · mm','splitY',-65,65,'any')+input('Downhill · mm/s²','acceleration',700,1100,'any')+'</div></div></div>'+
    '<div class="formrow block"><div><h3>Timing and nuisance variables</h3><p>These two disturbance settings affect the simulated apparatus. The forecasts cannot read them.</p><p class="note">The camera is time-aligned using two flashes. The entry and exit sensor edges include the calibrated beam latency.</p>'+
    external('hardware/README.md','Open hardware plans')+'</div>'+
    '<div class="panel stack"><div class="columns">'+input('Frame rate · fps','fps',24,240)+input('Release · ms','releaseMs',450,1200)+
    input('Duration · ms','durationMs',1950,4000)+input('Crossfall · mm/s²','bank',-40,40,'any',site.bank)+input('Lateral launch · mm/s','kick',-8,8,'any',site.kick)+'</div>'+
    '<button type="submit" class="primary">Apply and record source</button></div></div></form>';
}
function takesPage(app,escape){
  const hist=app.history;
  const header=head('Takes','Replay a locked take or reopen its edit. Local history keeps the last 24 simulations.',action('import','Import JSON','','outline','open'));
  const items=hist.takes.map((entry,i)=>{
    const f=entry.receipt.frozen,d=f.doc;
    return option('restore','film',escape(d.title)+' · Rig '+escape(f.rig),
      sign(Number(d.targetY)-Number(d.startY))+' mm · gate '+escape(labels[entry.receipt.readout?.gate]??'—')+' · '+escape(String(entry.receipt.id).slice(0,12)),String(i));
  });
  return header+'<div class="columns"><div class="stack"><section class="block"><h3>Saved on this device</h3>'+
    (hist.warning?'<p class="inline-alert">'+escape(hist.warning)+'</p>':'')+(hist.pending?option('lock','download','Unfinished prediction lock','Export this record before a new acquisition'):'')+
    (items.join('')||'<p>No local reruns yet. Lock the forecasts and run the edit to save your first take.</p><br>'+runBtn)+'</section></div>'+
    '<div><h3>Reference footage</h3>'+option('restore','lock','Grazing contact · rig A','Verify and replay the simulated failure','example')+
    option('catalog','stack','Browse benchmark failures','Source and edit pairs on 250 layouts')+
    option('sheet','list','View the repeat evidence','Two simulated rigs and a 0.25 mm grid','evidence')+
    option('attach','video','Attach a reference video','Use a pre-aligned local clip for visual comparison')+
    '<p class="note">Use footage aligned to the same field of view, frame rate and time origin. Local video replaces the source image only. It cannot become a simulated measurement. Clips are never uploaded.</p></div></div>';
}
function minimumPanel(app){
  const r=app.audit;
  let results='';
  if(r){
    const assessment=r.confirmed?'Passed on both rigs':r.fresh?'Failed the fresh test':'No shared pass';
    const decision=r.fresh?sign(r.fresh.delta)+' mm · '+assessment:assessment;
    const score=t=>t.forward+'/20';
    const rows=r.checked.map(x=>[sign(x.delta)+' mm',...x.trials.map(score),yes(x.pass)]);
    results='<div class="audit-result stack" tabindex="-1" id="auditSummary"><h3>'+decision+'</h3>'+
      '<p>'+r.checked.length+' settings · '+fmt(r.releases)+' simulated releases, including controls. Every shorter qualifying move was tested.</p>'+
      (r.fresh?'<p>Fresh pairs flipped on A in '+score(r.fresh.trials[0])+' and on B in '+score(r.fresh.trials[1])+'.</p>':'')+
      '<div class="actions">'+(r.confirmed?action('apply-minimum','Open this edit','','primary','edit'):'')+
      action('minimum-json','Save evidence','','outline','download')+'</div>'+
      '<details><summary>Show grid tests</summary>'+table(['Edit','Rig A','Rig B','Shared'],rows)+'</details></div>';
  }
  return '<section class="block columns"><div class="stack"><h3>Smallest shared edit</h3>'+
    '<p>Start at 0.25 mm on either side of the source. Test each eligible move on both rigs until one distance passes. Then repeat it with fresh draws.</p>'+
    '<p class="note">Requires 19 of 20 reversals per rig. Costs 80 simulated releases per setting and 80 more to recheck the winner. This separate audit never changes the public scores.</p>'+
    '<div class="actions">'+action('minimum',r?'Check both rigs again':'Check both rigs','','outline','target')+'</div><div id="progressAudit" role="status" class="note"></div></div>'+
    (r?results:'<div><h3>Published example</h3>'+table(['Move','Rig A','Rig B'],[[sign(app.reel.doc.targetY-app.reel.doc.startY)+' mm',app.reel.fresh.A.forward+'/20',app.reel.fresh.B.forward+'/20'],[sign(app.reel.shared.targetY-app.reel.shared.startY)+' mm',app.reel.portableRepeats.A.forward+'/20',app.reel.portableRepeats.B.forward+'/20']])+'<p class="note">The smaller move transferred in just half the pairs. An extra half millimeter made the difference.</p></div>')+
    '</section>';
}
function searchPage(app,escape,metrics){
  const result=app.search,d=app.d;
  let block='';
  if(result){
    const s=result.stats;
    const controls=result.raw.filter(x=>x.stage==='control');
    const matching=controls.filter(x=>x.readout.gate===result.frozen.predicted).length;
    const guard=matching<8?matching+' of 8 source releases reached the expected gate. Start from a more stable position.':'All eight reached the expected gate, but the measured margin was too small relative to the spread. Try a source position farther from the gate boundary.';
    const data=features(app.e,d,s);
    const p=predictA(app.weights.models.drift.weights,data,Math.sign(d.targetY-d.chuteY));
    block='<section class="block"><h3>'+(result.reject?escape(result.reject):'Candidate '+sign(result.candidate-d.startY)+' mm')+'</h3>'+
      big([['Control drift',sign(s.drift)+' mm'],['Estimated spread',decimal(s.sigma)+' mm'],['Releases',result.raw.length]])+
      '<div class="columns"><div><h3>Probe results</h3>'+
      (result.probes.length?table(['Move','Gate','Reversal'],result.probes.map(row=>[sign(row.delta)+' mm',labels[row.probe.gate],row.flip?'Yes':'No'])):'<p>'+guard+'</p>')+
      metrics([['Release SD',decimal(s.releaseSD)+' ms'],['Carriage SD',s.positionSD.toFixed(3)+' mm'],['Exit SD',decimal(s.exitSD)+' mm']])+'</div>'+
      '<div class="panel stack"><h3>Calibrated prediction</h3><p>After eight source controls, the retrained model estimates '+(100*Math.max(p,1-p)).toFixed(1)+'% for gate '+(p>=.5?'A':'B')+'. This prediction stays separate from the two frozen forecasts.</p>'+
      (result.candidate!==undefined?'<div class="actions">'+action('repeat',app.repeat?'View repeat test':'Test 20 pairs','','primary','repeat')+action('edit','Inspect edit')+'</div>':'')+
      action('search-json','Export search record','','outline','download')+'</div></div></section>';
  }
  return head('Failure search','Find a small move that changes the gate while both models expect it to hold.',
    action('discover',result?'Search again':'Start search','','primary','search'))+startBound(app)+block+
    '<div class="columns block"><div class="stack"><h3>Drift bracket</h3>'+
    '<p>Record eight control shots. Estimate how far the incoming marble drifts before impact, then try edits that should still flip the gate across that variation.</p>'+
    '<p>The search narrows the first observed reversal and requires two additional screening flips. Confirmation uses 20 new randomized pairs. This is a local search, so a smaller edit may exist.</p>'+
    '<div class="actions">'+action('sheet','Example audit','evidence')+action('view','View benchmark','study')+'</div></div>'+
    '<div class="panel"><h3>Search space</h3>'+metrics([['Simulation',app.rig.label],['Source Y',decimal(d.startY)+' mm'],['Edit radius','12.00 mm'],['Resolution','0.25 mm'],['Unchanged bound','≥ 90% each'],['Maximum probes','4'],['Required pairs','19 / 20']])+'</div></div>'+minimumPanel(app);
}
function studyPage(app){
  const r=app.study,m=r.methods,c=r.spec;
  const best=m.drift;
  const main=['drift','uncertainty','disagreement','random'];
  const methodRow=k=>{
    const a=m[k];
    return [policies[k],fmt(a.confirmed),a.per1000.toFixed(2),a.medianMM===null?'—':a.medianMM.toFixed(2),a.holmP===undefined?'—':a.holmP.toFixed(4)];
  };
  const all=[...main,'pilot','full','nearest'];
  const chart=main.map(k=>'<div class="bar"><span>'+policies[k]+'</span><div><b style="width:'+(100*m[k].confirmed/best.confirmed)+'%"></b></div><span class="mono">'+m[k].per1000.toFixed(2)+'</span></div>').join('');
  const transfer=['frozen','drift','confirmedOnly','uncertainty','disagreement','random','pilot','full','nearest'];
  const title=k=>policies[k]??({frozen:'Frozen ensemble',confirmedOnly:'Confirmed sites only'})[k];
  const rigRow=k=>[title(k),...['A','B'].map(id=>q(r.generalization[id][k].brier))];
  return head('Original benchmark','Simulated releases only · '+c.campaigns+' paired campaigns · '+c.transferLayouts+' unseen layouts',
    '<div class="actions">'+action('catalog','Browse failures','','primary','stack')+action('metrics','Study JSON','','outline','download')+'</div>')+
    correction(app)+big([['Trials per policy',fmt(best.total)],['Confirmed failures',best.confirmed],['Median move',best.medianMM.toFixed(2)+' mm']])+
    '<div class="columns block"><div><h3>Failures per 1,000 releases</h3><div class="bars">'+chart+'</div><p>Each layout can score once. The denominator includes control runs, unsuccessful probes, rejected sites and every confirmation shot.</p></div>'+
    '<div><h3>Equal-budget comparison</h3>'+table(['Policy','Flips','/1k','mm','Holm p'],all.map(methodRow))+
    '<p class="note">Median move in mm. Only the three planned comparisons have adjusted p-values. All methods use 912 common calibration releases in addition to acquisition.</p></div></div>'+
    '<div class="columns block"><div class="stack"><h3>What drove the gain?</h3><p>Uncertainty sampling with the same three-shot drift pilot found '+m.pilot.confirmed+' failures, one fewer than Drift bracket. Their paired interval includes zero. Screening accounts for most of the measured gain here.</p>'+
    '<h3>Transfer to a second rig</h3><p>After eight control releases per layout, the model trained on Drift bracket data improved over the frozen ensemble on both builds. Its Brier loss was lower than the three standard collection methods on B, and higher on A. The B difference against uncertainty is inconclusive.</p>'+
    '<p class="note">Lower Brier loss means more accurate probabilities. Intervals resample layouts and hold the trained weights fixed. Both rigs are simulations.</p></div>'+
    '<div><h3>Held-out Brier loss</h3>'+table(['Training data','Rig A','Rig B'],transfer.map(rigRow))+'</div></div>'+
    '<div class="block"><h3>Reproduce the study</h3><p>Use the public ledgers and the pinned Blood module to replay every release.</p><pre>node benchmark/verify.mjs benchmark/results --replay</pre><div class="actions">'+external('benchmark/PROTOCOL.md','Study protocol')+external('benchmark/results/summary.json','Raw results')+external('docs/research.md','Research notes')+'</div></div>';
}
export function renderPage(app,escape,metrics){
  if(app.view==='study'&&app.frontier)return researchPage(app);
  if(app.view==='bound')return boundPage(app);
  const render={setup:rigPage,trials:takesPage,discover:searchPage,study:studyPage,original:studyPage}[app.view];
  return '<div class="inside">'+render(app,escape,metrics)+'</div>';
}
