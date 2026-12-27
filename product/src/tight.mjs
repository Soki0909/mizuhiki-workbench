// 締めた姿の入れ物（knots/tight/<key>.bin）。本数ごとに、束の中心線と、紐1本ずつの高さを持つ。
// 求め方は knots/tighten.mjs。長さの単位は紐の直径で、ここでは形を変えない。
import {lanesOf} from "./weave.mjs";

/** 保存の丸めで、中心どうしは直径のこの割合まで近づきうる。描く紐はこの太さにして、重ならないようにする。 */
export const snug=.955;
const plan=400, rise=40, first=7;
/** The same curve through `m` evenly spaced points: half as many are stored as are drawn. */
function through(line,m,closed){
  const last=line.length-1, at=i=>closed?line[(i+last)%last]:line[Math.max(0,Math.min(last,i))];
  return Array.from({length:m},(_,k)=>{
    const x=k*last/(m-1), i=Math.min(last-1,Math.floor(x)), t=x-i, [a,b,c,d]=[at(i-1),at(i),at(i+1),at(i+2)];
    return b.map((v,j)=>v+.5*t*(c[j]-a[j]+t*(2*a[j]-5*v+4*c[j]-d[j]+t*(3*(v-c[j])+d[j]-a[j]))));
  });
}
const half=line=>Math.ceil((line.length-1)/2)+1;
/** 本数1〜7ぶんを一つにまとめる。`made[n]`: {lines, heights（紐ごと）, closed}。 */
export function encode(made){
  const bundles=made[1].lines.length, head=[bundles,...made[1].closed.map(Number)], chunks=[];
  for(let n=1;n<=first;n++){
    head.push(...made[n].lines.map(half));
    made[n].lines.forEach((line,b)=>chunks.push(Int16Array.from(through(line,half(line),made[n].closed[b]).flatMap(p=>p.map(v=>Math.round(v*plan))))));
    made[n].heights.forEach((h,i)=>chunks.push(Int8Array.from(through(h.map(v=>[v]),half(h),made[n].closed[Math.floor(i/n)]).map(([v])=>Math.max(-127,Math.min(127,Math.round(v*rise)))))));
  }
  // Plans first, so that they stay aligned to two bytes.
  const parts=[new Int16Array(head),...chunks.filter(c=>c instanceof Int16Array),...chunks.filter(c=>c instanceof Int8Array)];
  const bytes=new Uint8Array(parts.reduce((s,c)=>s+c.byteLength,0));
  let at=0;
  for(const c of parts){bytes.set(new Uint8Array(c.buffer,c.byteOffset,c.byteLength),at);at+=c.byteLength;}
  return bytes;
}
/** Cords of the tightened knot as lists of [x,y,z], one diameter thick, and which of them are closed. */
export function tightLanes(buffer,count){
  const [bundles]=new Int16Array(buffer,0,1), info=new Int16Array(buffer,0,1+bundles+first*bundles), closed=Array.from(info.slice(1,1+bundles),Boolean);
  const points=(n,b)=>info[1+bundles+(n-1)*bundles+b];
  let at=info.byteLength, start=0, heights=0;
  for(let n=1;n<=first;n++){if(n===count)start=at;for(let b=0;b<bundles;b++)at+=points(n,b)*4;}
  for(let n=1;n<=first;n++){if(n===count)heights=at;for(let b=0;b<bundles;b++)at+=points(n,b)*n;}
  const lanes=[];
  for(let b=0;b<bundles;b++){
    const m=points(count,b), flat=new Int16Array(buffer,start,m*2), fine=2*m-1, line=through(Array.from({length:m},(_,i)=>[flat[2*i]/plan,flat[2*i+1]/plan]),fine,closed[b]);
    start+=m*4;
    for(const lane of lanesOf(line,line.map(()=>0),closed[b],count,1)){
      const h=through(Array.from(new Int8Array(buffer,heights,m),v=>[v/rise]),fine,closed[b]);heights+=m;
      lane.forEach((p,i)=>{p[2]=h[i][0];});
      lanes.push({points:lane,closed:closed[b]});
    }
  }
  return lanes;
}
