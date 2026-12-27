import {digest} from './core.mjs';

// Persist a bounded history locally, or keep the entire session in memory
// when private browsing disables storage. No user footage leaves the tab.
export function journal(){
  const key='reshoot/takes/v1',head='reshoot/lock/v1';
  let memory=[],durable=true,warning='',pending=null;
  try{
    const raw=localStorage.getItem(key);
    if(raw!==null){
      const list=JSON.parse(raw);
      if(!Array.isArray(list)||!list.every(v=>v?.receipt?.frozen?.doc&&typeof v.receiptHash==='string'))throw Error('Invalid history');
      memory=list.slice(0,24);
    }
    const lock=localStorage.getItem(head);
    if(lock!==null){
      const entry=JSON.parse(lock);
      // A prior capture may have finished writing the receipt before a
      // tab closed. Never reacquire automatically to repair a pending lock.
      if(!memory.some(t=>t.receipt.id===entry.id))pending=entry;
    }
  }catch{
    durable=false;
    warning='Local history is unavailable. This tab will keep takes in memory.';
  }
  const write=(name,value)=>{
    if(!durable)return;
    try{localStorage.setItem(name,JSON.stringify(value))}
    catch{durable=false;warning='Storage full. Export your take before closing this tab.'}
  };
  return {
    get warning(){return warning},get durable(){return durable},get pending(){return pending},
    get takes(){return memory},
    async persist(rec){
      if(await digest(rec.frozen)!==rec.id)throw Error('Prediction digest mismatch');
      pending=rec;
      write(head,rec);
    },
    finish(entry){
      if(entry){
        memory=[entry,...memory.filter(v=>v.receiptHash!==entry.receiptHash)].slice(0,24);
        write(key,memory);
      }
      pending=null;
      if(durable)try{localStorage.removeItem(head)}catch{durable=false}
    }
  };
}

export function download(name,data,type='application/json'){
  const blob=data instanceof Blob?data:new Blob([typeof data==='string'?data:JSON.stringify(data,null,2)+'\n'],{type});
  const link=document.createElement('a');
  const url=URL.createObjectURL(blob);
  link.href=url;link.download=name;document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}

export function clipPlayer(file){
  if(file.size>500*1024*1024)throw Error('Select a clip smaller than 500 MB');
  const video=document.createElement('video');
  video.muted=true;video.playsInline=true;video.preload='auto';
  const url=URL.createObjectURL(file);
  video.src=url;
  return new Promise((resolve,reject)=>{
    video.addEventListener('loadeddata',()=>resolve(video),{once:true});
    video.addEventListener('error',()=>{URL.revokeObjectURL(url);reject(Error('The browser cannot decode this video'))},{once:true});
  });
}
