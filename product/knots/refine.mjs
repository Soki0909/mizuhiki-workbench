// 規定の結びの形を作る。研究用トレースの交差の順序と上下はそのまま残し、
// 平面の線だけを対称で滑らかな線に整える。整えた線の交差の並び（Gauss code）が
// 元のトレースと一致しなければ失敗する。形は計算で整えたもので、実物の採寸ではない。
//   node product/knots/refine.mjs
import {readFile,writeFile} from "node:fs/promises";
import {arcLengths,projectedCrossings,sampleTrace} from "../../experiments/awaji/geometry.mjs";
import {knotScene} from "../src/knots.mjs";

const experiments=new URL("../../experiments/",import.meta.url), out=new URL("traces/",import.meta.url);
const add=(a,b)=>[a[0]+b[0],a[1]+b[1]], sub=(a,b)=>[a[0]-b[0],a[1]-b[1]], mul=(a,k)=>[a[0]*k,a[1]*k];
const mean=points=>mul(points.reduce(add),1/points.length);
const turn=([x,y],r)=>[x*Math.cos(r)-y*Math.sin(r),x*Math.sin(r)+y*Math.cos(r)];

function resample(points,n){
  const lengths=arcLengths(points), total=lengths.at(-1);
  let i=0;
  return Array.from({length:n},(_,k)=>{
    const s=total*k/(n-1);
    while(i<points.length-2&&lengths[i+1]<s)i++;
    const t=(s-lengths[i])/(lengths[i+1]-lengths[i]||1);
    return add(points[i],mul(sub(points[i+1],points[i]),Math.max(0,Math.min(1,t))));
  });
}
/** Gaussian smoothing along the path; the ends are extended by point reflection so they do not shrink. */
function smooth(points,sigma){
  const n=points.length, reach=Math.ceil(sigma*3);
  const at=i=>i<0?sub(mul(points[0],2),points[Math.min(n-1,-i)]):i>=n?sub(mul(points[n-1],2),points[Math.max(0,2*n-2-i)]):points[i];
  return points.map((_,i)=>{
    let sum=[0,0],weight=0;
    for(let d=-reach;d<=reach;d++){const w=Math.exp(-d*d/(2*sigma*sigma));sum=add(sum,mul(at(i+d),w));weight+=w;}
    return mul(sum,1/weight);
  });
}
/** Best rotation taking a onto b (both centred). */
function angleBetween(a,b){
  let s=0,c=0;
  a.forEach((p,i)=>{s+=p[0]*b[i][1]-p[1]*b[i][0];c+=p[0]*b[i][0]+p[1]*b[i][1];});
  return Math.atan2(s,c);
}
const centred=points=>{const c=mean(points);return points.map(p=>sub(p,c));};

/** Left-right mirror symmetry of one cord whose ends swap. Returned with the axis upright. */
function mirrorSymmetric(points){
  const p=centred(points), q=[...p].reverse().map(([x,y])=>[-x,y]);
  const r=angleBetween(q,p);
  const pair=p.map((v,i)=>mul(add(v,turn(q[i],r)),.5));
  return pair.map(v=>turn(v,-r/2));
}
/** Half-turn symmetry: one cord onto itself reversed. */
const halfTurn=points=>{const p=centred(points), q=[...p].reverse();return p.map((v,i)=>mul(sub(v,q[i]),.5));};
/** Two cords exchanged by a half turn or by a left-right mirror. */
function exchanged(a,b,flip){
  const c=mean([...a,...b]), first=a.map(p=>sub(p,c)), second=b.map(p=>flip(sub(p,c)));
  const one=first.map((v,i)=>mul(add(v,second[i]),.5));
  return {pair:[one,one.map(flip)],off:one.reduce((s,v,i)=>s+Math.hypot(...sub(v,first[i])),0)};
}
function trimEnds(points,from,to=from){
  const n=points.length;
  return resample(points.slice(Math.round(n*from),n-Math.round(n*to)),n);
}

/** Crossings labelled in the order they are first met, with the side given by the source. */
function signature(paths){
  const visits=paths.map(()=>[]);
  projectedCrossings(paths).forEach((hit,k)=>{visits[hit.a].push([hit.i,k]);visits[hit.b].push([hit.j,k]);});
  return visits.map(list=>list.sort((a,b)=>a[0]-b[0]).map(v=>v[1]));
}
function canonical(sequences){
  const names=new Map();
  return sequences.map(list=>list.map(k=>{if(!names.has(k))names.set(k,names.size+1);return names.get(k);}).join(" ")).join(" / ");
}
const read=file=>readFile(new URL(file,experiments),"utf8").then(JSON.parse);

const control=(points,n)=>resample(points,n).map(p=>p.map(v=>Number(v.toFixed(3))));
const steps=8;

/** Write a single-cord trace whose labels follow the refined line; the sides come from the source. */
function single(source,line,meta,controls=44){
  const points=control(line,controls).map(([x,y])=>[x,-y]);
  const shape={origin:[0,0],scale:1};
  const refined=signature([sampleTrace(points,16,shape)]);
  const original=signature([sampleTrace(source.points,16,source)]);
  const a=canonical(refined), b=canonical(original);
  if(a!==b)throw new Error(meta.key+": 交差の順序が変わりました。\n"+a+"\n"+b);
  // Same Gauss code, so the k-th visit has the side recorded at the k-th visit of the source.
  const visits=refined[0].map((label,k)=>(label+1)+source.visits[k].slice(-1));
  return {id:"standard-"+meta.key,name:meta.name,basis:"refined",source:source.source,refinedFrom:source.id,scope:meta.scope,
    ...shape,radius:.4,defaultCount:1,points,visits};
}
function double(source,lines,meta,controls=28){
  const strands=source.strands.map((strand,i)=>({id:["a","b"][i],radius:.4,color:strand.color,
    points:control(lines[i],controls).map(([x,y])=>[x,-y])}));
  const shape={origin:[0,0],scale:1};
  const paths=strands.map(s=>sampleTrace(s.points,16,shape));
  const refined=signature(paths), original=signature(source.strands.map(s=>sampleTrace(s.points,16,source)));
  const a=canonical(refined), b=canonical(original);
  if(a!==b)throw new Error(meta.key+": 交差の順序が変わりました。\n"+a+"\n"+b);
  const hits=projectedCrossings(paths);
  strands.forEach((strand,i)=>{strand.visits=refined[i].map((label,k)=>"c"+(label+1)+source.strands[i].visits[k].slice(-1));});
  return {id:"standard-"+meta.key,name:meta.name,basis:"refined",source:source.source,refinedFrom:source.id,scope:meta.scope,
    ...shape,depth:1,tolerancePixels:.01,crossings:hits.map((hit,k)=>({id:"c"+(k+1),xy:[hit.xy[0],-hit.xy[1]]})),strands};
}

const operations={mirror:mirrorSymmetric,turn:halfTurn};
/**
 * Hand-traced ends differ in length, which would pull the two halves out of step.
 * Find how much to leave aside at each end so that the rest is closest to symmetric.
 */
function symmetricPart(points,operation,limit=.3){
  let best=null;
  for(let from=0;from<=limit;from+=.02)for(let to=0;to<=limit;to+=.02){
    if(from+to>.42)continue;
    const n=points.length, a=Math.round(n*from), b=n-Math.round(n*to), part=resample(points.slice(a,b),n);
    const line=operations[operation](part), p=centred(part), r=angleBetween(p,line);
    const size=Math.sqrt(p.reduce((s,v)=>s+v[0]**2+v[1]**2,0)/n);
    const off=Math.sqrt(p.reduce((s,v,i)=>s+Math.hypot(...sub(turn(v,r),line[i]))**2,0)/n)/size+(from+to)*.15;
    if(!best||off<best.off)best={off,from,to,line,part,rotation:r,centre:mean(part)};
  }
  console.log(" symmetry",operation,best.off.toFixed(3),best.from.toFixed(2),best.to.toFixed(2));
  return best;
}
/** Put the traced ends back onto the symmetric body, easing from one to the other. */
function withEnds(points,{line,from,to,rotation,centre},reach=60){
  const n=points.length, a=Math.round(n*from), b=n-Math.round(n*to);
  const place=v=>turn(sub(v,centre),rotation);
  const before=points.slice(0,a).map(place), after=points.slice(b).map(place);
  const near=(list,anchor,target)=>{const shift=sub(target,anchor);
    return list.map((v,i)=>add(v,mul(shift,Math.max(0,1-(list.length-1-i)/reach))));};
  const head=a?near(before,place(points[a]),line[0]):[];
  const tail=n-b?near([...after].reverse(),place(points[b-1]),line.at(-1)).reverse():[];
  return resample([...head,...line,...tail],n);
}

/**
 * Widest bundle the drawn lines leave room for: neighbouring crossings along a cord must not
 * share space, tails must reach past the last crossing, and bends must clear the inner cord.
 */
function room(paths){
  const visits=paths.map(()=>[]), arcs=paths.map(arcLengths);
  const at=(path,i)=>{const k=Math.min(path.length-2,Math.floor(i));return sub(path[k+1],path[k]);};
  for(const h of projectedCrossings(paths)){
    const u=at(paths[h.a],h.i), v=at(paths[h.b],h.j);
    const sine=Math.max(.05,Math.abs(u[0]*v[1]-u[1]*v[0])/(Math.hypot(...u)*Math.hypot(...v)));
    const along=(k,i)=>{const n=Math.floor(i);return arcs[k][n]+(arcs[k][n+1]-arcs[k][n])*(i-n);};
    visits[h.a].push([along(h.a,h.i),.5/sine]);visits[h.b].push([along(h.b,h.j),.5/sine]);
  }
  let width=Infinity;
  paths.forEach((path,k)=>{
    const list=visits[k].sort((x,y)=>x[0]-y[0]), end=arcs[k].at(-1);
    [[0,.5],...list,[end,.5]].forEach((v,i,all)=>{if(i)width=Math.min(width,(v[0]-all[i-1][0])/(v[1]+all[i-1][1]+.25));});
    for(let i=2;i<path.length-2;i++){
      const p=path[i-2],q=path[i],r=path[i+2], u=sub(q,p), v=sub(r,q);
      const bend=2*Math.abs(u[0]*v[1]-u[1]*v[0])/(Math.hypot(...u)*Math.hypot(...v)*Math.hypot(...sub(r,p))||1);
      width=Math.min(width,1.5/bend);
    }
  });
  return width;
}
/** How unevenly the lines bend (0 for a circle or a straight line), independent of size. */
function unevenness(paths){
  let sum=0;
  for(const path of paths){
    const n=path.length, L=arcLengths(path).at(-1), h=L/(n-1), k=[];
    for(let i=2;i<n-2;i+=2){const u=sub(path[i],path[i-2]), v=sub(path[i+2],path[i]);k.push(Math.atan2(u[0]*v[1]-u[1]*v[0],u[0]*v[0]+u[1]*v[1])/(2*h));}
    for(let i=1;i<k.length;i++)sum+=((k[i]-k[i-1])/(2*h))**2*2*h*L**3/paths.length;
  }
  return sum;
}
const extent=paths=>{const all=paths.flat(), w=[0,1].map(i=>Math.max(...all.map(p=>p[i]))-Math.min(...all.map(p=>p[i])));return Math.sqrt(w[0]*w[1]);};
/**
 * Slide and swell the lines, keeping their symmetry and the order of crossings, so that a full
 * bundle fits: a real knot is drawn up until the bundles touch. `modes` limits the change to slow waves.
 */
function relax(paths,symmetry,{modes=11,rounds=5000,evenness=.0000012,stay=0,flip}={}){
  const n=110, base=(symmetry==="pair"?[paths[0]]:paths).map(p=>resample(p,n)), code=canonical(signature(paths));
  // Waves that respect the symmetry: see the parity of cos(k*pi*s) about the middle of the cord.
  const allowed=(axis,k)=>symmetry==="pair"||(symmetry==="mirror"?(axis===0?k%2===1:k%2===0):k%2===1);
  const names=[];
  for(let axis=0;axis<2;axis++)for(let k=0;k<=modes;k++)if(allowed(axis,k))names.push([axis,k]);
  const shape=(amount,count=n)=>{
    const lines=(count===n?base:(symmetry==="pair"?[paths[0]]:paths).map(p=>resample(p,count))).map(path=>path.map((p,i)=>{
      const q=[...p];names.forEach(([axis,k],m)=>{q[axis]+=amount[m]*Math.cos(Math.PI*k*i/(count-1));});return q;}));
    return symmetry==="pair"?[lines[0],flip(lines[0])]:lines;
  };
  const score=lines=>canonical(signature(lines))===code?room(lines)/extent(lines)-evenness*unevenness(lines)-stay*drift(lines):-Infinity;
  // How far the line has left its starting shape, as a share of its size (`stay` keeps the petals of a flower).
  const drift=lines=>Math.sqrt(lines[0].reduce((sum,p,i)=>sum+Math.hypot(...sub(p,base[0][i]))**2,0)/n)/extent(base);
  let seed=11;const random=()=>(seed=(seed*16807)%2147483647)/2147483647-.5;
  const size=extent(base);
  let best=names.map(()=>0), value=score(shape(best)), step=.05;
  const first=value;
  for(let k=1;k<=rounds;k++){
    const trial=best.map((v,m)=>random()>.1?v:v+random()*step*size/(1+names[m][1]*.35));
    const s=score(shape(trial));
    if(s>value){value=s;best=trial;}
    if(k%(rounds/10)===0)step*=.7;
  }
  const lines=shape(best,N);
  console.log(" room",(room(paths)/extent(paths)).toFixed(3),"->",(room(lines)/extent(lines)).toFixed(3),"score",first.toFixed(3),value.toFixed(3));
  return lines;
}

const N=640, knots=[];
const load=async file=>{const source=await read(file);
  return {source,lines:(source.strands??[source]).map(s=>resample(sampleTrace(s.points,16,source),N))};};
/** The exchange (and direction of travel) that moves the source least. */
function pairUp([a,b]){
  const flips=[([x,y])=>[-x,-y],([x,y])=>[-x,y]];
  const found=flips.flatMap(flip=>[false,true].map(reverse=>({flip,reverse,...exchanged(a,reverse?[...b].reverse():b,flip)})))
    .sort((x,y)=>x.off-y.off)[0];
  return {...found,mate:line=>found.reverse?line.map(found.flip).reverse():line.map(found.flip)};
}
/** Ends of a drawn line carried on in their own direction. */
function lengthen(points,length){
  const n=points.length, k=Math.round(n*.04), unitTo=(a,b)=>{const d=sub(b,a);return mul(d,1/Math.hypot(...d));};
  const head=unitTo(points[k],points[0]), tail=unitTo(points[n-1-k],points[n-1]);
  const ray=(p,d)=>Array.from({length:12},(_,i)=>add(p,mul(d,length*(i+1)/12)));
  return resample([...ray(points[0],head).reverse(),...points,...ray(points.at(-1),tail)],N);
}
const only=process.argv[2], wants=key=>!only||only===key;
if(wants("awaji")){
  const {source,lines:[line]}=await load("awaji/trace.json");
  const start=smooth(trimEnds(mirrorSymmetric(line),.06),14);
  knots.push(single(source,relax([start],"mirror")[0],{key:"awaji",name:"あわじ結び",
    scope:"交差の順序は津田水引折型の図と一致。輪の形は左右対称に整えた計算値。"}));
}
if(wants("ume")){
  const {source,lines:[line]}=await load("tokyo/hiraume-front.json");
  const start=smooth(withEnds(line,symmetricPart(line,"mirror")),12);
  knots.push(single(source,relax([start],"mirror",{modes:15,stay:1.6})[0],{key:"ume",name:"梅結び",
    scope:"表側の経路だけを左右対称に整えた計算値。裏へ回る端と固定は含まない。"},60));
}
if(wants("hugging")){
  const {source,lines}=await load("catalog/traces/hugging-awaji.json");
  const {pair,flip,mate}=pairUp(lines), start=lengthen(smooth(trimEnds(pair[0],.05),14),12);
  const [first]=relax([start,mate(start)],"pair",{flip:mate});
  knots.push(double(source,[first,mate(first)],{key:"hugging",name:"抱きあわじ結び",
    scope:"交差の順序は工程図と一致。形は左右対称に整えた計算値で、立体の配置は未確認。"},36));
}
if(wants("eight")){
  const {source,lines:[line]}=await load("awaji/trace-eight.json");
  const {line:body}=symmetricPart(line,"turn",.36);
  knots.push(single(source,relax([smooth(trimEnds(body,.0),10)],"turn")[0],{key:"eight",name:"8の字結び",
    scope:"交差の順序は和紙ラボTOKYOの写真と一致。形は点対称に整えた計算値。"},40));
}
if(wants("koma")){
  const {source,lines}=await load("catalog/traces/koma-front.json");
  const {pair,mate}=pairUp(lines), start=smooth(trimEnds(pair[0],.06),16);
  const [first]=relax([start,mate(start)],"pair",{flip:mate});
  knots.push(double(source,[first,mate(first)],{key:"koma",name:"こま結び",
    scope:"包みの表側に見える2本だけ。裏のつながりは含まない。形は左右対称に整えた計算値。"},30));
}

for(const trace of knots){
  const key=trace.id.replace("standard-","");
  // How thick the cords may be, per count, before the bundle touches itself: the knot is drawn close to that.
  trace.fill={};
  for(let count=1;count<=7;count++){
    let low=.05, high=12, why="";
    for(let k=0;k<10;k++){
      const d=(low+high)/2;
      try{knotScene({...trace,fill:{[count]:d}},count);low=d;}catch(error){high=d;why=error.message;}
    }
    trace.fill[count]=Number((low*.9).toFixed(3));
    if(count===5)console.log(" limit",why);
  }
  console.log(key,JSON.stringify(trace.fill));
  await writeFile(new URL(key+".json",out),JSON.stringify(trace)+"\n");
}
