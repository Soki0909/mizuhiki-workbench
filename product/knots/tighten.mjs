// ゆるめた型（traces/<key>.json）を、束の幅いっぱいまで詰めた「締めた姿」にする。
// 交差の順序と上下は変えずに線を短くする計算で、力や紐の硬さは扱わない。見た目を確かめるための形で、
// 実物を締めた寸法ではない。
//   node product/knots/tighten.mjs [key…]
import {readFile,writeFile} from "node:fs/promises";
import {arcLengths,projectedCrossings} from "../../experiments/awaji/geometry.mjs";
import {visitsOf,curve} from "../src/weave.mjs";
import {knotTypes} from "../src/knots.mjs";
import {drawings} from "./drawings.mjs";
import {resample,symmetrise,signature,close} from "./draw.mjs";

const unit=400;
const EASE=Number(process.env.EASE??.15);
const file=new URL("shapes/tight.json",import.meta.url);
/** Length in band widths, plus a price for every place where a band one unit wide would not fit. */
function cost(lines,strands,spans,ease){
  const arcs=lines.map(arcLengths), visits=lines.map(()=>[]);
  let sum=0;
  const need=(width,k=40)=>{if(width<1)sum+=k*(1/Math.max(width,.05)-1)**2;};
  const direction=(line,i)=>{const k=Math.min(line.length-2,Math.floor(i)), a=line[k], b=line[k+1], d=Math.hypot(b[0]-a[0],b[1]-a[1]);return [(b[0]-a[0])/d,(b[1]-a[1])/d];};
  const along=(k,i)=>{const f=Math.floor(i);return arcs[k][f]+(arcs[k][Math.min(f+1,arcs[k].length-1)]-arcs[k][f])*(i-f);};
  const shown=(k,i)=>strands[k].closed||(i>=spans[k][0]&&i<=spans[k][1]);
  for(const h of projectedCrossings(lines)){
    if(!shown(h.a,h.i)||!shown(h.b,h.j))continue;
    const u=direction(lines[h.a],h.i), v=direction(lines[h.b],h.j), sine=Math.max(.1,Math.abs(u[0]*v[1]-u[1]*v[0]));
    need(sine/.8,10);
    visits[h.a].push([along(h.a,h.i),.5/sine]);visits[h.b].push([along(h.b,h.j),.5/sine]);
  }
  lines.forEach((line,k)=>{
    const {closed,tuck}=strands[k], list=visits[k].sort((a,b)=>a[0]-b[0]), total=arcs[k].at(-1), last=line.length-1;
    sum+=total;
    list.forEach((v,i)=>{const next=list[i+1]??(closed?[list[0][0]+total,list[0][1]]:null);if(next)need((next[0]-v[0])/(v[1]+next[1]));});
    if(!closed&&list.length)for(const end of [list[0][0]-list[0][1],total-list.at(-1)[0]-list.at(-1)[1]])need(end/(tuck?.3:1.1));
    let previous=null;
    for(let i=closed?0:2;i<(closed?last:last-1);i++){
      const get=j=>closed?line[((j%last)+last)%last]:line[j], p=get(i-2),q=get(i),r=get(i+2), ux=q[0]-p[0],uy=q[1]-p[1],vx=r[0]-q[0],vy=r[1]-q[1];
      const turn=2*(ux*vy-uy*vx)/(Math.hypot(ux,uy)*Math.hypot(vx,vy)*Math.hypot(r[0]-p[0],r[1]-p[1])||1);
      need(1.75/Math.max(Math.abs(turn),1e-6),4);
      if(previous!==null)sum+=ease*((turn-previous))**2;
      previous=turn;
    }
  });
  // Stretches lying side by side.
  for(let a=0;a<lines.length;a++)for(let b=a;b<lines.length;b++){
    const p=lines[a],q=lines[b],stride=2;
    for(let i=stride;i<p.length-stride;i+=stride)for(let j=a===b?i+8:stride;j<q.length-stride;j+=stride){
      const dx=p[i][0]-q[j][0], dy=p[i][1]-q[j][1], here=Math.hypot(dx,dy);
      if(here>1||!shown(a,i)||!shown(b,j))continue;
      const apart=Math.abs(arcs[a][i]-arcs[b][j]);
      if(a===b&&Math.min(apart,strands[a].closed?arcs[a].at(-1)-apart:apart)<1.8)continue;
      const u=direction(p,i), v=direction(q,j), cos=Math.abs(u[0]*v[0]+u[1]*v[1]);
      if(cos>.85)need(here,8);
    }
  }
  return sum;
}
export function tighten(trace,d,{rounds=40000}={}){
  const {strands}=trace, n=Math.max(120,Math.min(240,Math.ceil(Math.max(...strands.map(s=>s.visits.length))*6/60)*60));
  const band=5*1.125*trace.fill[5], raw=strands.map(s=>curve(s.points,s.closed,12));
  const cuts=strands.map((s,k)=>s.tuck?s.tuck.map(c=>c*12/(raw[k].length-1)):[0,0]);
  const {paths:start,images}=symmetrise(raw.map((line,k)=>resample(line,n,strands[k].closed).map(p=>p.map(v=>v/band))),d.symmetry,strands);
  const inside=strands.map((s,k)=>({...s,tuck:s.tuck?cuts[k].map(c=>c*(n-1)):undefined})), spans=inside.map(s=>[s.tuck?.[0]??0,n-1-(s.tuck?.[1]??0)]);
  const code=signature(visitsOf(inside,close(start,strands),1)), value=list=>cost(close(list,strands),strands,spans,EASE);
  let seed=11;const random=()=>(seed=(seed*16807)%2147483647)/2147483647;
  let best=start, score=value(start), reach=.8;
  const first=score;
  for(let r=1;r<=rounds;r++){
    let trial;
    if(r%8===0){const k=1-.02*random()*(random()<.8?1:-1), t=1-.02*random()*(random()<.6?1:-1);trial=best.map(line=>line.map(([x,y])=>[x*k,y*(d.symmetry?.startsWith("spin")?k:t)]));}
    else{
      const k=Math.floor(random()*best.length), at=random()*n, spread=n*(.008+random()**2*.09), a=random()*2*Math.PI, far=reach*random();
      trial=best.map(line=>line.map(p=>[...p]));
      for(let i=Math.floor(at-3*spread);i<=at+3*spread;i++){
        const j=strands[k].closed?((i%n)+n)%n:i;
        if(j<0||j>=n)continue;
        const w=Math.exp(-(((i-at)/spread)**2)/2);
        for(const [m,o,e] of images(k,j,[Math.cos(a)*far*w,Math.sin(a)*far*w])){trial[m][o][0]+=e[0];trial[m][o][1]+=e[1];}
      }
    }
    const s=value(trial);
    if(s<score&&signature(visitsOf(inside,close(trial,strands),1))===code){best=trial;score=s;}
    if(r%(rounds/15)===0){
      reach*=.8;
      // Bumps bunch the samples up; spread them out again unless symmetry ties them to a place.
      const even=best.map((line,k)=>resample(close([line],[strands[k]])[0],n,strands[k].closed));
      if(signature(visitsOf(inside,close(even,strands),1))===code){const v=value(even);if(v<score*1.02){best=even;score=v;}}
    }
  }
  // Rounding can put a crossing exactly on a point, where it is lost; another size moves it off.
  for(let k=0;k<20;k++){
    const lines=best.map(line=>line.map(p=>p.map(v=>Math.round(v*unit*(1+k*.0007)))));
    const made=strands.map((s,k)=>({...(s.closed&&{closed:true}),...(s.tuck&&{tuck:inside[k].tuck.map(c=>Math.round(c*100)/100)}),
      sides:s.visits.map(v=>v.endsWith("+")?"O":"U").join(""),points:lines[k].flat()}));
    if(signature(visitsOf(made,close(lines,strands),1))!==signature(strands.map(s=>s.visits.map(v=>({label:v.slice(0,-1)})))))continue;
    console.log(trace.id,first.toFixed(1),"→",score.toFixed(1));
    return {strands:made};
  }
  throw new Error(trace.id+": 交差の順序が型と変わりました。");
}
// 蝶と片わなは、輪を残したまま中央だけを締める結びで、線を短くする計算では輪がつぶれる。
const apart=new Set(["chou","katawana"]), only=process.argv.slice(2);
let table={};
try{table=JSON.parse(await readFile(file,"utf8"));}catch{}
const parts=process.env.TIGHT_PART;
for(const d of drawings){
  if(apart.has(d.key)||only.length&&!only.includes(d.key))continue;
  const trace=JSON.parse(await readFile(new URL("traces/"+d.key+".json",import.meta.url),"utf8")), made=tighten(trace,d,{rounds:Number(process.env.ROUNDS??40000)});
  if(parts)await writeFile(parts+"/"+d.key+".json",JSON.stringify(made));
  table[d.key]=made;
}
if(!parts)await writeFile(file,JSON.stringify(Object.fromEntries(knotTypes.filter(t=>table[t.key]).map(t=>[t.key,table[t.key]])))+"\n");
