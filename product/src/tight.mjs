// 締めた姿。knots/shapes/tight.json の中心線（束の幅を 1 とした長さ）から、触れ合う紐の束を作る。
// 交差は束ごとの上下に従い、上下の入れ替わりは紐ごとに、隣の交差との中ほどで行う。
import {curve,lanesOf,visitsOf} from "./weave.mjs";
import {arcLengths} from "../../experiments/awaji/geometry.mjs";

const unit=400, pitch=.9;
/** Every place where two of the lines cross, as fractional sample indices. */
function hits(lines,cell){
  const grid=new Map(), out=[];
  lines.forEach((line,a)=>{
    for(let i=0;i<line.length-1;i++){
      const p=line[i], q=line[i+1], seen=new Set();
      for(let x=Math.floor(Math.min(p[0],q[0])/cell);x<=Math.floor(Math.max(p[0],q[0])/cell);x++)for(let y=Math.floor(Math.min(p[1],q[1])/cell);y<=Math.floor(Math.max(p[1],q[1])/cell);y++){
        const key=x*4096+y;
        let list=grid.get(key);
        if(!list)grid.set(key,list=[]);
        for(const other of list){
          if(seen.has(other))continue;
          seen.add(other);
          const [b,j]=other, r=lines[b][j], s=lines[b][j+1];
          const ux=q[0]-p[0],uy=q[1]-p[1],vx=s[0]-r[0],vy=s[1]-r[1],d=ux*vy-uy*vx;
          if(!d)continue;
          const t=((r[0]-p[0])*vy-(r[1]-p[1])*vx)/d, w=((r[0]-p[0])*uy-(r[1]-p[1])*ux)/d;
          if(t>=0&&t<1&&w>=0&&w<1)out.push({a,i:i+t,b,j:j+w});
        }
        list.push([a,i]);
      }
    }
  });
  return out;
}
/** Cords of the tightened knot, in the units of the loose ones: `lanes` of [x,y,z] and which are closed. */
export function tightLanes(entry,count){
  const size=pitch*count, radius=count>1?pitch*.52:pitch*.47;
  const plain=entry.strands.map(s=>curve(Array.from({length:s.points.length/2},(_,i)=>[s.points[2*i],s.points[2*i+1]]),s.closed,1));
  // The crossings are read off the stored points themselves; the line drawn between them is smoother.
  const found=visitsOf(entry.strands,plain,1), scaled=plain.map(line=>line.map(p=>p.map(v=>v/unit*size)));
  const lines=scaled.map((line,k)=>entry.strands[k].closed?curve(line.slice(0,-1),true,2):curve(line,false,2));
  const bases=lines.map((line,k)=>{
    const {sides,closed=false,tuck}=entry.strands[k], lengths=arcLengths(line), at=i=>{const f=Math.min(lengths.length-1,Math.floor(i));return lengths[f]+((lengths[f+1]??lengths[f])-lengths[f])*(i-f);};
    if(sides.length!==found[k].length)throw new Error("交差の数が型と一致しません。");
    return {line,lengths,at,closed,total:lengths.at(-1),visits:found[k].map(({label,index},i)=>({label,s:at(index*2),sign:sides[i]==="O"?1:-1})),
      head:tuck?at(tuck[0]*2):-Infinity,tail:tuck?at(line.length-1-tuck[1]*2):Infinity};
  });
  const lanes=bases.flatMap((base,k)=>lanesOf(base.line,base.line.map(()=>0),base.closed,count,pitch).map(points=>({points,base,k,ranges:base.visits.map(v=>({from:v.s,to:v.s,met:false}))})));
  const between=(base,s,t)=>{const d=s-t;return base.closed?d-Math.round(d/base.total)*base.total:d;};
  for(const {a,i,b,j} of hits(lanes.map(l=>l.points),pitch)){
    const A=lanes[a],B=lanes[b],s=A.base.at(i),t=B.base.at(j);
    if(s<A.base.head||s>A.base.tail||t<B.base.head||t>B.base.tail)continue;
    let best=null;
    A.base.visits.forEach((v,m)=>{const near=Math.abs(between(A.base,s,v.s));if(near<size*1.6)B.base.visits.forEach((w,n)=>{
      if(w.label!==v.label||(A.base===B.base&&m===n))return;
      const off=near+Math.abs(between(B.base,t,w.s));
      if(off<size*2.6&&(!best||off<best.off))best={off,m,n};
    });});
    if(!best)continue;
    for(const [lane,at,m] of [[A,s,best.m],[B,t,best.n]]){
      const v=lane.base.visits[m], r=lane.ranges[m], here=v.s+between(lane.base,at,v.s);
      if(!r.met)r.from=r.to=here;else{r.from=Math.min(r.from,here);r.to=Math.max(r.to,here);}
      r.met=true;
    }
  }
  const height=radius*1.02;
  for(const {points,base,ranges} of lanes){
    const flats=base.visits.map((v,m)=>({...ranges[m],level:v.sign}));
    if(base.closed&&flats.length){const f=flats[0],l=flats.at(-1);flats.unshift({...l,from:l.from-base.total,to:l.to-base.total});flats.push({...f,from:f.from+base.total,to:f.to+base.total});}
    if(!base.closed&&flats.length){flats[0].from=Math.min(flats[0].from,base.visits[0].s);flats.at(-1).to=Math.max(flats.at(-1).to,base.visits.at(-1).s);}
    // A hidden end dives only once its cord is clear of the crossing next to it.
    if(base.head>0&&Number.isFinite(base.head))flats.unshift({from:-Infinity,to:Math.min(base.head,(flats[0]?.from??Infinity)-pitch*2.2),level:-3});
    if(Number.isFinite(base.tail))flats.push({from:Math.max(base.tail,(flats.at(-1)?.to??-Infinity)+pitch*2.2),to:Infinity,level:-5});
    let k=0;
    points.forEach((p,i)=>{
      const s=base.lengths[i];
      const middle=n=>{const a=flats[n],b=flats[n+1], half=Math.max(pitch*.55,(b.from-a.to)/2-pitch*.5), c=Number.isFinite(a.to)&&Number.isFinite(b.from)?(a.to+b.from)/2:a.to;return [c-half,c+half];};
      while(k<flats.length-1&&s>middle(k)[1])k++;
      let z=flats[k]?.level??0;
      if(k<flats.length-1){const [from,to]=middle(k), t=Math.min(1,Math.max(0,(s-from)/(to-from)));z+=(flats[k+1].level-z)*t*t*(3-2*t);}
      p[2]=z*height;
    });
  }
  return {radius,lanes};
}
