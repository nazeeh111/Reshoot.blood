import {labels,rigs} from './core.mjs';
import {capture} from './experiment.mjs';
import {icon} from './icons.mjs';

export async function replayCase(engine,entry,hashes){
  const {doc,site,samples}=entry;
  const result=[];
  for(const [i,row] of samples.entries()){
    const d=i?doc:{...doc,targetY:doc.startY};
    const shot=await capture(engine,d,rigs.A,site,row.seed,hashes,async()=>{});
    const r=shot.receipt.readout;
    if(r.gate!==row.gate||r.exitY!==row.exit||r.arrival!==row.arrival||!shot.receipt.control.ok)
      throw Error('Benchmark replay did not match the archived pair');
    result.push(shot);
  }
  return {source:result[0],take:result[1]};
}

const magnitude=e=>Math.abs(e.doc.targetY-e.doc.startY);
const bucket=e=>Math.min(3,Math.ceil(magnitude(e)/3)-1);
export function caseBrowser(catalog,filter=-1,start=0){
  const all=catalog.entries;
  const counts=[0,1,2,3].map(i=>all.filter(r=>bucket(r)===i).length);
  const visible=filter<0?all:all.filter(r=>bucket(r)===filter);
  const end=Math.min(start+10,visible.length);
  const bars=counts.map((n,i)=>'<button class="case-bar" aria-pressed="'+(filter===i)+'" data-filter="'+i+'"><span>'+n+'</span><b style="height:'+Math.max(1,Math.round(42*n/Math.max(...counts)))+'px"></b><small>'+(i*3)+'–'+(3+3*i)+' mm</small></button>').join('');
  const rows=visible.slice(start,end).map(entry=>{
    const d=entry.doc.targetY-entry.doc.startY;
    return '<button class="case-row" data-action="case" data-value="'+entry.id+'"><span>Board '+entry.id+'</span>'+
      '<span class="mono">'+(d>0?'+':'')+d.toFixed(2)+' mm</span><span class="mono">'+labels[entry.samples[0].gate]+' → '+labels[entry.samples[1].gate]+'</span>'+
      '<span class="mono">'+entry.forward+'/20</span>'+icon('right')+'</button>';
  }).join('');
  const pages='<div class="row pager"><button data-page="'+(start-10)+'" '+(start===0?'disabled':'')+'>Previous</button><span class="note">'+(start+1)+'–'+end+' of '+visible.length+'</span><button data-page="'+end+'" '+(end>=visible.length?'disabled':'')+'>Next</button></div>';
  return '<p>Each row opens the first confirmed-direction pair for that layout. Each distance is the nominated edit within that search budget.</p>'+
    '<div class="row"><span class="note">Edit size · 3 mm bands</span><button data-filter="-1" aria-pressed="'+(filter<0)+'">All edits</button></div>'+
    '<div class="case-bars">'+bars+'</div><div class="rows">'+rows+'</div>'+pages;
}
