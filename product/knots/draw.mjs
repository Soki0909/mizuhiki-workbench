// 採点した線（drawings.mjs）を、対称で滑らかな型（traces/<key>.json）に整える。
// 交差の順序と上下は採点のまま変えない。束の入る余地が広がるように線を少しずつ動かし、
// 交差の並びが変わる動きは採らない。形は計算で整えたもので、実物の採寸ではない。
//   node product/knots/draw.mjs [--fill] [key…]   --fill は線を変えず、太さだけを測り直す
import {readFile,writeFile} from "node:fs/promises";
import {pathToFileURL} from "node:url";
import {arcLengths,projectedCrossings} from "../../experiments/awaji/geometry.mjs";
import {curve,visitsOf,weave} from "../src/weave.mjs";
import {knotTypes} from "../src/knots.mjs";
import {drawings,pathOf} from "./drawings.mjs";

const out=new URL("traces/",import.meta.url);
const round=v=>Number(v.toFixed(3));

/** Evenly spaced points; a closed line does not repeat its first point. */
export function resample(line,n,closed){
  const lengths=arcLengths(line), total=lengths.at(-1);
  let i=0;
  return Array.from({length:n},(_,k)=>{
    const s=total*k/(closed?n:n-1);
    while(i<line.length-2&&lengths[i+1]<s)i++;
    const t=Math.min(1,(s-lengths[i])/(lengths[i+1]-lengths[i]||1));
    return line[i].map((v,j)=>v+(line[i+1][j]-v)*t);
  });
}
/** Index maps under which a knot may repeat itself: which cord, and which sample, a sample goes to. */
function candidates(kind,n,strands){
  const closed=strands[0].closed, flips=kind.startsWith("turn")||kind.startsWith("spin")?["turn"]:["mirror"];
  if(strands.length===2)return [false,true].flatMap(reverse=>(closed?Array.from({length:n},(_,c)=>c):[0]).map(c=>
    ({flip:flips[0],angle:Math.PI,map:(k,i)=>[1-k,closed?((reverse?c-i:c+i)%n+n)%n:reverse?n-1-i:i],back:(k,i)=>[1-k,closed?((reverse?c-i:i-c)%n+n)%n:reverse?n-1-i:i]})));
  if(!closed)return [{flip:flips[0],angle:Math.PI,map:(k,i)=>[0,n-1-i]}];
  if(kind.startsWith("spin")){
    const fold=Number(kind.slice(4)), found=[];
    for(let m=1;m<fold;m++)for(const way of [1,-1])found.push({flip:"turn",fold,angle:way*2*Math.PI/fold,map:(k,i)=>[0,(i+n/fold*m)%n]});
    return found;
  }
  return Array.from({length:n},(_,c)=>({flip:flips[0],angle:Math.PI,map:(k,i)=>[0,((c-i)%n+n)%n]}))
    .concat(kind==="turn"&&n%2===0?[{flip:"turn",angle:Math.PI,map:(k,i)=>[0,(i+n/2)%n]}]:[]);
}
const turned=(p,a)=>[p[0]*Math.cos(a)-p[1]*Math.sin(a),p[0]*Math.sin(a)+p[1]*Math.cos(a)];
/** Average a drawing with its images. Returns the line and how to repeat a change on every image. */
export function symmetrise(lines,kind,strands){
  const n=lines[0].length, all=lines.flat(), c=[0,1].map(k=>all.reduce((s,p)=>s+p[k],0)/all.length);
  let paths=lines.map(line=>line.map(p=>[p[0]-c[0],p[1]-c[1]]));
  if(!kind)return {paths,images:(k,i,d)=>[[k,i,d]]};
  let best=null;
  for(const way of candidates(kind,n,strands)){
    let sx=0,sy=0;
    paths.forEach((line,k)=>line.forEach((p,i)=>{const [m,j]=way.map(k,i), q=paths[m][j];sx+=q[0]*p[0]-q[1]*p[1];sy+=q[0]*p[1]+q[1]*p[0];}));
    const axis=way.flip==="mirror"?Math.atan2(sy,sx):0;
    const image=way.flip==="mirror"?p=>[Math.cos(axis)*p[0]+Math.sin(axis)*p[1],Math.sin(axis)*p[0]-Math.cos(axis)*p[1]]:p=>turned(p,way.angle);
    let off=0;
    paths.forEach((line,k)=>line.forEach((p,i)=>{const [m,j]=way.map(k,i), q=image(p);off+=(q[0]-paths[m][j][0])**2+(q[1]-paths[m][j][1])**2;}));
    if(!best||off<best.off)best={off,way,axis,image};
  }
  const size=Math.sqrt(paths.flat().reduce((s,p)=>s+p[0]**2+p[1]**2,0));
  console.log("  symmetry",kind,(Math.sqrt(best.off)/size).toFixed(3));
  const {way,image,axis}=best, fold=way.fold??2;
  const images=(k,i,d)=>{const list=[[k,i,d]];for(let r=1;r<fold;r++){const [m,j]=way.map(k,i);k=m;i=j;d=image(d);list.push([k,i,d]);}return list;};
  const sum=paths.map(line=>line.map(()=>[0,0]));
  paths.forEach((line,k)=>line.forEach((p,i)=>{for(const [m,j,q] of images(k,i,p)){sum[m][j][0]+=q[0]/fold;sum[m][j][1]+=q[1]/fold;}}));
  // Stand the mirror line upright, keeping the drawing's own top.
  let stand=0;
  if(way.flip==="mirror"){stand=Math.PI/2-axis/2;while(stand>Math.PI/2)stand-=Math.PI;while(stand<=-Math.PI/2)stand+=Math.PI;}
  return {paths:sum.map(line=>line.map(p=>turned(p,stand))),images:(k,i,d)=>images(k,i,turned(d,-stand)).map(([m,j,q])=>[m,j,turned(q,stand)])};
}

export const signature=visits=>{const names=new Map();return visits.map(list=>list.map(({label})=>{if(!names.has(label))names.set(label,names.size+1);return names.get(label);}).join(" ")).join("/");};
/** Hidden stretches end between samples: every nearby choice that hides the same crossings, nearest first. */
function tucks(strands,lines,count,code){
  const tucked=strands.filter(s=>s.tuck), planned=tucked.map(s=>s.tuck), found=[];
  const set=change=>tucked.forEach((s,i)=>{s.tuck=planned[i].map((v,j)=>Math.max(.25,v+change[j]));});
  const near=tucked.length?Array.from({length:81},(_,i)=>[Math.floor(i/9)-4,i%9-4]).sort((a,b)=>Math.hypot(...a)-Math.hypot(...b)).map(c=>c.map(v=>v/2)):[[0,0]];
  for(const change of near){
    set(change);
    const visits=visitsOf(strands,lines,count);
    if(signature(visits)===code)found.push({visits,use:()=>set(change)});
  }
  found[0]?.use();
  return found;
}
export const close=(paths,strands)=>paths.map((p,k)=>strands[k].closed?[...p,p[0]]:p);

/** Lower is roomier: how thick a band the line takes at each tight place, and how evenly it bends. */
function tightness(lines,strands,spans,evenness){
  const arcs=lines.map(arcLengths), all=lines.flat(), centre=[0,1].map(k=>all.reduce((s,p)=>s+p[k],0)/all.length);
  const size=2*Math.sqrt(all.reduce((s,p)=>s+(p[0]-centre[0])**2+(p[1]-centre[1])**2,0)/all.length);
  const power=9, visits=lines.map(()=>[]);
  let sum=0;
  const need=width=>{sum+=(size/Math.max(width,size*.004)/20)**power;};
  const direction=(line,i)=>{const k=Math.min(line.length-2,Math.floor(i)), a=line[k], b=line[k+1], d=Math.hypot(b[0]-a[0],b[1]-a[1]);return [(b[0]-a[0])/d,(b[1]-a[1])/d];};
  const along=(k,i)=>{const f=Math.floor(i);return arcs[k][f]+(arcs[k][Math.min(f+1,arcs[k].length-1)]-arcs[k][f])*(i-f);};
  const shown=(k,i)=>strands[k].closed||(i>=spans[k][0]&&i<=spans[k][1]);
  for(const h of projectedCrossings(lines)){
    const seen=[shown(h.a,h.i),shown(h.b,h.j)];
    if(!seen[0]&&!seen[1])continue;
    const u=direction(lines[h.a],h.i), v=direction(lines[h.b],h.j);
    const sine=Math.max(.05,Math.abs(u[0]*v[1]-u[1]*v[0])), half=.5*(1+Math.sqrt(Math.max(0,1-sine*sine)))/sine;
    // Where a hidden end passes under something it needs room to come up again before its next crossing.
    if(seen[0]===seen[1]||!seen[0])visits[h.a].push([along(h.a,h.i),half,seen[0]]);
    if(seen[0]===seen[1]||!seen[1])visits[h.b].push([along(h.b,h.j),half,seen[1]]);
  }
  lines.forEach((line,k)=>{
    const list=visits[k].sort((a,b)=>a[0]-b[0]), total=arcs[k].at(-1), closed=strands[k].closed, n=line.length;
    list.forEach((v,i)=>{const next=list[i+1]??(closed?[list[0][0]+total,list[0][1],true]:null);if(next&&(v[2]||next[2]))need((next[0]-v[0])/(v[1]+next[1]+.2));});
    if(!closed&&list.length&&!strands[k].tuck){need(list[0][0]/(list[0][1]+.3));need((total-list.at(-1)[0])/(list.at(-1)[1]+.3));}
    const last=n-1, get=i=>closed?line[((i%last)+last)%last]:line[i];
    let previous=null;
    for(let i=closed?0:2;i<(closed?last:n-2);i++){
      const p=get(i-2),q=get(i),r=get(i+2), ux=q[0]-p[0],uy=q[1]-p[1],vx=r[0]-q[0],vy=r[1]-q[1];
      const turn=2*(ux*vy-uy*vx)/(Math.hypot(ux,uy)*Math.hypot(vx,vy)*Math.hypot(r[0]-p[0],r[1]-p[1])||1);
      sum+=(size*Math.abs(turn)/1.55/20)**power/6;
      if(previous!==null)evennessSum+=((turn-previous)*size)**2;
      previous=turn;
    }
  });
  // Stretches running side by side without crossing also need a band's width between them.
  for(let a=0;a<lines.length;a++)for(let b=a;b<lines.length;b++){
    const p=lines[a],q=lines[b], step=arcs[a].at(-1)/(p.length-1), stride=2;
    for(let i=stride;i<p.length-stride;i+=stride)for(let j=a===b?i+8:stride;j<q.length-stride;j+=stride){
      const d=(m,o)=>Math.hypot(p[m][0]-q[o][0],p[m][1]-q[o][1]), here=d(i,j);
      if(here>size*.3||here<step*1.5||!shown(a,i)||!shown(b,j))continue;
      if(a===b&&strands[a].closed&&p.length-j+i<10)continue;
      if(d(i-stride,j)>=here&&d(i+stride,j)>=here&&d(i,j-stride)>=here&&d(i,j+stride)>=here&&
        d(i-stride,j-stride)>=here&&d(i+stride,j+stride)>=here&&d(i-stride,j+stride)>=here&&d(i+stride,j-stride)>=here)need(here/1.08);
    }
  }
  const value=20*sum**(1/power)+evenness*evennessSum;
  evennessSum=0;
  return value;
}
let evennessSum=0;

function relax(paths,strands,images,{rounds=5000,evenness=.004,stay=0,spans}={}){
  const code=signature(visitsOf(strands,close(paths,strands),spans.count)), n=paths[0].length, size=Math.max(...paths.flat(2).map(Math.abs));
  let seed=7;const random=()=>(seed=(seed*16807)%2147483647)/2147483647;
  const start=paths, drift=list=>stay?stay*list.reduce((s,line,k)=>s+line.reduce((t,p,i)=>t+(p[0]-start[k][i][0])**2+(p[1]-start[k][i][1])**2,0),0)/(n*size*size):0;
  const value=list=>tightness(close(list,strands),strands,spans.index,evenness)+drift(list);
  let best=paths, score=value(paths), first=score, reach=.09;
  for(let r=1;r<=rounds;r++){
    const k=Math.floor(random()*paths.length), at=random()*n, spread=n*(.012+random()**2*.12), a=random()*2*Math.PI, d=[Math.cos(a)*reach*size*random(),Math.sin(a)*reach*size*random()];
    const trial=best.map(line=>line.map(p=>[...p]));
    for(let i=Math.floor(at-3*spread);i<=at+3*spread;i++){
      const j=strands[k].closed?((i%n)+n)%n:i;
      if(j<0||j>=n)continue;
      const w=Math.exp(-(((i-at)/spread)**2)/2);
      for(const [m,o,e] of images(k,j,[d[0]*w,d[1]*w])){trial[m][o][0]+=e[0];trial[m][o][1]+=e[1];}
    }
    const s=value(trial);
    if(s<score&&signature(visitsOf(strands,close(trial,strands),spans.count))===code){best=trial;score=s;}
    if(r%(rounds/12)===0){
      reach*=.72;
      // Keep the samples evenly spaced along the cord; without symmetry nothing ties an index to its place.
    }
  }
  console.log("  relax",first.toFixed(2),"→",score.toFixed(2));
  return best;
}

function thickest(trace,count,failed=()=>{}){
  let low=0, high=14;
  for(let k=0;k<10;k++){
    const d=(low+high)/2;
    try{weave(trace,count,{fill:d});low=d;}catch(error){high=d;failed(error.message);}
  }
  return low;
}
/** Thickest cords, per count, before the bundle touches itself; the knot is drawn close to that. */
function fills(trace){
  const fill={};
  let why;
  for(let count=1;count<=7;count++){
    const low=thickest(trace,count,message=>{if(count===5||!why)why=message;});
    if(!low)throw new Error(trace.id+" "+count+"本: "+why);
    // Being clear at one thickness does not promise it at every thinner one, so the chosen one is checked.
    let share=.93;
    for(;share>.5;share-=.02)try{weave(trace,count,{fill:round(low*share)});break;}catch{}
    fill[count]=round(low*share);
  }
  console.log("  fill",JSON.stringify(fill),why);
  return fill;
}

export function make(d,{rounds=d.rounds??7000}={}){
  const type=knotTypes.find(t=>t.key===d.key);
  const strands=d.strands.map((s,i)=>({id:["a","b","c","d"][i],...s,closed:Boolean(s.closed)}));
  const raw=strands.map(s=>curve(pathOf(d,s).map(([x,y])=>[x,-y]),s.closed,12));
  const seen=visitsOf(strands,raw,12), sides=new Map();
  // Some knots leave their outer crossings unlaced: those cross the other way.
  const middle=raw.flat().reduce((c,p,_,all)=>[c[0]+p[0]/all.length,c[1]+p[1]/all.length],[0,0]);
  const outside=new Set(seen.flatMap((v,k)=>v.map(({label,index})=>({label,r:Math.hypot(...raw[k][Math.round(index)].map((x,i)=>x-middle[i]))})))
    .sort((a,b)=>b.r-a.r).slice(0,2*(d.unlaced??0)).map(v=>v.label));
  strands.forEach((s,k)=>{
    const want=s.sides.startsWith("alt")?seen[k].map((_,i)=>(i%2===0)===(s.sides[3]==="+")?"O":"U"):[...s.sides];
    seen[k].forEach(({label},i)=>{if(outside.has(label))want[i]=want[i]==="O"?"U":"O";});
    if(want.length!==seen[k].length)throw new Error(d.key+": 交差を"+seen[k].length+"回通るのに、上下は"+want.length+"個です。");
    s.want=want;
    seen[k].forEach(({label},i)=>{if(sides.get(label)===want[i])throw new Error(d.key+": 交差の上下が合いません（"+(i+1)+"番目、"+(sides.get(label+"/")+1)+"番目と同じ）");sides.set(label,want[i]);sides.set(label+"/",i);});
  });
  const even60=Math.max(120,Math.min(240,Math.ceil(Math.max(...seen.map(v=>v.length))*4.4/60)*60)), fold=d.symmetry?.startsWith("spin")?Number(d.symmetry.slice(4)):1;
  // A knot that repeats around its middle needs the same number of points in every part.
  const n=Math.ceil(even60/fold)*fold;
  let paths=raw.map((line,k)=>resample(line,n,strands[k].closed));
  // Hidden ends are named by control point; carry them over as a share of the length.
  const cuts=strands.map((s,k)=>{const l=arcLengths(raw[k]);return s.tuck?[l[s.tuck[0]*12]/l.at(-1),1-l[l.length-1-s.tuck[1]*12]/l.at(-1)]:[0,0];});
  const {paths:even,images}=symmetrise(paths,d.symmetry,strands);
  const inside=strands.map((s,k)=>({...s,tuck:s.tuck?cuts[k].map(c=>c*(n-1)):undefined}));
  const before=signature(seen);
  if(!tucks(inside,close(even,strands),1,before).length)throw new Error(d.key+": 対称にすると交差の順序が変わります。");
  const spans={count:1,index:inside.map(s=>[s.tuck?.[0]??0,n-1-(s.tuck?.[1]??0)])};
  paths=relax(even,inside,images,{rounds,stay:d.stay??300,evenness:d.evenness,spans});
  const size=Math.max(...paths.flat(2).map(Math.abs)), controls=Math.min(n,Math.round(Math.max(n/2,2.7*Math.max(...seen.map(v=>v.length)))));
  const kept=paths.map((line,k)=>resample(close([line],[strands[k]])[0],controls,strands[k].closed).map(p=>p.map(v=>round(v*50/size))));
  const shape=strands.map((s,k)=>({id:s.id,...(s.closed&&{closed:true}),...(s.tuck&&{tuck:cuts[k].map(c=>Math.round(c*(controls-1)*4)/4)}),points:kept[k]}));
  const choices=tucks(shape,shape.map(s=>curve(s.points,s.closed)),undefined,before);
  if(!choices.length)throw new Error(d.key+": 整えた線の交差の順序が変わりました。");
  const {visits}=choices[0];
  shape.forEach((s,k)=>{s.visits=visits[k].map(({label},i)=>label+(strands[k].want[i]==="O"?"+":"-"));});
  const trace={format:"mizuhiki-knot",version:2,id:"standard-"+d.key,source:type.source,scope:type.note??"",strands:shape};
  if(choices.length>1){
    // Where the hidden stretch ends decides how thick the band can be; take the roomiest.
    let best=choices[0], room=0;
    for(const choice of choices){choice.use();const width=thickest(trace,5);if(width>room){room=width;best=choice;}}
    best.use();
  }
  trace.fill=fills(trace);
  return trace;
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const only=process.argv.slice(2).filter(a=>a!=="--fill"), refit=process.argv.includes("--fill");
  let failed=0;
  for(const d of drawings){
    if(only.length&&!only.includes(d.key))continue;
    console.log(d.key);
    const file=new URL(d.key+".json",out);
    try{
      const trace=refit?JSON.parse(await readFile(file,"utf8")):make(d);
      if(refit)trace.fill=fills(trace);
      await writeFile(file,JSON.stringify(trace)+"\n");
    }
    catch(error){failed++;console.log("  失敗",error.message);}
  }
  if(failed)process.exitCode=1;
}
