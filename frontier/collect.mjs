import {mean,round} from '../studio/core.mjs';
import {stream} from '../studio/streams.mjs';
import {board,axis,draw,stage,trial} from '../studio/twinrig.mjs';
import {choose,design,calibrate,nominate,flip} from '../studio/probing.mjs';
import {fitMotion,forecastMotion,trainingRow,track} from '../studio/motion.mjs';

const check=(v,m)=>{if(!v)throw Error(m)};
const team=(doc,site,domain,index,profile)=>(
  profile==='B'?[0]:[-1,1]).map(sleeve=>({doc,site,domain,index,profile,sleeve}));
function context(e,doc,profile){
  const plan=design(e,doc,axis(profile));
  const strip=({targetY,confidence})=>[targetY,confidence];
  return {plan,lock:{doc,profile,predicted:plan.predicted,probes:plan.probes.map(strip),targets:plan.targets.map(strip)}};
}
function record(e,lab,w,phase,target,rep,path=false) {
  const row=trial(e,lab,w,phase,target,rep,path?'path':false);
  const {key,readout}=row;
  check(readout.gate===1||readout.gate===2,'Censored trial. Study halted without exclusions.');
  return {target,key,readout,...(path?{path:track(w.doc,row.obs.trace)}:{})};
}
export function probeFeatures(method,shot,predicted){
  const target=shot.target;
  return {target,flip:flip(shot.readout,predicted),...(method==='binary'?{}:{exitY:shot.readout.exitY})};
}
export function verifyControls(rows,expected){
  check(rows.length===8&&rows.every(t=>t.readout.gate===expected),'Unexpected source reversal');
}
export function verifySplit(config,generate=board){
  const seen=new Set();
  for(const [domain,n] of [[config.trainDomain,config.trainLayouts],[config.testDomain,config.testLayouts]]){
    for(let i=0;i<n;i++){
      const {doc:d}=generate(domain,i);
      const key=[d.postX,d.chuteY,d.startY,d.splitY,d.acceleration].join('/');
      check(!seen.has(key),'Duplicate physical geometry');
      seen.add(key);
    }
  }
  return seen.size;
}
export function train(e,lab,config,log) {
  const {policies,trainLayouts,trainDomain:domain}=config;
  const methods=Object.fromEntries(policies.map(id=>[id,{rows:[],confirmed:[],results:[]}]));
  for(let i=0;i<trainLayouts;i++){
    const {doc,site}=board(domain,i);
    const {plan,lock}=context(e,doc,'C1');
    log({type:'menu',i,...lock});
    const randomizer=stream(draw(domain,i,stage.design,0,1));
    const candidates=plan.targets.map(c=>[c.targetY,randomizer()]).sort((a,b)=>a[1]-b[1]);
    const matched=team(doc,site,domain,i,'C1').map(w=>{
      const s=w.sleeve;
      // All methods pay for these controls, even though their exogenous
      // draws are coupled and identical rows are stored only once.
      const base=Array.from({length:config.controls},(_,j)=>record(e,lab,w,'baseline',doc.startY,j));
      const calibration=calibrate(e,doc,base.map(t=>t.readout));
      verifyControls(base,plan.predicted);
      const uniform=stream(draw(domain,i,stage.design))();
      const questions=Object.fromEntries(policies.map(m=>[m,choose(e,doc,plan,calibration,m,uniform)]));
      log({type:'controls',i,s,base,questions});
      return {w,s,base,calibration,questions};
    });
    check(JSON.stringify(matched[0].base)===JSON.stringify(matched[1].base),'Unexpected material signal in source');
    const coin=stream(draw(domain,i,stage.order),2);
    const order=Array.from({length:config.confirmationPairs},()=>coin()<.5?[0,1]:[1,0]);
    for(const x of matched){
      const {w,s,questions,calibration}=x;
      const history={},choices={};
      for(const method of policies){
        const shot=record(e,lab,w,'probe',questions[method],0);
        const probe=probeFeatures(method,shot,plan.predicted);
        history[method]={probe,shot};
        const decision=nominate(doc,plan,calibration,probe);
        const support=candidates.filter(([y])=>y!==decision.target).slice(0,config.supportShots).map(x=>x[0]);
        choices[method]={...decision,support};
      }
      log({type:'nomination',i,s,history,choices,order});
      Object.assign(x,{history,choices});
    }
    // Both nominations and both sets of commands are committed before
    // touching the paired confirmation stream.
    for(const {w,s,base,history,choices,calibration,questions} of matched){
      for(const method of policies){
        const {probe}=history[method],{target,distance,support}=choices[method];
        const audit=[],labelled=[];
        let forward=0;
        for(const [j,orderRow] of order.entries()){
          const byArm=[];
          for(const arm of orderRow){
            const shot=record(e,lab,w,'confirm',arm?target:doc.startY,j,arm===1);
            audit.push(shot);byArm[arm]=shot;
          }
          labelled.push(byArm[1]);
          forward+=+(byArm[0].readout.gate===plan.predicted&&flip(byArm[1].readout,plan.predicted));
        }
        const passed=forward>=config.requiredForward;
        const extra=support.map(y=>record(e,lab,w,'support',y,0,true));
        const cost=base.length+1+audit.length+extra.length;
        log({type:'result',i,s,method,audit,forward,passed,extra,cost});
        const output=methods[method];
        const rows=[[target,labelled],...extra.map(v=>[v.target,[v]])].map(([y,shots])=>
          trainingRow(doc,calibration,probe,y,shots,plan.predicted));
        output.rows.push(...rows);
        if(passed)output.confirmed.push(...rows);
        output.results.push({i,s,forward,passed,distance,utility:passed?12.25-distance:0,cost,probe:questions[method]});
      }
    }
  }
  const weights=Object.fromEntries(policies.map(m=>[m,fitMotion(methods[m].rows)]));
  weights.discoveries=fitMotion(methods.contrast.confirmed);
  const scores=Object.fromEntries(policies.map(m=>[m,methods[m].results]));
  return {weights,scores};
}

export function evaluate(e,lab,cfg,weights,write){
  const {policies,testLayouts,testDomain}=cfg;
  const evaluation={};
  for(const profile of ['C2','B']){
    const domain=profile==='C2'?testDomain:cfg.externalDomain;
    const results=[];
    for(let index=0;index<testLayouts;index++){
      const {doc,site}=board(testDomain,index);
      const {plan,lock}=context(e,doc,profile);
      write({type:'testMenu',index,...lock});
      const worlds=team(doc,site,domain,index,profile);
      const signed=worlds.map(w=>{
        const base=Array.from({length:cfg.controls},(_,j)=>record(e,lab,w,'baseline',doc.startY,j));
        const stats=calibrate(e,doc,base.map(b=>b.readout));
        verifyControls(base,plan.predicted);
        const uniform=stream(draw(domain,index,stage.design))();
        const queries=Object.fromEntries(policies.map(m=>[m,choose(e,doc,plan,stats,m,uniform)]));
        write({type:'query',index,profile,s:w.sleeve,base,queries});
        return {w,base,stats,queries};
      });
      if(worlds.length===2)check(JSON.stringify(signed[0].base)===JSON.stringify(signed[1].base),'Twins distinguished by controls');
      for(const x of signed){
        x.shots=Object.fromEntries(policies.map(m=>[m,record(e,lab,x.w,'probe',x.queries[m],0)]));
        x.probes=Object.fromEntries(policies.map(m=>[m,probeFeatures(m,x.shots[m],plan.predicted)]));
      }
      // Freeze both worlds together before any scored target is sampled.
      for(const [arm,x] of signed.entries()){
        const {stats,shots,probes,w}=x;
        const other=signed[1-arm]?.probes.contrast;
        x.forecasts=plan.targets.map(c=>{
          const target=c.targetY;
          const predict=(fit,input)=>forecastMotion(weights[fit],doc,stats,input,target);
          const forecasts={};
          for(const m of policies){
            forecasts[m]=predict(m,probes[m]);
            forecasts['common-'+m]=predict(m,probes.contrast);
            forecasts['fixed-'+m]=predict('contrast',probes[m]);
          }
          forecasts.discoveries=predict('discoveries',probes.contrast);
          if(other)forecasts.swapped=predict('contrast',other);
          const pA=mean(c.confidence.map(t=>t[1]));
          forecasts.frozen={p:plan.predicted===1?1-pA:pA};
          return {target,forecasts};
        });
        write({type:'predictions',index,s:w.sleeve,profile,shots,forecasts:x.forecasts});
      }
      const outcomes=[];
      const losses=[];
      for(const x of signed){
        const data=[],metrics={};
        for(const {target,forecasts} of x.forecasts){
          for(let j=0;j<cfg.testReplicates;j++){
            const shot=record(e,lab,x.w,'outcome',target,j,true);
            const y=flip(shot.readout,plan.predicted);
            data.push(shot);
            for(const [m,{p,path}] of Object.entries(forecasts)){
              const loss=metrics[m]??={brier:0,errors:0,square:0};
              loss.brier+=(p-y)**2;
              loss.errors+=+((p>=.5)!==!!y);
              if(path)loss.square+=mean(path.map((v,i)=>(v-shot.path[i])**2));
            }
          }
        }
        write({type:'evaluation',index,profile,s:x.w.sleeve,data});
        outcomes.push(data);losses.push(metrics);
      }
      const n=outcomes[0].length;
      const metrics=Object.fromEntries(Object.keys(losses[0]).map(m=>[m,{
        brier:round(mean(losses.map(x=>x[m].brier))/n,10),
        error:round(mean(losses.map(x=>x[m].errors))/n,10),
        mse:m==='frozen'?null:round(mean(losses.map(x=>x[m].square))/n,8)
      }]));
      let discordant=0,separated=0,sourceGap=0;
      if(worlds.length===2){
        for(const [j,a] of outcomes[0].entries()){
          const b=outcomes[1][j];
          check(a.key===b.key&&a.target===b.target,'Unmatched twin target');
          discordant+=+(a.readout.gate!==b.readout.gate);
        }
        for(const [k,t] of signed[0].forecasts.entries()){
          const mate=signed[1].forecasts[k];
          sourceGap=Math.max(sourceGap,Math.abs(t.forecasts.repeat.p-mate.forecasts.repeat.p));
          separated+=Math.abs(t.forecasts.contrast.p-mate.forecasts.contrast.p)/plan.targets.length;
        }
        check(sourceGap===0,'Source-only predictions differ between twins');
      }
      results.push({index,metrics,n,queries:signed[0].queries,targets:plan.targets.length,discordant,separated:round(separated,8),sourceGap});
    }
    evaluation[profile]=results;
  }
  return evaluation;
}
