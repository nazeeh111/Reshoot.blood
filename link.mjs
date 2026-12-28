import {openTwins,runProbe,runTarget} from './twins.mjs';

// Link fields specify a deterministic public simulation and the complete
// saved-record digest. Rebuild the record before displaying a result.
export function twinHash(record){
  const p=record.probe.frozen,t=record.test.frozen;
  return '#replay='+[t.index+1,p.target,t.target,t.rep+1,record.receipt].join(',');
}
export async function readTwinLink(engine,lab,catalog,hash){
  const malformed='Invalid twin replay link. Open a saved JSON record or choose a layout.';
  if(typeof hash!=='string'||hash.length>105||
    !/^#replay=[1-9]\d{0,2},-?\d{1,2}(?:\.\d{1,2})?,-?\d{1,2}(?:\.\d{1,2})?,[1-3],[a-f0-9]{64}$/.test(hash))
    throw Error(malformed);
  const [layout,probeY,targetY,rep,receipt]=hash.slice(8).split(',');
  const t=openTwins(engine,lab,catalog,Number(layout)-1);
  const q=Number(probeY),y=Number(targetY);
  if((q!==t.doc.startY&&!t.probes.includes(q))||!t.targets.includes(y))throw Error(malformed);
  // Deterministic verification only. No writes to the capture journal.
  const replay=async()=>{};
  const probe=await runProbe(t,catalog,q,replay);
  const result=await runTarget(t,probe,y,Number(rep)-1,replay);
  if(result.record.receipt!==receipt||twinHash(result.record)!==hash)
    throw Error('Replay failed verification. The link or study may have changed.');
  return {t,probe,result};
}
