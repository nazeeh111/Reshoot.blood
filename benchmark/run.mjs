import {mkdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {campaign} from './probe.mjs';
import {fit,featureNames} from '../studio/learning.mjs';
import {evaluate} from './transfer.mjs';
import {engine,ledger,sha,protocol,fingerprints,json} from './io.mjs';
import {compare} from './analysis.mjs';
import {baselineN,pairsN,stepMM} from '../studio/search.mjs';

const out=process.argv[2]??'build/study';
const smoke=process.argv.includes('--smoke');
const e=engine();
const spec=smoke?{...protocol,campaigns:2,releasesPerCampaign:240,test:protocol.development,
  transfer:719,transferLayouts:5,transferTargetsPerLayout:4,transferRepeatsPerTarget:2}:protocol;
const constants={controls:baselineN,confirmationPairs:pairsN,stepMM,radiusMM:12,
  maxProbeLocations:4,confidenceFloor:.9,minForward:19,minScreenFlipsOfThree:3,referenceRollsCommon:912};
for(const [field,value] of Object.entries(constants))if(spec[field]!==value)throw Error('Protocol mismatch '+field);
if(spec.budgetFamilyCeiling!==2100||spec.campaigns*spec.policies.length*
  Math.floor(spec.releasesPerCampaign/(spec.controls+spec.minScreenFlipsOfThree+2*pairsN))>2100)
  throw Error('Confirmation family exceeds the bound');
mkdirSync(out,{recursive:true});
const before={spec,files:fingerprints(),smoke};
const lock=join(out,'lock.json');
json(lock,before);
const lockId=sha(readFileSync(lock));
const receipts={},models={},results={};
for(const method of spec.policies){
  const log=ledger(out,method);
  log.push({kind:'start',method,lockId});
  results[method]=[];
  const data=[];
  for(let i=0;i<spec.campaigns;i++){
    const {summary,wins,training}=campaign(e,spec.test,i,method,spec.releasesPerCampaign,log.push);
    if(summary.total!==spec.releasesPerCampaign)throw Error('Incomplete trial count');
    log.push({kind:'end',...summary});
    results[method].push({summary,wins});
    data.push(...training);
    console.log(method,i,summary.wins,'of',summary.attempts,'confirmed');
  }
  receipts[method]=log.done();
  models[method]=fit(e,data);
  if(method==='drift')models.confirmedOnly=fit(e,data,true);
}
const modelFile=join(out,'weights.json');
json(modelFile,{featureNames,models});
const testLog=ledger(out,'holdout');
testLog.push({kind:'test-start',lockId,weights:sha(readFileSync(modelFile))});
const holdout=evaluate(e,spec.transfer,models,spec.transferLayouts,
  spec.transferTargetsPerLayout,spec.transferRepeatsPerTarget,testLog.push);
receipts.holdout=testLog.done();
const summary=compare(spec,results,holdout);
if(JSON.stringify(before.files)!==JSON.stringify(fingerprints()))throw Error('Inputs changed during acquisition');
json(join(out,'campaigns.json'),results);
json(join(out,'held-out.json'),holdout);
json(join(out,'summary.json'),{evidence:'simulation',lockId,smoke,spec,receipts,...summary});
console.table(summary.methods);
console.table(summary.generalization.B);
