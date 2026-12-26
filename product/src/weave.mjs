// 結びの型から平行束を作る。型は、紐の束の中心線と、交差を通る順・上下だけを持つ（product/knots/traces）。
// 端を裏で留める結びは、端の区間（tuck）を束のいちばん下に置く。
import {arcLengths,interpolate,measureBends,measureGeometry,projectedCrossings} from "../../experiments/awaji/geometry.mjs";
import {sampledScene} from "../../experiments/catalog/observations.mjs";
import {compileScene} from "../../experiments/scene/format.mjs";

const steps=4;
const fail=message=>{throw new Error(message);};

/** Catmull–Rom samples through the points. A closed line ends on its first point. */
export function curve(points,closed=false,count=steps){
  const n=points.length, at=i=>closed?points[(i+n)%n]:points[Math.max(0,Math.min(n-1,i))], out=[];
  for(let i=0;i<(closed?n:n-1);i++){
    const [a,b,c,d]=[at(i-1),at(i),at(i+1),at(i+2)];
    for(let j=0;j<count;j++){
      const t=j/count;
      out.push(b.map((v,k)=>v+.5*t*((c[k]-a[k])+t*((2*a[k]-5*v+4*c[k]-d[k])+t*(-a[k]+3*v-3*c[k]+d[k])))));
    }
  }
  out.push([...(closed?points[0]:points[n-1])]);
  return out;
}
/** Where a line's hidden ends start and stop, as sample indices. */
const visible=(strand,line,count=steps)=>{const [head=0,tail=0]=strand.tuck??[];return [head*count,line.length-1-tail*count];};

/** Crossings of the centre lines in the order each cord meets them; those on hidden ends are left out. */
export function visitsOf(strands,lines,count=steps){
  const visits=lines.map(()=>[]), spans=strands.map((s,i)=>visible(s,lines[i],count));
  const shown=(k,i)=>strands[k].closed||(i>=spans[k][0]&&i<=spans[k][1]);
  let label=0;
  for(const hit of projectedCrossings(lines)){
    if(!shown(hit.a,hit.i)||!shown(hit.b,hit.j))continue;
    label++;
    visits[hit.a].push({label,index:hit.i});visits[hit.b].push({label,index:hit.j});
  }
  return visits.map(list=>list.sort((a,b)=>a.index-b.index));
}

function normals(line,closed){
  const last=line.length-1;
  return line.map((_,i)=>{
    const a=line[i>0?i-1:closed?last-1:0], b=line[i<last?i+1:closed?1:last], x=b[0]-a[0], y=b[1]-a[1], d=Math.hypot(x,y);
    return [-y/d,x/d];
  });
}
/** Lanes of a bundle beside its centre line, lifted by `depth`. Shared with the colour screen. */
export function lanesOf(centre,depth,closed,count,pitch){
  const normal=normals(centre,closed);
  return Array.from({length:count},(_,lane)=>{
    const offset=pitch*(lane-(count-1)/2);
    return centre.map(([x,y],i)=>[x+normal[i][0]*offset,y+normal[i][1]*offset,depth[i]]);
  });
}

/** The centre lines and depths of a bundle of `count` cords; throws when the cords would touch. */
export function weave(trace,count,{diameter=.8,gap=diameter*.125,fill=trace.fill[count],check=true}={}){
  const pitch=diameter+gap, scale=pitch/(1.125*fill), height=diameter*.65+gap/2;
  const lines=trace.strands.map(s=>curve(s.points.map(p=>p.map(v=>v*scale)),s.closed));
  const found=visitsOf(trace.strands,lines);
  const signs=new Map();
  const bases=lines.map((line,k)=>{
    const strand=trace.strands[k], lengths=arcLengths(line), total=lengths.at(-1);
    if(found[k].length!==strand.visits.length)fail("交差の数が型と一致しません。");
    const visits=found[k].map(({label,index},i)=>{
      const sign=strand.visits[i].endsWith("+")?1:-1, s=interpolate(lengths,index);
      if(signs.get(label)===sign)fail("交差の上下が矛盾しています。");
      signs.set(label,sign);
      return {label,sign,level:trace.levels?.[strand.visits[i]]??sign,s,from:s,to:s};
    });
    const [head,tail]=visible(strand,line).map(i=>lengths[i]);
    return {line,lengths,total,visits,closed:Boolean(strand.closed),head:strand.closed?-Infinity:head,tail:strand.closed?Infinity:tail,tucked:Boolean(strand.tuck)};
  });
  const flat=lines.map((_,k)=>lanesOf(lines[k],lines[k].map(()=>0),bases[k].closed,count,pitch).map(path=>path.map(p=>[p[0],p[1]])));
  const lanes=flat.flatMap((paths,k)=>paths.map((path,lane)=>({path,base:bases[k],id:(lines.length>1?trace.strands[k].id+".":"")+"M"+(lane+1)})));
  const around=(base,s,t)=>{const d=Math.abs(s-t);return base.closed?Math.min(d,base.total-d):d;};
  const crossings=[], pairs=new Set();
  for(const {a,b,i,j} of projectedCrossings(lanes.map(l=>l.path))){
    const ends=[[a,i],[b,j]].map(([lane,index])=>{
      const {base,id}=lanes[lane], s=interpolate(base.lengths,index);
      // On a hidden end, the start lies under everything and the finish under that.
      const hidden=s<base.head?1:s>base.tail?2:0;
      if(hidden)return {id,index,hidden};
      if(!base.visits.length)fail("型にない交差ができます。");
      const visit=base.visits.reduce((best,v)=>around(base,v.s,s)<around(base,best.s,s)?v:best);
      return {id,index,s,base,visit,hidden};
    });
    let [first,second]=ends;
    if(first.hidden||second.hidden){
      if(first.hidden===second.hidden)fail("裏で留める端どうしが重なります。");
      if(first.hidden>second.hidden)[first,second]=[second,first];
      crossings.push({id:"t"+first.id+"-"+second.id+"-"+crossings.length,over:{strand:first.id,index:first.index},under:{strand:second.id,index:second.index}});
      continue;
    }
    if(first.visit.label!==second.visit.label||first.visit.sign===second.visit.sign)fail("型にない交差ができます。");
    for(const {visit,base,s,index} of ends){
      // A crossing next to the seam of a closed line belongs to the visit across it.
      const turn=base.closed?Math.round((visit.s-s)/base.total)*base.total:0;
      // Level from the sample before the crossing to the one after it.
      visit.from=Math.min(visit.from,turn+base.lengths[Math.floor(index)]);visit.to=Math.max(visit.to,turn+base.lengths[Math.ceil(index)]);
    }
    if(first.visit.sign<0)[first,second]=[second,first];
    const id="g"+first.visit.label+"-o"+first.id+"-u"+second.id;
    if(pairs.has(id))fail("同じ組の交差が重なります。");
    pairs.add(id);
    crossings.push({id,over:{strand:first.id,index:first.index},under:{strand:second.id,index:second.index}});
  }
  if(pairs.size!==signs.size*count*count)fail("必要な交差が足りません。");
  const depths=bases.map(base=>{
    const flats=[];
    if(base.tucked&&base.head>0)flats.push({from:-Infinity,to:base.head,level:-3});
    const list=base.visits.map(v=>({from:v.from,to:v.to,level:v.level}));
    if(base.closed&&list.length){
      const first=list[0], last=list.at(-1);
      list.unshift({...last,from:last.from-base.total,to:last.to-base.total});
      list.push({...first,from:first.from+base.total,to:first.to+base.total});
    }
    flats.push(...list);
    if(base.tucked&&base.tail<base.total)flats.push({from:base.tail,to:Infinity,level:-5});
    const merged=[];
    for(const next of flats){
      const before=merged.at(-1);
      if(before&&next.from<=before.to){
        if(before.level!==next.level)fail("隣り合う交差が重なります。");
        before.to=Math.max(before.to,next.to);
      }else merged.push({...next});
    }
    return base.lengths.map(s=>{
      if(!merged.length)return 0;
      const k=merged.findIndex(v=>v.to>=s);
      if(k<0)return height*merged.at(-1).level;
      const b=merged[k], a=merged[k-1];
      if(!a||s>=b.from)return height*b.level;
      return height*(a.level+(b.level-a.level)*(1-Math.cos(Math.PI*(s-a.to)/(b.from-a.to)))/2);
    });
  });
  // Beside the place where an end goes under, what is on top follows from the heights themselves.
  const heightAt=({strand,index})=>interpolate(depths[bases.indexOf(lanes.find(l=>l.id===strand).base)],index);
  for(const c of crossings)if(c.id.startsWith("t")&&heightAt(c.over)<heightAt(c.under))[c.over,c.under]=[c.under,c.over];
  const strands=lanes.map(({id,path,base})=>{const z=depths[bases.indexOf(base)];return {id,closed:base.closed,radius:diameter/2,points:path.map((p,i)=>[...p,z[i]])};});
  if(check){
    const {minSelf,minBetween}=measureGeometry(strands);
    if(Math.min(minSelf,minBetween??Infinity)<=1e-6)fail("紐の表面が接触します。");
    if(Math.max(...measureBends(strands).map(b=>b.maxRatio))>=1)fail("曲げが急すぎます。");
  }
  return {strands,crossings,lines,depths,pitch,radius:diameter/2};
}

/** Scene of `count` parallel cords per bundle. `colors` run through the bundles in order. */
export function weaveScene(trace,count,colors,options){
  const {strands,crossings}=weave(trace,count,options);
  const scene=sampledScene({id:"bundle-"+trace.id,crossings,strands:strands.map((s,i)=>({...s,color:colors[i]})),
    provenance:{kind:"generated",source:trace.source,note:[trace.id+" の交差順序から生成した平行束。",trace.scope].filter(Boolean).join(" ")}});
  scene.cords.forEach((cord,i)=>{if(strands[i].closed)cord.closed=true;});
  compileScene(scene);
  return scene;
}
