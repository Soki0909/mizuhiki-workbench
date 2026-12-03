import {arcLengths,distance,interpolate,projectedCrossings,sampleTrace} from "../awaji/geometry.mjs";
import {compileScene,format} from "../scene/format.mjs";

function cite(source,note) {
  return {kind:"source-trace",source,note};
}

export function sampledScene({id,source,note,strands,crossings,provenance=cite(source,note)}) {
  const paths = strands.map(({id,points})=>({
    id,start:points[0],segments:points.slice(1).map((to,i)=>({id:"s"+i,kind:"line",to}))
  }));
  const indexed = new Map(paths.map(path=>[path.id,path]));
  const anchor = ({strand,index})=>{
    const path = indexed.get(strand);
    const i = Math.min(Math.floor(index),path.segments.length-1);
    return {path:strand,segment:path.segments[i].id,t:index-i};
  };
  const part = {id,provenance,paths,crossings:crossings.map(({id,over,under})=>
    ({id,axis:[0,0,1],over:anchor(over),under:anchor(under)}))};
  return {
    format,version:1,units:"design",parts:[part],
    instances:[{id:"main",part:id,translation:[0,0,0],rotation:[0,0,0,1],scale:1}],
    cords:strands.map(({id,radius,color})=>({id,radius,color,closed:false,route:[{instance:"main",path:id}]})),
    crossings:[]
  };
}

// Projects source traces, pairs independently marked landmarks, then assigns continuous depth.
export function compileObservation(observation,{steps=16}={}) {
  const {id,source,origin,scale,depth,tolerancePixels} = observation;
  const paths = observation.strands.map(strand=>sampleTrace(strand.points,steps,observation));
  const arc = paths.map(arcLengths);
  const raw = projectedCrossings(paths);
  const labels = observation.crossings;
  if (raw.length!==labels.length) throw new Error("Observed crossing count mismatch: "+id);
  const hits = raw.map(hit=>{
    const estimated = [hit.xy[0]/scale+origin[0],origin[1]-hit.xy[1]/scale];
    const candidates = labels.filter(mark=>distance(mark.xy,estimated)<=tolerancePixels);
    if (candidates.length!==1) throw new Error("Unresolved source landmark: "+id+" "+estimated);
    return {...hit,label:candidates[0].id,errorPixels:distance(candidates[0].xy,estimated),estimated};
  });
  if (new Set(hits.map(hit=>hit.label)).size!==labels.length) throw new Error("Repeated source landmark: "+id);
  const signs = new Map();
  const strands = observation.strands.map(({id:strandId,visits:expected,radius,color},lane)=>{
    const visits = hits.flatMap(hit=>[
      ...(hit.a===lane ? [{label:hit.label,index:hit.i,side:"a"}] : []),
      ...(hit.b===lane ? [{label:hit.label,index:hit.j,side:"b"}] : [])
    ]).sort((a,b)=>a.index-b.index);
    if (expected.length!==visits.length) throw new Error("Observed traversal length mismatch: "+strandId);
    visits.forEach((visit,i)=>{
      if (![visit.label+"+",visit.label+"-"].includes(expected[i])) {
        throw new Error("Observed traversal order mismatch: "+strandId);
      }
      visit.sideSign = expected[i].endsWith("+") ? 1 : -1;
      visit.s = interpolate(arc[lane],visit.index);
      signs.set(visit.label+"/"+visit.side,visit.sideSign);
    });
    if (!visits.length) return {id:strandId,radius,color,points:paths[lane].map(p=>[...p,0])};
    let following = 0;
    const points = paths[lane].map((point,i)=>{
      const s = arc[lane][i];
      while (following<visits.length && visits[following].s<s) following++;
      const a = visits[Math.max(0,following-1)], b = visits[Math.min(following,visits.length-1)];
      if (a===b || a.sideSign===b.sideSign) return [...point,depth*a.sideSign];
      const interval = b.s-a.s;
      const hold = Math.min(interval*0.28,depth*1.5);
      const t = Math.max(0,Math.min(1,(s-a.s-hold)/(interval-2*hold)));
      return [...point,depth*(a.sideSign+(b.sideSign-a.sideSign)*(1-Math.cos(t*Math.PI))/2)];
    });
    return {id:strandId,radius,color,points};
  });
  const crossings = hits.map(({label,a,b,i,j})=>{
    const first = signs.get(label+"/a"), second = signs.get(label+"/b");
    if (!first || first!==-second) throw new Error("Conflicting source crossing signs: "+id+"/"+label);
    const one = {strand:strands[a].id,index:i}, two = {strand:strands[b].id,index:j};
    return {id:label,over:first>0?one:two,under:first>0?two:one};
  });
  const scene = sampledScene({id,source,note:observation.locator,strands,crossings,
    ...(observation.basis === "rope" && {provenance:{kind:"generated",source,note:observation.locator}})});
  compileScene(scene);
  return {scene,landmarks:hits.map(({label,estimated,errorPixels})=>({label,estimated,errorPixels}))};
}
