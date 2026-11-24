import {add, arcLengths, distance, interpolate, mul, projectedCrossings, sampleTrace, sub, unit} from "./geometry.mjs";

const idFor = lane => "M" + (lane+1);
const defaults = ["#a12c4d", "#a5803e"];
const finite = p => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite);
const isColor = color => typeof color === "string" && /^#[\da-f]{6}$/i.test(color);
const crossingKey = (a,b) => a + "/" + b;

export function compareLandmarks(trace, center = sampleTrace(trace.points,16,trace)) {
  const hits = projectedCrossings([center]);
  const landmarks = trace.landmarks;
  if (!landmarks) return {hits, comparisons:[]};
  if (hits.length !== landmarks.length) throw new Error("Reference landmark count changed");
  const [ox,oy] = trace.origin ?? [155,490];
  const scale = trace.scale ?? 1;
  const comparisons = hits.map(({xy:[x,y]},index) => {
    const observed = landmarks[index];
    const projected = [x/scale+ox,oy-y/scale];
    const error = distance(observed,projected);
    if (error > trace.landmarkTolerance) throw new Error("Reference landmark missed: "+(index+1));
    return {group:index+1,observed,projected,error};
  });
  return {hits,comparisons};
}

export function buildModel(trace, {count = trace.defaultCount ?? 2, radius = trace.radius ?? 1.35, spacing = 3.4, height = trace.height ?? 3.1, steps = 16} = {}) {
  if (![1,2].includes(count) || ![radius, spacing, height].every(value => value > 0 && Number.isFinite(value))) {
    throw new Error("Unsupported experiment parameters");
  }
  const center = sampleTrace(trace.points, steps, trace);
  const lengths = arcLengths(center);
  const {hits:baseHits} = compareLandmarks(trace,center);
  const visits = baseHits.flatMap(({i,j}, k) => [{index:i, label:k+1}, {index:j, label:k+1}])
    .sort((a,b) => a.index - b.index);
  const seen = new Map();
  if (visits.length !== trace.visits.length) throw new Error("Reference crossing count changed");
  visits.forEach((visit,k) => {
    const expected = trace.visits[k];
    if (expected !== visit.label+"+" && expected !== visit.label+"-") {
      throw new Error("Reference traversal changed");
    }
    visit.sign = expected.endsWith("+") ? 1 : -1;
    if (seen.get(visit.label) === visit.sign) throw new Error("Reference crossing has equal signs");
    seen.set(visit.label,visit.sign);
    visit.s = interpolate(lengths, visit.index);
  });
  const paths = Array.from({length:count}, (_,lane) => center.map((p,i) => {
    const [dx,dy] = unit(sub(center[Math.min(i+1,center.length-1)],center[Math.max(i-1,0)]));
    return add(p,mul([-dy,dx],spacing*(lane-(count-1)/2)));
  }));
  const pairCounts = new Map();
  const crossings = projectedCrossings(paths).map(({a,b,i,j}) => {
    const nearest = index => {
      const s = interpolate(lengths,index);
      return visits.reduce((best,current) => Math.abs(current.s-s) < Math.abs(best.s-s) ? current : best);
    };
    const first = nearest(i), second = nearest(j);
    if (first.label !== second.label || first.sign === second.sign ||
        Math.abs(first.s-interpolate(lengths,i)) > 5 || Math.abs(second.s-interpolate(lengths,j)) > 5) {
      throw new Error("Lane offset introduced an unexpected crossing");
    }
    const key = first.label + "/" + crossingKey(a,b);
    pairCounts.set(key,(pairCounts.get(key) ?? 0)+1);
    const refs = [{strand:idFor(a), index:i},{strand:idFor(b), index:j}];
    return {group:first.label, over:refs[first.sign === 1 ? 0 : 1], under:refs[first.sign === 1 ? 1 : 0]};
  });
  const plateau = 4;
  function depth(s) {
    const next = visits.findIndex(visit => visit.s >= s);
    if (next < 0) return visits.at(-1).sign * height;
    if (next === 0) return visits[0].sign * height;
    const a = visits[next-1], b = visits[next];
    const margin = Math.min(plateau,(b.s-a.s)*0.3);
    const t = Math.max(0, Math.min(1, (s-a.s-margin)/(b.s-a.s-2*margin)));
    return height * (a.sign+(b.sign-a.sign)*(1-Math.cos(t*Math.PI))/2);
  }
  for (let label = 1; label <= baseHits.length; label++) {
    for (let a = 0; a < count; a++) {
      for (let b = a; b < count; b++) {
        if (pairCounts.get(label + "/" + crossingKey(a,b)) !== (a === b ? 1 : 2)) {
          throw new Error("Missing lane crossing in group " + label);
        }
      }
    }
  }
  return {
    version:1, template:trace.id, units:"diagram", bundle:paths.map((_,lane)=>idFor(lane)),
    strands:paths.map((path,lane) => ({
      id:idFor(lane), radius, color:defaults[lane],
      points:path.map((p,i) => [...p,depth(lengths[i])]),
    })),
    crossings,
  };
}

export function inspectModel(model) {
  if (model?.version !== 1 || typeof model.template !== "string" || model.units !== "diagram" ||
      !Array.isArray(model.bundle) || !Array.isArray(model.strands) || !Array.isArray(model.crossings) ||
      model.strands.length < 1 || model.strands.length > 2) throw new Error("Invalid model format");
  const indices = new Map();
  model.strands.forEach(({id, radius, color, points}, k) => {
    if (typeof id !== "string" || !id || indices.has(id) || id !== model.bundle[k]) {
      throw new Error("Invalid strand or bundle ID");
    }
    if (!isColor(color) || !Number.isFinite(radius) || radius <= 0 ||
        !Array.isArray(points) || points.length < 2 || !points.every(finite)) {
      throw new Error("Invalid strand data: " + id);
    }
    for (let i = 1; i < points.length; i++) {
      const step = distance(points[i-1],points[i]);
      if (step < 1e-6 || step > 6) throw new Error("Invalid path step: " + id);
    }
    indices.set(id,k);
  });
  if (model.bundle.length !== indices.size) throw new Error("Invalid bundle size");
  const hits = projectedCrossings(model.strands.map(({points})=>points));
  if (hits.length !== model.crossings.length) throw new Error("Projected crossing count differs");
  let minDepthGap = Infinity;
  const used = new Set();
  for (const {over,under,group} of model.crossings) {
    if (!Number.isInteger(group) || group < 1) throw new Error("Invalid crossing group");
    const a = indices.get(over?.strand), b = indices.get(under?.strand);
    if (a === undefined || b === undefined || !Number.isFinite(over.index) || !Number.isFinite(under.index)) {
      throw new Error("Invalid crossing reference");
    }
    const oi = over.index, ui = under.index;
    const close = (x,y) => Math.abs(x-y) < 1e-5;
    const hit = hits.find(h =>
      (a === h.a && b === h.b && close(oi,h.i) && close(ui,h.j)) ||
      (a === h.b && b === h.a && close(oi,h.j) && close(ui,h.i)));
    if (!hit || used.has(hit)) throw new Error("Unknown or duplicated projected crossing");
    used.add(hit);
    const z = (strand,k) => interpolate(model.strands[strand].points.map(p=>p[2]),k);
    const depthGap = z(a,oi)-z(b,ui);
    if (depthGap < model.strands[a].radius+model.strands[b].radius) {
      throw new Error("Crossing depth contradicts order or diameter");
    }
    minDepthGap = Math.min(minDepthGap,depthGap);
  }
  return {crossings:hits.length, minDepthGap};
}

export function recolor(model, id, color) {
  if (!isColor(color) || !model.strands.some(strand=>strand.id === id)) throw new Error("Invalid color or strand");
  return {...model,strands:model.strands.map(strand=>strand.id === id ? {...strand,color} : strand)};
}

export function serialize(model) {
  return JSON.stringify(model);
}

export function readModel(json) {
  const model = JSON.parse(json);
  inspectModel(model);
  return model;
}


function matchesGeometry(saved,current) {
  const close = (a,b) => Math.abs(a-b) < 1e-7;
  const sameRef = (a,b) => a.strand === b.strand && close(a.index,b.index);
  return saved.crossings.length === current.crossings.length &&
    saved.crossings.every((hit,i)=>{
      const expected = current.crossings[i];
      return hit.group === expected.group && sameRef(hit.over,expected.over) && sameRef(hit.under,expected.under);
    }) &&
    saved.strands.every(({id,radius,points},i)=>{
      const expected = current.strands[i];
      return id === expected.id && close(radius,expected.radius) && points.length === expected.points.length &&
        points.every((p,k)=>distance(p,expected.points[k]) < 1e-7);
    });
}

export function restoreModel(json,traces) {
  const saved = readModel(json);
  const trace = traces.find(item=>item.id === saved.template);
  const count = saved.strands.length;
  if (trace && (count === 1 || trace.defaultCount !== 1)) {
    const heights = trace.legacyHeight === undefined ? [trace.height] : [trace.height,trace.legacyHeight];
    for (const height of heights) {
      const current = buildModel(trace,{count,height});
      if (matchesGeometry(saved,current)) {
        return {
          legacy: height !== undefined && height === trace.legacyHeight,
          model:saved.strands.reduce((state,{id,color})=>recolor(state,id,color),current)
        };
      }
    }
  }
  throw new Error("このデモから保存したモデルを選んでください");
}
