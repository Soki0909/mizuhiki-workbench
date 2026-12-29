// 立体の結びの入れ物（knots/solid/<key>.bin）。本数ごとに、紐1本ずつの通り道をそのまま持つ。
// 求め方は knots/solid.mjs。長さの単位は紐の直径。
import {snug} from "./tight.mjs";

const plan=200, first=7, axes=[0,1,2];
/** 隣の点が1バイトの差に収まらないほど離れた所に、曲線上の点を足す。 */
const dense=points=>{
  const more=once(points);
  return more.length===points.length?points:dense(more);
};
const once=points=>points.flatMap((p,i)=>{
  const q=points[i+1];
  if(!q||Math.max(...axes.map(k=>Math.abs(q[k]-p[k])))<=.6)return [p];
  const a=points[i-1]??p, b=points[i+2]??q;
  return [p,axes.map(k=>(9*(p[k]+q[k])-a[k]-b[k])/16)];
});
/**
 * 本数1〜7ぶんを一つにまとめる。`made[n]`: [{bundle,closed,points}]（束ごとに、並び順）。
 * 先頭に点の数と始点、続けて隣の点との差を1バイトずつ置く。折り返しの頂点がずれると食い込むので、点は間引かない。
 */
export function encodeSolid(made){
  const bundles=made[1].length, head=[bundles,...made[1].map(l=>Number(l.closed))], steps=[];
  for(let n=1;n<=first;n++)for(const {points} of made[n]){
    const at=dense(points).map(p=>p.map(v=>Math.round(v*plan))).filter((p,i,all)=>!i||p.some((v,k)=>v!==all[i-1][k]));
    head.push(at.length,...at[0]);
    for(let i=1;i<at.length;i++)steps.push(...axes.map(k=>at[i][k]-at[i-1][k]));
  }
  if(head.some(v=>Math.abs(v)>32767)||steps.some(v=>Math.abs(v)>127))throw new Error("結びが大きすぎて、入れ物に収まりません。");
  const start=Int16Array.from(head), bytes=new Uint8Array(start.byteLength+steps.length);
  bytes.set(new Uint8Array(start.buffer));bytes.set(new Uint8Array(Int8Array.from(steps).buffer),start.byteLength);
  return bytes;
}
/** 指定の本数の紐を、[x,y,z] の並びで返す。閉じた紐は始点をもう一度持つ。 */
export function solidLanes(buffer,count){
  const [bundles]=new Int16Array(buffer,0,1), lanes=bundles*first*(first+1)/2, head=new Int16Array(buffer,0,1+bundles+4*lanes), steps=new Int8Array(buffer,head.byteLength);
  const from=bundles*count*(count-1)/2, entry=i=>head.subarray(1+bundles+4*i,5+bundles+4*i);
  let at=0;
  for(let i=0;i<from;i++)at+=3*(entry(i)[0]-1);
  return Array.from({length:count*bundles},(_,i)=>{
    const [m,...p]=entry(from+i), points=[p.map(v=>v/plan)];
    for(let j=1;j<m;j++)points.push(axes.map(k=>(p[k]+=steps[at++])/plan));
    return {closed:head[1+Math.floor(i/count)]===1,points};
  });
}
/**
 * 紐の直径に対する大きさ。束の紐は画面で touching 倍に描かれて触れ合うので（knots.mjs）、
 * その太さで食い込まない間隔に合わせる。
 */
export const solidScale=(count,diameter,touching)=>diameter*(count>1?touching:1)/snug;

/** 形の編集で一つの結びに使う点の数。作品全体の上限（domain.mjs）と検査の時間から決めた。 */
export const budget=4800;
/** 形の編集で扱える数まで点を減らす。曲がりの強い所に点を残し、線は元の点から `within`（紐の直径が1）より離れない。 */
export function lighten(lanes,most=budget){
  const away=(p,a,b)=>{const u=axes.map(k=>b[k]-a[k]),v=axes.map(k=>p[k]-a[k]),t=Math.max(0,Math.min(1,(u[0]*v[0]+u[1]*v[1]+u[2]*v[2])/(u[0]**2+u[1]**2+u[2]**2||1)));return Math.hypot(...axes.map(k=>v[k]-u[k]*t));};
  const thin=(points,within)=>{
    const kept=[points[0]];
    for(let i=0;i<points.length-1;){
      let j=i+1;
      while(j<points.length-1&&j-i<12&&points.slice(i+1,j+1).every(p=>away(p,points[i],points[j+1])<=within))j++;
      kept.push(points[j]);i=j;
    }
    return kept;
  };
  for(let within=.01;;within*=1.3){
    const light=lanes.map(l=>({...l,points:thin(l.points,within)}));
    if(light.reduce((sum,l)=>sum+l.points.length,0)<=most)return {lanes:light,within};
  }
}
