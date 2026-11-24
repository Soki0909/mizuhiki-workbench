import {compileDesign} from "./design.mjs";
import {sweptClearance} from "./swept-clearance.mjs";
import {closestSegments, distance, sub} from "../awaji/geometry.mjs";

// Only positions are interpolated. Everything that identifies a route, a lane or an intent remains authored.
function changesOf(before,target) {
  const changes = [];
  function compare(a,b,path) {
    if (a === b) return;
    const key = path.join("/");
    const editable = /^scene\/(instances\/\d+\/translation|parts\/\d+\/paths\/\d+\/(start|segments\/\d+\/(to|controls\/\d+)))$/.test(key);
    if (editable && [a,b].every(point=>Array.isArray(point) && point.length === 3 && point.every(Number.isFinite))) {
      if (a.some((value,i)=>value !== b[i])) changes.push({path,a,b});
      return;
    }
    if (!a || !b || typeof a !== "object" || typeof b !== "object" || Array.isArray(a) !== Array.isArray(b)) {
      throw new Error("Only position edits are supported: "+key);
    }
    const entries = Object.keys(a);
    if (entries.length !== Object.keys(b).length || entries.some(name=>!Object.hasOwn(b,name))) {
      throw new Error("Edit changed the design structure: "+key);
    }
    for (const name of entries) compare(a[name],b[name],[...path,name]);
  }
  compare(before,target,[]);
  return changes;
}

function shapeAt(before,changes,fraction) {
  const document = structuredClone(before);
  for (const {path,a,b} of changes) {
    const parent = path.slice(0,-1).reduce((object,key)=>object[key],document);
    parent[path.at(-1)] = a.map((value,i)=>value+(b[i]-value)*fraction);
  }
  return document;
}

function motionKind(before,changes) {
  const swept = new Set((before.bundles ?? []).filter(rule=>rule.count > 1).map(rule=>rule.cord));
  const joints = before.joins ?? [];
  if (!swept.size && !joints.length) return "affine-inter-cord";
  if (changes.some(({path})=>path[1] !== "instances")) return "sampled";
  const offsets = new Map(changes.map(({path,a,b})=>[before.scene.instances[Number(path[2])].id,b.map((value,i)=>value-a[i])]));
  const rigidBundles = before.scene.cords.filter(cord=>swept.has(cord.id)).every(({route}) => {
    const initial = offsets.get(route[0].instance) ?? [0,0,0];
    return route.every(({instance})=>(offsets.get(instance) ?? [0,0,0]).every((value,i)=>value === initial[i]));
  });
  if (!rigidBundles) return "sampled";
  return joints.some(join=>join.handle === undefined) ? "bounded-join-inter-cord" : "affine-inter-cord";
}

function joinEnvelope(before,after,document) {
  const zero = [0,0,0];
  const paths = compiled=>new Map((compiled.scene.parts.find(part=>part.id === "generated-joins")?.paths ?? [])
    .map(path=>[path.id,sub(path.segments[0].to,path.start)]));
  const from = paths(before), to = paths(after);
  const bounds = new Map();
  for (const join of document.joins) {
    if (join.handle !== undefined) continue;
    const a = from.get(join.id), b = to.get(join.id);
    if (!a && !b) continue;
    if (!a || !b || closestSegments(zero,zero,a,b).distance <= 1e-5) return {collapsed:join.id};
    // Handle = chord norm/3. Its deviation from affine interpolation is at
    // most |b-a|/6. The two inner Bernstein weights sum to at most 3/4.
    bounds.set(join.cord,Math.max(bounds.get(join.cord) ?? 0,distance(a,b)/8));
  }
  return {bounds:new Map([...after.sources].map(([lane,root])=>[lane,bounds.get(root) ?? 0]))};
}

function witnessState(compiled) {
  const routes = new Map(compiled.model.strands.map(strand=>[strand.id,{
    length:strand.points.length-1,closed:strand.closed,order:[]
  }]));
  const crossings = new Map();
  for (const witness of compiled.report.crossingWitnesses) {
    crossings.set(witness.id,witness);
    witness.cords.forEach((cord,i)=>routes.get(cord).order.push({id:witness.id+"/"+i,at:witness.indices[i]}));
  }
  for (const route of routes.values()) {
    route.order = route.order.sort((a,b)=>a.at-b.at).map(site=>site.id);
    if (route.closed && route.order.length) {
      const start = route.order.indexOf([...route.order].sort()[0]);
      route.order = [...route.order.slice(start),...route.order.slice(0,start)];
    }
  }
  return {routes,crossings,passages:new Map(compiled.report.passages.map(item=>[item.id,item]))};
}

function motionIssue(previous,next,limit) {
  if (previous.routes.size !== next.routes.size) return {reason:"route-changed"};
  for (const [id,prior] of previous.routes) {
    const route = next.routes.get(id);
    if (!route || prior.length !== route.length || prior.closed !== route.closed) return {reason:"route-changed",id};
    if (JSON.stringify(prior.order) !== JSON.stringify(route.order)) return {reason:"crossing-order-changed",id};
  }
  const moved = (cord,from,to) => {
    const {length,closed} = previous.routes.get(cord);
    const delta = Math.abs(to-from);
    return (closed ? Math.min(delta,length-delta) : delta)/length;
  };
  for (const [id,prior] of previous.crossings) {
    const hit = next.crossings.get(id);
    if (!hit || prior.sense !== hit.sense || prior.cords.some((cord,i)=>cord !== hit.cords[i] ||
      moved(cord,prior.indices[i],hit.indices[i]) > limit)) return {reason:"crossing-witness-changed",id};
  }
  for (const [id,prior] of previous.passages) {
    const passage = next.passages.get(id);
    if (!passage || moved(prior.traveler,prior.index,passage.index) > limit) return {reason:"passage-witness-changed",id};
  }
  return null;
}

export function guardDesignEdit(before,target,{steps = 16, refinements = 8, maxWitnessMotion = 0.08, subdivisions = 32,
  continuous = true} = {}) {
  if (!Number.isInteger(steps) || steps < 2 || steps > 64 || !Number.isInteger(refinements) ||
    refinements < 0 || refinements > 16 || !Number.isFinite(maxWitnessMotion) || maxWitnessMotion <= 0 ||
    maxWitnessMotion > 0.25) throw new Error("Invalid edit sampling options");
  const changes = changesOf(before,target);
  const initial = compileDesign(before,{subdivisions});
  const motionMode = continuous ? motionKind(before,changes) : "sampled";
  if (initial.report.geometryStatus !== "pass") throw new Error("Initial design has unresolved geometry");
  if (initial.report.bends.some(bend=>bend.materialStatus === "below-limit")) {
    throw new Error("Initial design has unresolved material limits");
  }
  let last = {fraction:0,document:before,compiled:initial,state:witnessState(initial)};
  if (!changes.length) return {fraction:1,document:target,compiled:initial,blocked:null,trials:0,motionMode};
  let trials = 0;
  function trial(fraction) {
    trials++;
    const document = fraction === 1 ? target : shapeAt(before,changes,fraction);
    let compiled;
    try {
      compiled = compileDesign(document,{subdivisions});
    } catch (error) {
      return {fraction,reason:"invalid-structure",detail:error.message};
    }
    if (compiled.report.geometryStatus !== "pass") {
      const crossing = compiled.report.crossingIssues[0];
      const passage = compiled.report.passages.find(item=>item.status !== "pass");
      const attachment = compiled.model.attachments?.find(item=>item.status !== "within-range");
      return {fraction,reason:crossing ? "crossing-"+crossing.reason : passage ? "passage-constraint" :
        attachment ? "attachment-constraint" : "geometry-constraint",id:crossing?.crossing ?? passage?.id ?? attachment?.id};
    }
    const material = compiled.report.bends.find(bend=>bend.materialStatus === "below-limit");
    if (material) return {fraction,reason:"material-constraint",id:material.strand};
    const state = witnessState(compiled), issue = motionIssue(last.state,state,maxWitnessMotion);
    if (issue) return {fraction,...issue};
    if (motionMode !== "sampled") {
      const envelope = motionMode === "bounded-join-inter-cord" ? joinEnvelope(last.compiled,compiled,before) : {};
      if (envelope.collapsed) return {fraction,reason:"join-collapse-unresolved",id:envelope.collapsed};
      const bounds = new Map(compiled.model.strands.map(({id})=>[id,(envelope.bounds?.get(id) ?? 0) +
        Math.max(last.compiled.report.chordBounds[id] ?? 0,compiled.report.chordBounds[id] ?? 0)]));
      const contact = sweptClearance(last.compiled.model.strands,compiled.model.strands,bounds);
      if (contact) {
        const absolute = value => last.fraction+value*(fraction-last.fraction);
        const deviation = contact.cords.reduce((sum,id)=>sum+(bounds.get(id) ?? 0),0);
        const temporalDeviation = contact.cords.reduce((sum,id)=>sum+(envelope.bounds?.get(id) ?? 0),0);
        return {fraction,reason:"inter-cord-clearance-unresolved",id:contact.cords.join("/"),
          interval:contact.interval.map(absolute),
          deviation,temporalDeviation,contactAt:contact.contactAt === null || deviation > 0 ? null : absolute(contact.contactAt)};
      }
    }
    last = {fraction,document,compiled,state};
    return null;
  }
  for (let step = 1; step <= steps; step++) {
    let blocked = trial(step/steps);
    if (!blocked) continue;
    const trigger = blocked;
    for (let i = 0; i < refinements; i++) {
      blocked = trial((last.fraction+blocked.fraction)/2) ?? blocked;
    }
    return {fraction:last.fraction,document:last.document,compiled:last.compiled,blocked,trigger,trials,motionMode};
  }
  return {fraction:1,document:last.document,compiled:last.compiled,blocked:null,trials,motionMode};
}
