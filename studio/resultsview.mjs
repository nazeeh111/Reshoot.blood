import {icon} from './icons.mjs';
import {strategies} from './probing.mjs';
import {policies} from './search.mjs';
const repo='https://github.com/nazeeh111/Reshoot.blood/blob/main/';
const go=(title,view,style='outline',glyph='')=>'<button class="'+style+'" data-action="view" data-value="'+view+'">'+(glyph?icon(glyph):'')+title+'</button>';
const action=(title,key,glyph='',style='outline')=>'<button class="'+style+'" data-action="'+key+'">'+(glyph?icon(glyph):'')+title+'</button>';
const link=(title,path)=>'<a href="'+repo+path+'" rel="noreferrer" target="_blank">'+title+'</a>';
const fmt=n=>n.toLocaleString('en-US');
const mm=n=>n===null?'Open':n.toFixed(2)+' mm';
const signed=n=>(n>0?'+':'')+mm(n);
const loss=x=>x.toFixed(4);
const dec=(x,p=2)=>x.toFixed(p);
const kpis=rows=>'<dl class="kpis">'+rows.map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+v+'</dd></div>').join('')+'</dl>';
const rows=(heads,body)=>'<div class="table-scroll"><table><thead><tr>'+heads.map(h=>'<th scope="col">'+h+'</th>').join('')+
  '</tr></thead><tbody>'+body.map(r=>'<tr><th scope="row">'+r[0]+'</th>'+r.slice(1).map(s=>'<td>'+s+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
const choice=(k,v,active,label)=>'<button data-action="'+k+'" data-value="'+v+'" aria-pressed="'+(active===v)+'">'+label+'</button>';
const header=(h,p,act)=>'<div class="page-head"><div><h2>'+h+'</h2><p>'+p+'</p></div><div class="actions">'+act+'</div></div>';
const decision=x=>({minimum:'Resolved',interval:'Bounded',none:'No solution',open:'Unresolved',excluded:'Ruled out',supported:'Supported'})[x];

export function startBound(app){
  return '<div class="bound-entry"><div><h3>How often will it work?</h3><p>Test a stricter claim. Find the shortest command whose probability of a paired reversal exceeds 90% on both A and B.</p></div>'+
    go('Audit repeatability','bound','outline','pulse')+'</div>';
}

function rowEvidence(row){
  const title='Edit '+signed(row.delta);
  const data=row.arms.map(a=>['Rig '+a.rig,a.forward+' / '+a.n,a.k+' / '+a.post,
    a.clearedAt?'Crossed at '+a.clearedAt:'No crossing']);
  return '<div class="row"><h3>'+title+'</h3><span class="verdict '+row.outcome+'">'+decision(row.outcome)+'</span></div>'+
    rows(['Build','All flips','After pilot','Upper test'],data)+
    '<p class="note">Each pair costs two releases. Both builds must pass the upper test. One reliable build is insufficient.</p>';
}
export function boundPage(app){
  const record=app.bound??app.exampleBound;
  const m=record,stored=!app.bound;
  const title=stored?'Recorded audit':'Current audit';
  const suggested=m.rows.find(r=>r.outcome==='open')??m.rows.at(-1);
  const row=m.rows[app.detailRow]??suggested;
  const resolution=m.status==='minimum'?mm(m.upper):m.status==='interval'?dec(m.lower)+'–'+mm(m.upper):
    m.status==='none'?'None on grid':'From '+mm(m.lower);
  const help=m.status==='minimum'?'All eligible shorter commands were excluded.':
    m.status==='interval'?'A smaller command is still plausible. The upper endpoint passed on both builds.':
    m.status==='none'?'All eligible commands on this grid were excluded.':'No upper endpoint was established within the release budget.';
  const matrix=m.rows.map((r,i)=>{
    const value=a=>'<b class="evidence-rate"><i style="width:'+((a.forward/Math.max(1,a.n))*100)+'%"></i></b><span>'+a.forward+'/'+a.n+'</span>';
    return '<button data-action="row" data-value="'+i+'" aria-pressed="'+(r===row)+'" class="evidence-row"><span>'+signed(r.delta)+'</span>'+
      r.arms.map(a=>'<span>'+value(a)+'</span>').join('')+'<span class="verdict '+r.outcome+'">'+decision(r.outcome)+'</span></button>';
  }).join('');
  const observed=m.fresh?'Fresh check · '+m.fresh.map(a=>a.rig+' '+a.forward+'/20').join(' · '):'No independent witness to recheck';
  return '<div class="inside bounds">'+header('Minimum repeatable edit','A 95% interval for the smallest move with more than 90% paired reversals on both simulated builds.',
    go('Back to search','discover','plain')+action('Save evidence','bound-json','download'))+
    '<div class="bound-run"><div><h3>Audit the editor source</h3><p>'+app.d.startY.toFixed(2)+' mm at X = '+app.d.postX+' mm · 0.25 mm grid · A and B</p></div>'+
    '<select id="boundBudget" aria-label="Release budget">'+[1200,4800,12000,20000].map(x=>'<option value="'+x+'" '+(x===(app.boundBudget??4800)?'selected':'')+'>'+fmt(x)+' releases</option>').join('')+
    '</select>'+action('Run fresh audit','certify','lock','primary')+'</div><div id="boundProgress" class="note" role="status"></div>'+
    '<div class="row bound-context"><h3>'+title+' · source '+mm(m.frozen.doc.startY)+'</h3><span class="mono note">Lock '+m.id.slice(0,12)+'</span></div>'+
    kpis([['Shortest eligible move',resolution],['Releases used',fmt(m.releases)],['Settings tested',m.rows.length+' / '+m.frozen.candidates.length]])+
    '<p>'+help+'</p><div class="bound-grid"><div class="evidence-table"><div class="evidence-head"><span>Edit</span><span>A · flips</span><span>B · flips</span><span>Evidence</span></div>'+
    matrix+'</div><div class="bound-side"><section class="panel stack" id="rowDetails">'+rowEvidence(row)+'</section>'+
    '<section class="stack"><h3>'+observed+'</h3><p>Only a consecutive run of exclusions can raise the lower endpoint. An unresolved setting keeps its place, even if later commands fail.</p>'+
    (m.accepted!==null?action('Open '+signed(m.accepted)+' edit','apply-bound','edit'):'')+
    (!stored?action('Return to recorded audit','bound-example'):'')+'</section></div></div>'+
    '<details class="twin-proof"><summary>How to interpret the interval</summary><p>The experiment fixes the menu and both model probabilities first. Success means the source reached its predicted gate and the edit reached the other gate. A failed or missing pair counts against the change.</p>'+
    '<p>Evidence accumulates after each pair. The lower test can exclude a move when one build is unreliable. The upper test discards its first three pairs per build and requires new evidence on both. It reserves 80 releases for a separate recheck.</p>'+
    '<p>The 95% coverage statement applies to one audit under independent, stable sampling. It does not apply across repeated runs selected for a favorable answer. The table shows raw frequencies, not separate confidence intervals.</p>'+
    link('Read the probability argument','frontier/PLAN.md')+'</details></div>';
}

const named={...strategies,discoveries:'Confirmed sites',swapped:'Swapped probes',frozen:'Original pair'};
const order=['contrast','median','binary','drift','random','uncertainty','disagreement','repeat'];
export function researchPage(app){
  const data=app.frontier.study,profile=app.profile??'C2',mode=app.cross??'';
  const h=data.holdout[profile],twins=data.holdout.C2.twins;
  const metrics=h.models,comparison=order.map(k=>[k,metrics[mode+k]]);
  const max=Math.max(...comparison.map(([,v])=>v.brier));
  const bars=comparison.map(([m,v])=>'<div class="method-row '+(m==='contrast'?'highlight':'')+'"><span>'+named[m]+'</span><i><b style="width:'+100*v.brier/max+'%"></b></i><span>'+loss(v.brier)+'</span><span>'+dec(100*v.accuracy,1)+'%</span><span>'+dec(v.rmse)+'</span></div>').join('');
  const policy=data.policies;
  const a=data.audit.groups;
  const sets=profile==='C2'?'Two hidden responses share each source. With their own probes, the active fit beats all three standard baselines. The simpler binary information criterion scores slightly lower, with an inconclusive difference.':
    'B uses the original solver and a single response. Here the active fit has higher error than all three standard baselines with their own probes.';
  const sub={'':'Fit and test each collection strategy with its own diagnostic.',
    'common-':'Give every fitted model the Contrast observation. This isolates the collection history but can change its input distribution.',
    'fixed-':'Keep the Contrast weights. Change only the observation given at test time.'}[mode];
  const controls=names=>'<div class="study-tabs controls">'+names+'</div>';
  const list=data.holdout.C2.models;
  return '<div class="inside research">'+header('Twin study','One paid diagnostic release per twin · 240 unseen layouts · simulation only',
    go('Original study','original','plain')+go('Transfer tests','transfer','outline')+go('Try the twin lab','twins','primary','fork'))+
    '<div class="study-mast">'+kpis([['C2 gate accuracy',dec(100*list.contrast.accuracy,1)+'%'],['C2 probability error',loss(list.contrast.brier)],['Identical-input floor',loss(twins.sourceFloor)],['Path error',mm(list.contrast.rmse)]])+'</div>'+
    '<p>'+fmt(twins.discordant)+' of '+fmt(twins.pairs)+' matched pairs reached different gates despite identical source tracks. A forecast forced to stay the same across each pair incurs at least a quarter of this disagreement rate in squared error.</p>'+
    '<section class="block"><div class="row study-options"><h3>Forecasts on unseen layouts</h3>'+
      controls(choice('dataset','C2',profile,'Twin rig C2')+choice('dataset','B',profile,'Original rig B'))+'</div>'+
    controls(choice('cross','',mode,'Own probe')+choice('cross','common-',mode,'Same probe')+choice('cross','fixed-',mode,'Same model'))+
    '<p class="subtle">'+sub+'</p>'+
    '<div class="method-row method-head"><span>Method</span><span>Lower is better</span><span>Brier</span><span>Accuracy</span><span>Path mm</span></div>'+bars+
    '<p>'+sets+'</p><p class="note">Brier is the mean squared error of a probability. Path error is the root mean squared lateral error at six stations. Lower is better for both.</p></section>'+
    '<div class="columns block"><section><h3>How far did the post move?</h3>'+
    rows(['C1 policy','Confirmed','Mean mm','Probe match'],order.map(k=>[named[k],policy[k].wins,dec(policy[k].meanMM),policy[k].probeMatches+' / 512']))+
    '<p>Each policy spent 30,720 releases. The active method matched the standard baselines in confirmations and used shorter successful moves. The last column counts identical probe choices with Contrast.</p></section>'+
    '<section class="stack"><h3>Do the measured responses matter?</h3>'+
    '<p>Swap the twin measurements and error rises from '+loss(list.contrast.brier)+' to '+loss(list.swapped.brier)+'. Training on confirmed sites alone gives '+loss(list.discoveries.brier)+'. The gate-only version uses the same probe and scores '+loss(list.binary.brier)+'.</p>'+
    '<h3>Can the shortest move be resolved?</h3><p>On 48 selected A/B layouts, the ordered audit resolved '+a.sequence.status.minimum+' minima with '+fmt(a.sequence.total)+' releases. Uniform error allocation resolved '+a.uniform.status.minimum+' with '+fmt(a.uniform.total)+'. A bounded interval or an empty set is reported separately.</p>'+
    '<div class="actions">'+go('Inspect an audit','bound','outline','pulse')+action('Study data','frontier-json','download')+'</div></section></div>'+
    '<section class="bound-entry"><div><h3>A probe that misled the learner</h3><p>On a selected setup, a 1.50 mm change in the diagnostic turned a confident miss into a confident correct forecast in 84 of 100 fresh blocks. Both observations predicted the same held-out move.</p></div>'+
      go('Inspect all 100','choice','outline','pulse')+'</section>'+
    '<div class="block"><h3>Reproduce the comparison</h3><div class="actions">'+link('Frozen protocol','frontier/PLAN.md')+link('Evidence and limits','frontier/README.md')+link('Submit a model','frontier/CHALLENGE.md')+
    '</div><pre>node frontier/verify.mjs frontier/results --replay</pre></div></div>';
}

export function correction(app){
  if(!app.frontier)return '';
  const repeated=app.frontier.replication;
  return '<div class="block"><div class="row study-options"><h3>Replication with separate random draws</h3>'+go('Twin study','study')+'</div>'+
    '<p>Some release streams in version 0.1 overlapped. The original study below remains available. The repeat gives every release its own block of random positions.</p>'+
    rows(['Policy','Original','Repeat','Repeat per 1,000'],['drift','pilot','uncertainty','disagreement','random'].map(k=>[
      policies[k],app.study.methods[k].confirmed,repeated.methods[k].confirmed,dec(repeated.methods[k].per1000)]))+
    '<p>Early screening with uncertainty found four more failures than Drift bracket in the replication. The paired interval spans zero.</p>'+
    link('See the correction and replication','frontier/README.md')+'</div>';
}
