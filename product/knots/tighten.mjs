// ゆるめた型（traces/<key>.json）を、紐どうしが触れるところまで締めた形にする。本数（1〜7）ごとに形を持つ。
//   node product/knots/tighten.mjs [key…]
//   KEEP=<フォルダー> で途中の結果を残して続きから、JOBS=<数> で並列数を指定できる。全種では数時間かかる。
//
// 長さの単位は紐の直径。束は、触れ合って平らに並んだ丸い紐として扱う。
// 1. 交差の順序と上下を変えずに、中心線を短くする。交差と交差のあいだには、上から下へ移るのに要る幅を残し、
//    いちばん内側の紐の曲げ半径は直径を下回らせない。
// 2. どの二本も中心どうしが直径より近づかないように、紐1本ずつの高さを決める。
// 3. できた管を立体のまま測り、少しでも食い込めば、食い込んだ所だけ余地を足してやり直す。
// 4. 3本と5本をこうして求め、ほかの本数は、いちばん締まった隣の本数の形を束の幅に合わせて広げ、そこから余地を詰める。
// 紐はつぶれないものとし、力や紐の硬さは扱わない。実物はわずかにつぶれて、これより締まることがある。
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {availableParallelism} from "node:os";
import {pathToFileURL} from "node:url";
import {Worker,isMainThread,parentPort,workerData} from "node:worker_threads";
import {arcLengths,projectedCrossings} from "../../experiments/awaji/geometry.mjs";
import {visitsOf,curve,lanesOf} from "../src/weave.mjs";
import {drawings} from "./drawings.mjs";
import {resample,symmetrise,signature,close} from "./draw.mjs";
import {encode} from "../src/tight.mjs";

const out=new URL("tight/",import.meta.url);
/** Between a cord it passes over and one it passes under, along a cord: 4.1 radii for a slope near 35°. */
const change=2.05, bend=1.1;
function cost(lines,strands,signs,n,ease,room){
  const arcs=lines.map(arcLengths), visits=lines.map(()=>[]), wide=(n-1)/2;
  let sum=0;
  const total=k=>arcs[k].at(-1);
  const need=(have,want,k=60)=>{if(have<want)sum+=n*k*(want/Math.max(have,want*.05)-1)**2;};
  const direction=(line,i)=>{const k=Math.min(line.length-2,Math.floor(i)), a=line[k], b=line[k+1], d=Math.hypot(b[0]-a[0],b[1]-a[1]);return [(b[0]-a[0])/d,(b[1]-a[1])/d];};
  const along=(k,i)=>{const f=Math.floor(i);return arcs[k][f]+(arcs[k][Math.min(f+1,arcs[k].length-1)]-arcs[k][f])*(i-f);};
  const crossed=[];
  for(const h of projectedCrossings(lines)){
    const u=direction(lines[h.a],h.i), v=direction(lines[h.b],h.j), cross=u[0]*v[1]-u[1]*v[0], dot=u[0]*v[0]+u[1]*v[1];
    const sine=Math.max(.1,Math.abs(cross)), cot=dot/(cross<0?-sine:sine);
    need(sine,.75,8);
    visits[h.a].push([along(h.a,h.i),1/sine,cot]);visits[h.b].push([along(h.b,h.j),1/sine,-cot]);
    crossed.push([h.a,along(h.a,h.i),h.b,along(h.b,h.j),n/2*(1/sine+Math.abs(cot))+.6]);
  }
  lines.forEach((line,k)=>{
    const {closed,tucked}=strands[k], list=visits[k].sort((a,b)=>a[0]-b[0]), total=arcs[k].at(-1), last=line.length-1;
    sum+=total;
    list.forEach((v,i)=>{
      const m=(i+1)%list.length, next=list[m];
      if(m===0&&!closed)return;
      // Cords at the edge of the band meet slanted neighbours sooner or later than the middle one.
      const have=next[0]+(m===0?total:0)-v[0], edges=wide*(v[1]+next[1]+Math.abs(v[2]-next[2])), step=signs[k][i]===signs[k][m]?1:change, slant=(v[1]+next[1])/2;
      if(room.learn)room[k][m]=Math.max(0,(have-edges)/slant-step);
      need(have,edges+(step+room[k][m])*slant);
    });
    if(!closed&&list.length)for(const end of [[list[0][0],list[0][1],room[k][0]],[total-list.at(-1)[0],list.at(-1)[1],room[k][list.length]]]){
      need(end[0],tucked?.8:wide*end[1]+n*.9+1.4+end[2]);
      // The tip of a tucked end stays under the bundle that hides it.
      if(tucked&&end[0]>.4*n+.4)sum+=n*60*(end[0]/(.4*n+.4)-1)**2;
    }
    // Samples that bunch up would hide a kink.
    const even=total/last;
    for(let i=0;i<last;i++)sum+=n*.4*((arcs[k][i+1]-arcs[k][i])/even-1)**2;
    let previous=null;
    for(let i=closed?0:2;i<(closed?last:last-1);i++){
      const get=j=>closed?line[((j%last)+last)%last]:line[j], p=get(i-2),q=get(i),r=get(i+2), ux=q[0]-p[0],uy=q[1]-p[1],vx=r[0]-q[0],vy=r[1]-q[1];
      const turn=2*(ux*vy-uy*vx)/(Math.hypot(ux,uy)*Math.hypot(vx,vy)*Math.hypot(r[0]-p[0],r[1]-p[1])||1);
      need(1/Math.max(Math.abs(turn),1e-6),wide+bend,30);
      if(previous!==null)sum+=ease*n*((turn-previous)*n)**2;
      previous=turn;
    }
  });
  // Bundles may lie over each other only where they cross.
  for(let a=0;a<lines.length;a++)for(let b=a;b<lines.length;b++){
    const p=lines[a],q=lines[b],stride=2;
    for(let i=0;i<p.length;i+=stride)for(let j=a===b?i+8:0;j<q.length;j+=stride){
      const here=Math.hypot(p[i][0]-q[j][0],p[i][1]-q[j][1]);
      if(here>n)continue;
      const apart=Math.abs(arcs[a][i]-arcs[b][j]);
      if(a===b&&Math.min(apart,strands[a].closed?arcs[a].at(-1)-apart:apart)<1.8*n+1)continue;
      const s=arcs[a][i], t=arcs[b][j], near=(k,x,y)=>{const d=Math.abs(x-y);return strands[k].closed?Math.min(d,arcs[k].at(-1)-d):d;};
      if(!crossed.some(([k,x,m,y,reach])=>(k===a&&m===b&&near(a,s,x)<reach&&near(b,t,y)<reach)||(k===b&&m===a&&near(a,s,y)<reach&&near(b,t,x)<reach)))need(here,n,8*room.apart);
    }
  }
  // Keep the proportions of the drawing, at whatever size it comes down to.
  lines.forEach((line,k)=>{
    const model=room.model[k], m=line.length, c=[0,1].map(d=>line.reduce((v,p)=>v+p[d],0)/m);
    let dot=0,own=0,off=0;
    for(let i=0;i<m;i++){dot+=(line[i][0]-c[0])*model[i][0]+(line[i][1]-c[1])*model[i][1];own+=model[i][0]**2+model[i][1]**2;}
    const size=dot/own;
    for(let i=0;i<m;i++)off+=(line[i][0]-c[0]-size*model[i][0])**2+(line[i][1]-c[1]-size*model[i][1])**2;
    sum+=room.keep*total(k)*off/(m*n*n);
  });
  return sum;
}
/** Shorten the lines by small random changes, keeping every crossing in its order. */
function shorten(start,strands,signs,images,code,n,spin,rounds,room,reach,luck=11){
  const size=start[0].length, value=list=>cost(close(list,strands),strands,signs,n,.3,room);
  const same=list=>signature(visitsOf(strands,close(list,strands),1))===code;
  let seed=luck;const random=()=>(seed=(seed*16807)%2147483647)/2147483647;
  let best=start, score=value(start);
  for(let r=1;r<=rounds;r++){
    let trial;
    if(r%8===0){const k=1-.02*random()*(random()<.8?1:-1), t=1-.02*random()*(random()<.6?1:-1);trial=best.map(line=>line.map(([x,y])=>[x*k,y*(spin?k:t)]));}
    else if(r%8===4){
      // Ease kinks out everywhere at once, which also keeps the symmetry.
      const m=1+Math.floor(random()*4), t=random();
      trial=best.map((line,k)=>line.map((p,i)=>{
        const closed=strands[k].closed, at=j=>closed?line[(j+size)%size]:line[j];
        if(!closed&&(i<m||i>=size-m))return [...p];
        return [0,1].map(c=>p[c]+t*((at(i-m)[c]+at(i+m)[c])/2-p[c]));
      }));
    }else{
      const k=Math.floor(random()*best.length), at=random()*size, spread=size*(.008+random()**2*.09), a=random()*2*Math.PI, far=reach*random();
      trial=best.map(line=>line.map(p=>[...p]));
      for(let i=Math.floor(at-3*spread);i<=at+3*spread;i++){
        const j=strands[k].closed?((i%size)+size)%size:i;
        if(j<0||j>=size)continue;
        const w=Math.exp(-(((i-at)/spread)**2)/2);
        for(const [m,o,e] of images(k,j,[Math.cos(a)*far*w,Math.sin(a)*far*w])){trial[m][o][0]+=e[0];trial[m][o][1]+=e[1];}
      }
    }
    const s=value(trial);
    if(s<score&&same(trial)){best=trial;score=s;}
    if(r%Math.round(rounds/15)===0){
      reach*=.8;
      // Bumps bunch the samples up; spread them out again.
      const even=best.map((line,k)=>resample(close([line],[strands[k]])[0],size,strands[k].closed));
      if(same(even)){const v=value(even);if(v<score*1.02){best=even;score=v;}}
    }
  }
  return best;
}

/** Points of all lanes by place, to look up what lies near a point. */
function gridOf(lanes){
  const grid=new Map();
  lanes.forEach((l,a)=>l.forEach((p,i)=>{const key=Math.floor(p[0])*8192+Math.floor(p[1]);(grid.get(key)??grid.set(key,[]).get(key)).push(a,i);}));
  return (x,y,use)=>{for(let u=-1;u<=1;u++)for(let v=-1;v<=1;v++){const list=grid.get((Math.floor(x)+u)*8192+Math.floor(y)+v);if(list)for(let k=0;k<list.length;k+=2)use(list[k],list[k+1]);}};
}
/** Lay round cords along the lines and find a height for every point. Returns null where the pattern does not say which lies above. */
function lay(lines,strands,signs,n){
  const bases=lines.map((line,k)=>({line,closed:Boolean(strands[k].closed),arcs:arcLengths(line)}));
  const seen=visitsOf(strands,lines,1);
  if(seen.some((v,k)=>v.length!==signs[k].length))return {seen};
  const where=seen.map((list,k)=>list.map(({label,index},i)=>({label,s:bases[k].arcs[Math.floor(index)],sign:signs[k][i]})));
  const lanes=bases.flatMap(({line,closed},k)=>lanesOf(line,line.map(()=>0),closed,n,1)), of=a=>Math.floor(a/n);
  const between=(k,s,t)=>{const d=Math.abs(s-t);return bases[k].closed?Math.min(d,bases[k].arcs.at(-1)-d):d;};
  const near=gridOf(lanes), limits=[], margin=1.03;
  for(let a=0;a<lanes.length;a++)for(let i=0;i<lanes[a].length;i++){
    const p=lanes[a][i], ka=of(a), sa=bases[ka].arcs[i];
    let lost=null;
    near(p[0],p[1],(b,j)=>{
      if(b<a||(a===b&&j<=i))return;
      const kb=of(b), q=lanes[b][j], d=Math.hypot(p[0]-q[0],p[1]-q[1]);
      if(d>=1)return;
      // Neighbours in the same bundle lie beside each other by construction.
      if(ka===kb&&between(ka,sa,bases[kb].arcs[j])<n+1.5)return;
      let best=null;
      for(const v of where[ka]){const x=between(ka,sa,v.s);if(x<n*2+2)for(const w of where[kb])if(w.label===v.label&&w!==v){const y=x+between(kb,bases[kb].arcs[j],w.s);if(!best||y<best[0])best=[y,v.sign];}}
      if(!best){lost=[[ka,sa],[kb,bases[kb].arcs[j]]];return;}
      const sign=best[1];
      limits.push([a,i,b,j,sign*Math.sqrt(margin*margin-d*d)]);
    });
    if(lost)return {lost,where};
  }
  const z=lanes.map(l=>new Float64Array(l.length));
  for(let round=0;round<900;round++){
    const relax=round<600?.5:.5*(900-round)/300;
    // A cord under tension runs straight between the places that hold it up or down.
    if(relax>0)z.forEach((h,a)=>{
      const m=h.length, closed=bases[of(a)].closed, copy=Float64Array.from(h), at=i=>closed?copy[((i%(m-1))+m-1)%(m-1)]:copy[Math.max(0,Math.min(m-1,i))];
      for(let i=0;i<m;i++)h[i]+=relax*((-at(i-2)+4*at(i-1)+4*at(i+1)-at(i+2))/6-copy[i])+relax*.02*((at(i-1)+at(i+1))/2-copy[i]);
      if(closed)h[m-1]=h[0];
    });
    for(let pass=0;pass<3;pass++)for(const [a,i,b,j,gap] of limits){
      const lack=gap>0?gap-(z[a][i]-z[b][j]):gap-(z[a][i]-z[b][j]);
      if(gap>0?lack>0:lack<0){z[a][i]+=lack/2;z[b][j]-=lack/2;
        if(bases[of(a)].closed){if(i===0)z[a][z[a].length-1]=z[a][0];else if(i===z[a].length-1)z[a][0]=z[a][i];}
        if(bases[of(b)].closed){if(j===0)z[b][z[b].length-1]=z[b][0];else if(j===z[b].length-1)z[b][0]=z[b][j];}}
    }
  }
  return {lanes:lanes.map((l,a)=>l.map((p,i)=>[p[0],p[1],z[a][i]])),where};
}
/** Smallest distance between the centres of any two cords (or of one with itself further on), in diameters. */
export function clearance(lanes,n,closed,apart=0,bent=Infinity){
  let least=Infinity, sharpest=0;
  const spots=[];
  const dist=(p1,q1,p2,q2)=>{
    const d1=[0,1,2].map(k=>q1[k]-p1[k]),d2=[0,1,2].map(k=>q2[k]-p2[k]),r=[0,1,2].map(k=>p1[k]-p2[k]),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],c1=v=>Math.max(0,Math.min(1,v));
    const a=dot(d1,d1),e=dot(d2,d2),f=dot(d2,r),c=dot(d1,r),b=dot(d1,d2),den=a*e-b*b;
    let s=den>1e-12?c1((b*f-c*e)/den):0,t=(b*s+f)/e;
    if(t<0){t=0;s=c1(-c/a);}else if(t>1){t=1;s=c1((b-c)/a);}
    return Math.hypot(...[0,1,2].map(k=>r[k]+d1[k]*s-d2[k]*t));
  };
  const near=gridOf(lanes), arcs=lanes.map(arcLengths);
  lanes.forEach((l,a)=>{
    for(let i=0;i<l.length-1;i++)near(l[i][0],l[i][1],(b,j)=>{
      if(b<a||j>=lanes[b].length-1)return;
      if(a===b){const d=Math.abs(arcs[a][i]-arcs[a][j]);if(Math.min(d,closed[Math.floor(a/n)]?arcs[a].at(-1)-d:d)<2.2)return;}
      const gap=dist(l[i],l[i+1],lanes[b][j],lanes[b][j+1]);
      least=Math.min(least,gap);if(gap<apart)spots.push([a,arcs[a][i]],[b,arcs[b][j]]);
    });
    for(let i=2;i<l.length-2;i++){const p=l[i-2],q=l[i],r=l[i+2],u=[0,1,2].map(k=>q[k]-p[k]),v=[0,1,2].map(k=>r[k]-q[k]);
      const cos=(u[0]*v[0]+u[1]*v[1]+u[2]*v[2])/(Math.hypot(...u)*Math.hypot(...v)), turn=Math.acos(Math.min(1,cos))/((Math.hypot(...u)+Math.hypot(...v))/2);sharpest=Math.max(sharpest,turn);if(turn>bent)spots.push([a,arcs[a][i]]);}
  });
  return {least,sharpest,spots};
}
/** What a stretch between two crossings must have beyond the usual, learnt from where the cords still collide. */
const roomFor=signs=>Object.assign(signs.map(list=>new Float64Array(list.length+1)),{apart:1});
function widen(room,where,totals,closed,spots,by){
  const hit=new Set();
  for(const [k,s] of spots){
    const list=where[k], m=list.length;
    let i=list.findIndex(v=>v.s>s);if(i<0)i=m;
    // Slot i lies before crossing i; on a closed cord the last slot is the first one again.
    const slot=closed[k]&&i===m?0:i;
    hit.add(k*1000+slot);
    if(i<m&&list[i].s-s<.6)hit.add(k*1000+(closed[k]&&i+1===m?0:i+1));
    if(i>0&&s-list[i-1].s<.6)hit.add(k*1000+i-1);
  }
  for(const h of hit)room[Math.floor(h/1000)][h%1000]+=by;
}
/** Ends that go behind the knot stop under a bundle: cut off past the one they reach, or led on to the next. */
function tuckEnds(line,[head,tail],band){
  const visible=[head*12,line.length-1-tail*12];
  const finish=points=>{
    const last=points.length-1, inner=points===line?visible[1]:last-visible[0], crossings=l=>projectedCrossings([l]).map(h=>[Math.min(h.i,h.j),Math.max(h.i,h.j)]);
    const other=points===line?visible[0]:last-visible[1], stop=(l,i)=>{const arcs=arcLengths(l), s=arcs[Math.floor(i)]+.35*band;return l.slice(0,arcs.findIndex(v=>v>=s)<0?l.length:arcs.findIndex(v=>v>=s)+1);};
    const met=crossings(points).filter(([i,j])=>j>inner&&i>other).map(([,j])=>j);
    if(met.length)return stop(points,Math.min(...met));
    const a=points[last-6], b=points[last], d=Math.hypot(b[0]-a[0],b[1]-a[1]), step=band*.08;
    const longer=[...points,...Array.from({length:50},(_,i)=>[0,1].map(k=>b[k]+(b[k]-a[k])/d*step*(i+1)))];
    const next=crossings(longer).filter(([i,j])=>j>last&&i>other).map(([,j])=>j);
    return next.length?stop(longer,Math.min(...next)):points;
  };
  const end=finish(line), start=finish([...line].reverse()).reverse(), offset=start.length-line.length;
  // Both ends were worked out on the whole line; put them together.
  const whole=offset>=0?[...start.slice(0,offset),...end]:end.slice(-offset);
  return {line:whole,shown:[visible[0]+offset,visible[1]+offset]};
}
/** Which side each crossing passes, also behind the knot: tucked ends lie under what they meet there. */
function signsOf(trace,lines,shown,strands){
  const left=trace.strands.map(s=>[...s.visits]);
  const all=visitsOf(strands,lines,1), hidden=(k,i)=>i<shown[k][0]||i>shown[k][1], at=new Map();
  all.forEach((list,k)=>list.forEach(v=>at.set(v.label,[...at.get(v.label)??[],{k,i:v.index}])));
  return all.map((list,k)=>list.map(v=>{
    const other=at.get(v.label).find(w=>w.k!==k||w.i!==v.index), mine=hidden(k,v.index), its=hidden(other.k,other.i);
    if(!mine&&!its)return left[k].shift().endsWith("+")?1:-1;
    return mine!==its?(its?1:-1):k<other.k||(k===other.k&&v.index<other.i)?1:-1;
  }));
}
/** Five petals round a centre: pulled by hand they are evened out as they tighten. */
const round=new Set(["ume","ume-odd","ume-rare","ume-self1","ume-self2","hiraume"]);
/** A tucked end stops within the bundle that hides it, however few cords that has. */
function hem(made,n,tucked){
  const lines=[...made.lines], heights=[...made.heights];
  lines.forEach((line,k)=>{
    if(!tucked[k])return;
    const arcs=arcLengths(line), at=projectedCrossings([line]).flatMap(h=>[h.i,h.j]).map(i=>arcs[Math.floor(i)]).sort((a,b)=>a-b);
    const from=arcs.findIndex(s=>s>=at[0]-.31*n), to=arcs.findLastIndex(s=>s<=at.at(-1)+.31*n)+1;
    lines[k]=line.slice(from,to);
    for(let i=k*n;i<(k+1)*n;i++)heights[i]=heights[i].slice(from,to);
  });
  return {...made,lines,heights};
}
/** Some knots only come clear when held more firmly to the drawing, or not at all. */
export function tighten(trace,d,n,options){
  let failed;
  for(const keep of options?.from?[round.has(d.key)?3:.2]:[round.has(d.key)?3:.2,1.5,0]){
    try{return search(trace,d,n,keep,options);}
    catch(error){if(!error.stuck)throw error;failed=error;}
  }
  throw failed;
}
function search(trace,d,n,keep,{rounds=12000,talk=()=>{},from}={}){
  const strands=trace.strands.map(s=>({closed:s.closed,tucked:Boolean(s.tuck)})), closed=strands.map(s=>Boolean(s.closed));
  const ends=trace.strands.map(s=>{const line=curve(s.points,s.closed,12);return s.tuck?tuckEnds(line,s.tuck,5*1.125*trace.fill[5]):{line,shown:[-1,Infinity]};});
  const raw=ends.map(e=>e.line), signs=signsOf(trace,raw,ends.map(e=>e.shown),strands);
  const size=Math.max(160,Math.min(480,Math.ceil(Math.max(...signs.map(s=>s.length))*9/40)*40));
  const {paths,images}=symmetrise(raw.map((line,k)=>resample(line,size,strands[k].closed)),d.symmetry,strands);
  const code=signature(visitsOf(strands,close(paths,strands),1));
  const model=close(paths,strands).map(line=>{const c=[0,1].map(k=>line.reduce((v,p)=>v+p[k],0)/line.length);return line.map(p=>[p[0]-c[0],p[1]-c[1]]);});
  const room=Object.assign(roomFor(signs),{model,keep}), pull=(start,rounds,reach,luck)=>shorten(start,strands,signs,images,code,n,d.symmetry?.startsWith("spin"),rounds,room,reach,luck);
  /** Lay round cords along the lines and measure them; where they collide, `mend` leaves more room for the next pull. */
  const measure=lines=>{
    const smooth=lines.map((line,k)=>{const fine=curve(line,strands[k].closed,6);return resample(fine,Math.min(6000,Math.round(arcLengths(fine).at(-1)/.3)),false);});
    const laid=lay(smooth,strands,signs,n), totals=smooth.map(l=>arcLengths(l).at(-1)), length=totals.reduce((a,b)=>a+b);
    if(!laid.lanes)return {length,least:0,sharpest:Infinity,mend(){
      if(laid.lost)room.apart=Math.min(200,room.apart*1.7);
      else for(const r of room)for(let i=0;i<r.length;i++)r[i]+=.2;
    }};
    const {least,sharpest,spots}=clearance(laid.lanes,n,closed,.99,1.35);
    return {length,least,sharpest,good:!spots.length,made:{lines:smooth,heights:laid.lanes.map(l=>l.map(p=>p[2])),closed},
      mend(by=least<.9||sharpest>1.8?.5:.25){widen(room,laid.where,totals,closed,spots.map(([a,s])=>[Math.floor(a/n),s]),by);}};
  };
  // Set out from the drawing, or from the same knot already tightened with another number of cords.
  const start=from?symmetrise(from.made.lines.map((line,k)=>resample(line,size,strands[k].closed)),d.symmetry,strands).paths.map(line=>line.map(p=>p.map(v=>v*n/from.n)))
    :paths.map(line=>line.map(p=>p.map(v=>v/(1.125*trace.fill[5])*(n+1)/6)));
  if(from&&signature(visitsOf(strands,close(start,strands),1))!==code)throw Object.assign(new Error(trace.id+" "+n+"本: 交差が変わってしまう出発点です。"),{stuck:true});
  let lines, best=null, tries=0;
  if(from)for(let size=1;!best&&size<1.6;size+=.03,tries++){
    lines=start.map(line=>line.map(p=>p.map(v=>v*size)));
    const now=measure(lines);
    if(!now.good)continue;
    best={...now,lines};
    // It already shows where the cords need more room than usual: do not close that up again.
    room.learn=true;cost(close(lines,strands),strands,signs,n,.3,room);room.learn=false;
  }
  // The search is a matter of luck: set out three times, and go on with the shortest.
  else{
  const [[,open]]=[11,57,203].map(luck=>{const line=pull(start,Math.round(rounds/2),.8*n,luck);return [cost(close(line,strands),strands,signs,n,.3,room),line];}).sort((a,b)=>a[0]-b[0]);
  lines=pull(open,rounds,.4*n);
  for(;tries<60;tries++){
    const now=measure(lines);
    talk(n,tries,now.least.toFixed(3),now.sharpest.toFixed(2),now.length.toFixed(0));
    // A bend slightly tighter than wished is kept in reserve; an overlap never is.
    if(now.good||(now.least>=.99&&now.sharpest<=1.7&&(!best||now.sharpest<best.sharpest)))best={...now,lines};
    if(now.good||(best&&tries>=20))break;
    now.mend();
    // Nowhere to go from here: open the knot up and pull again, keeping most of what was learnt.
    if(tries%14===13){for(const r of room)for(let i=0;i<r.length;i++)r[i]*=.6;lines=pull(start.map(line=>line.map(p=>p.map(v=>v*1.3))),rounds,.8*n);}
    else lines=pull(lines,1500,.25*n);
    if(tries>=40)lines=lines.map(line=>line.map(p=>p.map(v=>v*1.02)));
  }
  }
  if(!best)throw Object.assign(new Error(trace.id+" "+n+"本: 食い込まない形が見つかりません。"),{stuck:true});
  // More room was left than turned out to be needed. Take it back bit by bit, until the cords only just clear each other.
  const first=best.length;
  for(let step=0,missed=0,share=.3;step<14&&missed<(from?5:3);step++){
    const kept=room.map(r=>Float64Array.from(r));
    for(const r of room)for(let i=0;i<r.length;i++)r[i]=Math.max(-.6,r[i]-Math.max(.1,r[i])*share-.03);
    let trial=pull(best.lines,7000,.4*n), now=measure(trial);
    for(let k=0;k<4&&!now.good&&now.length<best.length;k++){now.mend(.12);trial=pull(trial,2000,.12*n);now=measure(trial);}
    if(now.good&&now.length<best.length*.997){best={...now,lines:trial};missed=0;}
    else{room.forEach((r,k)=>r.set(kept[k]));missed++;share*=.6;}
    talk(n,"詰め",step,now.good?"可":"不可",now.length.toFixed(0),"最短",best.length.toFixed(0));
  }
  const {made,least,sharpest,length}=best, across=[0,1].map(k=>{const all=made.lines.flat().map(p=>p[k]);return (Math.max(...all)-Math.min(...all)+n).toFixed(1);}), heights=made.heights.flat();
  return {made,note:[trace.id,n+"本","試行",tries,"長さ",first.toFixed(0)+"→"+length.toFixed(0),"最小の間隔",least.toFixed(3),"曲げ",sharpest.toFixed(2),"幅",across.join("×"),"厚み",(heights.reduce((a,b)=>Math.max(a,b))-heights.reduce((a,b)=>Math.min(a,b))+1).toFixed(1)].join(" ")};
}
const readTrace=key=>readFile(new URL("traces/"+key+".json",import.meta.url),"utf8").then(JSON.parse);
if(!isMainThread&&workerData?.tighten)parentPort.on("message",async({key,n,from})=>{
  try{parentPort.postMessage({key,n,...tighten(await readTrace(key),drawings.find(d=>d.key===key),n,{from,rounds:Number(process.env.ROUNDS??16000),talk:process.env.TALK?(...a)=>console.log(key,...a):undefined})});}
  catch(error){parentPort.postMessage({key,n,error:error.message});}
});
else if(process.argv[1]?.replaceAll("\\","/").endsWith("knots/tighten.mjs")){
  // 蝶と片わなは、輪を残したまま中央だけを締める結びで、線を短くする計算では輪がつぶれる。
  const apart=new Set(["chou","katawana"]), only=process.argv.slice(2), keys=drawings.map(d=>d.key).filter(key=>!apart.has(key)&&(!only.length||only.includes(key)));
  const jobs=[5,3].flatMap(n=>keys.map(key=>({key,n}))), done=new Map(keys.map(key=>[key,{}]));
  await mkdir(out,{recursive:true});
  // KEEP names a folder that holds each finished count, so that a stopped run can go on from there.
  const keep=process.env.KEEP&&pathToFileURL(process.env.KEEP+"/");
  if(keep){
    await mkdir(keep,{recursive:true});
    for(const key of keys)for(let n=1;n<=7;n++){
      const made=await readFile(new URL(`${key}-${n}.json`,keep),"utf8").then(JSON.parse,()=>null), job=jobs.findIndex(j=>j.key===key&&j.n===n);
      if(made){done.get(key)[n]=made;if(job>=0)jobs.splice(job,1);}
    }
  }
  const save=async(key,n,made)=>{done.get(key)[n]=made;if(keep)await writeFile(new URL(`${key}-${n}.json`,keep),JSON.stringify(made));};
  const workers=Array.from({length:Number(process.env.JOBS)||Math.max(1,availableParallelism()-2)},()=>new Worker(new URL(import.meta.url),{workerData:{tighten:true}}));
  const ask=(worker,job)=>new Promise((answer,fail)=>{worker.removeAllListeners();worker.once("error",fail);worker.once("message",answer);worker.postMessage(job);});
  const share=(list,work)=>Promise.all(workers.map(async worker=>{while(list.length)await work(worker,list.shift());}));
  await share(jobs,async(worker,{key,n})=>{
    const {made,note,error}=await ask(worker,{key,n});
    console.log(error?"失敗 "+error:note);
    if(made)await save(key,n,made);
  });
  // The other counts set out from their neighbour, spread to their width; so do those that ended looser than the next.
  const lengthOf=made=>made.lines.reduce((sum,line)=>sum+arcLengths(line).at(-1),0);
  await share([...keys],async(worker,key)=>{
    const all=done.get(key), loose=n=>all[n]?lengthOf(all[n])/n:Infinity, tried=new Set();
    for(;;){
      const next=[1,2,3,4,5,6,7].flatMap(n=>[n-1,n+1].filter(m=>all[m]).map(m=>({n,m,gain:loose(n)/loose(m)}))).filter(({n,m,gain})=>gain>1.03&&!tried.has(n+" "+m+" "+loose(m))).sort((a,b)=>loose(a.m)-loose(b.m))[0];
      if(!next)break;
      const {n,m}=next;tried.add(n+" "+m+" "+loose(m));
      const {made,note,error}=await ask(worker,{key,n,from:{n:m,made:all[m]}}), better=made&&lengthOf(made)<loose(n)*n*.995;
      console.log(`${key} ${m}本→${n}本`,error??note,better?"採用":"そのまま");
      if(better)await save(key,n,made);
    }
    if(Object.values(all).filter(Boolean).length===7){
      const tucked=(await readTrace(key)).strands.map(s=>Boolean(s.tuck));
      await writeFile(new URL(key+".bin",out),encode(Object.fromEntries(Object.entries(all).map(([n,made])=>[n,hem(made,+n,tucked)]))));
    }
    else{console.log("未完成 "+key);process.exitCode=1;}
  });
  for(const worker of workers)await worker.terminate();
}
