import {add, mul, sub} from "../awaji/geometry.mjs";
import {rotate, tangentAt, transformPoint, valueAt} from "./format.mjs";
import {compileDesign} from "./design.mjs";

const endpointTolerance = 1e-4;

// Restrict the original polynomial to a subinterval using its values and derivatives.
function subcurve(start,span,lo,hi,left,right) {
  const a = valueAt(start,span,lo), b = valueAt(start,span,hi);
  const width = (hi-lo)/(span.kind === "line" ? 3 : 1);
  return {kind:"cubic",to:add(b,right),controls:[
    add(add(a,mul(tangentAt(start,span,lo),width)),left),
    add(sub(b,mul(tangentAt(start,span,hi),width)),right)
  ]};
}

function uniqueId(ids,stem) {
  let id = stem;
  for (let i = 2; ids.has(id); i++) id = stem+"-"+i;
  ids.add(id);
  return id;
}

function movePoint(scene,{instance,path,segment,t,offset}) {
  if (!Number.isFinite(t) || t <= 0 || t >= 1 || !Array.isArray(offset) || offset.length !== 3 ||
      !offset.every(Number.isFinite)) throw new Error("Expected an interior parameter and a finite displacement");
  const placement = scene.instances.find(item=>item.id === instance);
  let part = scene.parts.find(item=>item.id === placement?.part);
  if (part && offset.some(value=>value !== 0) &&
      scene.instances.some(item=>item !== placement && item.part === placement.part)) {
    part = structuredClone(part);
    part.id = uniqueId(new Set(scene.parts.map(item=>item.id)),part.id+"-edited");
    scene.parts.push(part);
    placement.part = part.id;
  }
  const route = part?.paths.find(item=>item.id === path);
  const index = route?.segments.findIndex(item=>item.id === segment) ?? -1;
  if (index < 0) throw new Error("Unknown authored span");
  const span = route.segments[index], start = index === 0 ? route.start : route.segments[index-1].to;
  const from = transformPoint(valueAt(start,span,t),placement);
  if (offset.every(value=>value === 0)) return {status:"unchanged",from,to:from};
  const crossings = item=>[item.over,item.under];
  const local = (part.crossings ?? []).flatMap(crossings);
  const world = [...(scene.crossings ?? []).flatMap(crossings),
    ...(scene.attachments ?? []).flatMap(item=>[item.a,item.b])].filter(ref=>ref.instance === instance);
  const refs = [...local,...world].filter(ref=>ref.path === path && ref.segment === segment);
  const locked = [0,1,...refs.map(ref=>ref.t)];
  if (locked.some(at=>Math.abs(at-t)<endpointTolerance)) return {status:"blocked",reason:"locked-point"};
  const lo = Math.max(...locked.filter(at=>at < t)), hi = Math.min(...locked.filter(at=>at > t));
  const breaks = [...new Set([0,lo,t,hi,1])];
  const zero = [0,0,0];
  const inverse = [...mul(placement.rotation.slice(0,3),-1),placement.rotation[3]];
  const displacement = mul(rotate(offset,inverse),1/placement.scale);
  const delta = at=>at === t ? displacement : zero;
  const ids = new Set(route.segments.map(item=>item.id));
  const spans = breaks.slice(1).map((end,i)=>{
    const begin = breaks[i];
    const id = i === 0 ? segment : uniqueId(ids,segment+"-split");
    if (end <= lo || begin >= hi) {
      if (span.kind === "line") return {id,kind:"line",to:valueAt(start,span,end)};
    }
    return {id,...subcurve(start,span,begin,end,delta(begin),delta(end))};
  });
  // References on the split boundaries are assigned to the left piece.
  for (const ref of refs) {
    const i = breaks.slice(1).findIndex(end=>ref.t <= end);
    ref.t = (ref.t-breaks[i])/(breaks[i+1]-breaks[i]);
    ref.segment = spans[i].id;
  }
  route.segments.splice(index,1,...spans);
  const provenance = part.provenance;
  part.provenance = {kind:"authored",...(provenance?.source && {source:provenance.source}),
    note:"曲線上の点を指定した設計編集。"};
  return {status:"applied",from,to:add(from,offset),bounds:[lo,hi]};
}

// Resolve every point against the same authored paths. A prospective change
// to several cords is validated together, with no intermediate commit.
export function sculptDesignPoints(document,commands) {
  if (!Array.isArray(commands) || commands.length === 0 ||
      new Set(commands.map(({instance,path})=>instance+"/"+path)).size !== commands.length) {
    throw new Error("Expected one point edit per distinct placed path");
  }
  const before = compileDesign(document);
  const candidate = structuredClone(document);
  const edits = [];
  for (const command of commands) {
    const edit = movePoint(candidate.scene,command);
    if (edit.status === "blocked") return edit;
    edits.push(edit);
  }
  if (edits.every(edit=>edit.status === "unchanged")) return {status:"unchanged",edits};
  let after;
  try {
    after = compileDesign(candidate);
  } catch (error) {
    return {status:"blocked",reason:"invalid-structure",detail:error.message};
  }
  if (after.report.geometryStatus !== "pass") return {status:"blocked",reason:"geometry-constraint",report:after.report};
  if (after.report.bends.some(item=>item.materialStatus === "below-limit")) {
    return {status:"blocked",reason:"material-constraint",report:after.report};
  }
  const prior = new Map(before.report.crossingWitnesses.map(({id,sense})=>[id,sense]));
  const witnesses = after.report.crossingWitnesses;
  if (prior.size !== witnesses.length || witnesses.some(({id,sense})=>!prior.has(id) || prior.get(id) !== sense)) {
    return {status:"blocked",reason:"crossing-witness-changed"};
  }
  return {status:"applied",document:candidate,edits,compiled:after};
}

export function sculptDesignPoint(document,command) {
  const {edits,...result} = sculptDesignPoints(document,[command]);
  if (!edits) return result;
  const {from,to,bounds} = edits[0];
  return {...result,from,to,...(bounds && {bounds})};
}
