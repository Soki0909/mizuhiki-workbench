const key="mizuhiki-viewport-v1";
const bounded=(n,limit)=>Number.isFinite(n)&&Math.abs(n)<=limit;
const vector=(value,size,limit)=>Array.isArray(value)&&value.length===size&&value.every(n=>bounded(n,limit));
export const validViewportRevision=value=>typeof value==="string"&&/^[0-9a-f]{32}$/.test(value);
const coordinateLimit=1_000_000;

export function readViewport(storage,revision){
  if(!validViewportRevision(revision))return null;
  try{
    const value=JSON.parse(storage.getItem(key));
    if(value?.revision!==revision)return null;
    const {camera,bounds}=value;
    if(!vector(camera?.angles,2,360)||Math.abs(camera.angles[1])>90||
      !vector(camera.pan,2,coordinateLimit)||!Number.isFinite(camera.zoom)||camera.zoom<.55||camera.zoom>3.5||
      !vector(bounds?.origin,3,coordinateLimit)||!vector(bounds.halfExtents,3,coordinateLimit)||
      bounds.halfExtents.some(n=>n<=0)||!bounded(bounds.radius,coordinateLimit)||bounds.radius<=0)return null;
    return {camera,bounds};
  }catch{return null;}
}

export function rememberViewport(storage,revision,camera,bounds){
  if(!validViewportRevision(revision)||!bounds)return;
  const snapshot=JSON.stringify({revision,camera,bounds});
  if(storage.getItem(key)!==snapshot)storage.setItem(key,snapshot);
}
