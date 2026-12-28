import {stream} from '../studio/streams.mjs';
import {showcase} from '../studio/apparatus.mjs';
import {certify} from '../studio/certificate.mjs';
import {readJSON} from '../benchmark/io.mjs';
import {summarizeBounds} from './analysis.mjs';
export const extract=result=>({
  lock:result.id,receipt:result.receipt,status:result.status,lower:result.lower,upper:result.upper,
  accepted:result.accepted,releases:result.releases,replicated:result.fresh?.every(r=>r.confirmed)??false,
  fresh:result.fresh?.map(r=>r.forward)??null
});
export async function auditStudy(e,lab,cfg,hashes,log){
  const r=i=>stream(cfg.caseNamespace*1024+i,7)();
  const archive=readJSON('studio/data/cases.json').entries;
  const sample=archive.map((a,i)=>[a,r(i)]).sort((x,y)=>x[1]-y[1]).slice(0,cfg.certificateCases);
  const data=[];
  for(const [j,[c]] of sample.entries()){
    const row={caseId:c.id};
    for(const kind of ['sequence','uniform']){
      const options={doc:c.doc,site:c.site,namespace:cfg.caseNamespace+j,hashes,budget:cfg.auditBudget,kind};
      const out=await certify(e,lab,options,async lock=>log({type:'auditLock',caseId:c.id,...lock}));
      row[kind]=extract(out);
      const {rows,fresh}=out;
      log({type:'audit',caseId:c.id,kind,...row[kind],rows,repeat:fresh});
    }
    data.push(row);
  }
  const options={doc:readJSON('experiments/grazing-contact/experiment.json'),site:showcase,
    namespace:cfg.exampleNamespace,hashes,budget:cfg.auditBudget};
  const example=await certify(e,lab,options,async lock=>log({type:'exampleLock',...lock}));
  log({type:'example',receipt:example.receipt});
  return {data,example,summary:{...summarizeBounds(data),example:extract(example)}};
}
