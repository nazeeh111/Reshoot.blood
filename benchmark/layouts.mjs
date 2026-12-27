import {defaultEdit, mix, random, round} from '../studio/core.mjs';

// Exogenous test scene generator. Both launch orientations occur. Test
// layouts vary the approach, slope, horizon, threshold and build errors.
export function layout(namespace,campaign,id){
  const seed=mix(namespace,campaign,id,'layout');
  const r=random(seed);
  const pick=(lo,hi)=>lo+Math.floor(r()*(hi-lo+1));
  const side=r()<.5?1:-1;
  const chuteY=pick(-8,8);
  const postX=pick(181,258);
  const startY=chuteY+side*pick(58,161)/4;
  const splitY=chuteY-side*pick(19,50);
  const acceleration=pick(760,970);
  const doc={...defaultEdit, title:'Board '+campaign+' · '+id,postX,chuteY,startY,targetY:startY,
    splitY,acceleration};
  const site={bank:round(r()*36-18),kick:round(r()*3.4-1.7)};
  return {id:campaign+'-'+id,seed,doc,site};
}
