import {add, arcLengths, cross3, distance, dot, interpolate, mul, projectedCrossings, sub, unit} from "../awaji/geometry.mjs";

const epsilon = 1e-6;

function rulesById(records = [], valid, name) {
  if (!Array.isArray(records)) throw new Error("Invalid " + name);
  const result = new Map();
  for (const rule of records) {
    if (!valid.has(rule?.id) || result.has(rule.id)) throw new Error("Unknown or repeated " + name + ": " + rule?.id);
    result.set(rule.id,rule);
  }
  return result;
}

function pointAt(points, index) {
  const i = Math.floor(index);
  return i === index ? points[i] : add(points[i],mul(sub(points[i+1],points[i]),index-i));
}

function indexAt(lengths, s) {
  let lo = 0, hi = lengths.length-1;
  while (hi-lo > 1) {
    const midpoint = (lo+hi) >>> 1;
    if (lengths[midpoint] <= s) lo = midpoint;
    else hi = midpoint;
  }
  return lo+(s-lengths[lo])/(lengths[hi]-lengths[lo]);
}

function crossingSites(strands, crossings, anchors) {
  const routes = new Map(strands.map(strand => [strand.id,{strand,lengths:arcLengths(strand.points),visits:[]}]));
  const sites = new Map();
  for (const {id,over,under} of crossings) {
    sites.set(id,[over,under].map(({cord},side) => {
      const route = routes.get(cord);
      const center = interpolate(route.lengths,anchors.get(id)[side]);
      const total = route.lengths.at(-1);
      const visit = {route,center:route.strand.closed && center === total ? 0 : center};
      route.visits.push(visit);
      return visit;
    }));
  }
  for (const {strand,lengths,visits} of routes.values()) {
    visits.sort((a,b) => a.center-b.center);
    const total = lengths.at(-1);
    visits.forEach((visit,i) => {
      const previous = visits[i-1]?.center ?? (strand.closed ? visits.at(-1).center-total : 0);
      const next = visits[i+1]?.center ?? (strand.closed ? visits[0].center+total : total);
      // Keep an explicit buffer between neighboring sites. Closed curves also have a per-side cap.
      const cap = strand.closed ? total/4 : total;
      visit.extent = [Math.min(cap,0.45*(visit.center-previous)),Math.min(cap,0.45*(next-visit.center))];
    });
  }
  return sites;
}

// Use a distance on the reference route. Reverse placements and the seam keep the same sample correspondence.
function windowFor({route:{strand,lengths},center}, [before,after]) {
  const total = lengths.at(-1);
  let start = center-before, end = center+after;
  if (!strand.closed) {
    start = Math.max(0,start);
    end = Math.min(total,end);
  }
  if (end-start >= total-epsilon && strand.closed) return null;
  const periods = start < 0 ? [-1,0] : end > total ? [0,1] : [0];
  const ranges = periods.map(period => [
    Math.max(0,start-period*total),
    Math.min(total,end-period*total)
  ]);
  const samples = [];
  for (const [low,high] of ranges) {
    const from = indexAt(lengths,low), to = indexAt(lengths,high);
    if (!samples.length) samples.push(from);
    for (let i = Math.floor(from)+1; i < to; i++) samples.push(i);
    samples.push(to);
  }
  return {ranges,samples,last:lengths.length-1};
}

function sourceIndex(window, index) {
  const lower = Math.floor(index);
  if (lower === index) return window.samples[lower];
  const from = window.samples[lower], to = window.samples[lower+1];
  const result = from + (index-lower)*(to >= from ? to-from : to+window.last-from);
  return result > window.last ? result-window.last : result;
}

function onCrossing(axis, pointsA, pointsB) {
  const right = unit(cross3(axis,Math.abs(axis[2]) > 0.9 ? [1,0,0] : [0,0,1]));
  const up = cross3(axis,right);
  const project = points => points.map(point => [dot(point,right),dot(point,up)]);
  const a = project(pointsA), b = project(pointsB);
  const around = (points,i) => {
    const step = Math.min(0.001,i,points.length-1-i);
    return [pointAt(points,i-step),pointAt(points,i+step)];
  };
  const side = ([x,y],[dx,dy]) => x*dy-y*dx;
  const straddles = (samples, direction, point) =>
    side(sub(samples[0],point),direction) * side(sub(samples[1],point),direction) < 0;
  return projectedCrossings([a,b]).filter(hit => {
    if (hit.a === hit.b || hit.i <= epsilon || hit.j <= epsilon ||
      hit.i >= a.length-1-epsilon || hit.j >= b.length-1-epsilon) return false;
    const pa = around(a,hit.i), pb = around(b,hit.j);
    return straddles(pa,sub(pb[1],pb[0]),hit.xy) && straddles(pb,sub(pa[1],pa[0]),hit.xy);
  }).map(hit => {
    const pa = around(a,hit.i), pb = around(b,hit.j);
    return {...hit,sense:Math.sign(side(sub(pa[1],pa[0]),sub(pb[1],pb[0])))};
  });
}

export function expandConstraints(base, groups, document) {
  const {anchorSamples,...model} = base;
  const windows = rulesById(document.crossingWindows,anchorSamples.crossings,"crossing window");
  const bindings = rulesById(document.attachmentLanes,anchorSamples.attachments,"attachment lane");
  const sites = crossingSites(base.strands,model.crossings,anchorSamples.crossings);
  const crossingIssues = [];
  const crossingSearches = [];
  const crossingWitnesses = [];
  const witnesses = new Map();
  function issue(crossing, reason, over, under) {
    crossingIssues.push({crossing,reason,over,under});
  }
  const crossings = model.crossings.flatMap(crossing => {
    const above = groups.get(crossing.over.cord), below = groups.get(crossing.under.cord);
    const rule = windows.get(crossing.id);
    if (rule && (!Number.isFinite(rule.radius) || rule.radius <= 0)) throw new Error("Invalid crossing radius: "+crossing.id);
    if (above.length === 1 && below.length === 1) {
      crossingWitnesses.push({id:crossing.id,cords:[crossing.over.cord,crossing.under.cord],
        indices:anchorSamples.crossings.get(crossing.id)});
      return [crossing];
    }
    const [a,b] = sites.get(crossing.id);
    const sides = rule ? [[rule.radius,rule.radius],[rule.radius,rule.radius]] : [a.extent,b.extent];
    crossingSearches.push({id:crossing.id,mode:rule ? "authored" : "derived",over:sides[0],under:sides[1]});
    if (!rule && sides.some(side => side.some(value => value <= epsilon))) {
      issue(crossing.id,"unisolated-reference");
      return [];
    }
    const from = windowFor(a,sides[0]), to = windowFor(b,sides[1]);
    if (!from || !to || (above === below && from.ranges.some(([left,right]) =>
      to.ranges.some(([start,end]) => Math.max(left,start) <= Math.min(right,end)+epsilon)))) {
      issue(crossing.id,"overlapping-windows");
      return [];
    }
    return above.flatMap(over => below.flatMap(under => {
      const pointsA = from.samples.map(i => pointAt(over.points,i)), pointsB = to.samples.map(i => pointAt(under.points,i));
      const hits = onCrossing(crossing.axis,pointsA,pointsB);
      if (hits.length !== 1) {
        issue(crossing.id,hits.length ? "ambiguous" : "missing",over.id,under.id);
        return [];
      }
      const pointA = pointAt(pointsA,hits[0].i), pointB = pointAt(pointsB,hits[0].j);
      const depth = dot(sub(pointA,pointB),crossing.axis);
      if (depth <= epsilon) {
        issue(crossing.id,"order",over.id,under.id);
        return [];
      }
      const forward = over.id <= under.id;
      const key = JSON.stringify(forward ? [over.id,under.id] : [under.id,over.id]);
      const pair = forward ? [pointA,pointB] : [pointB,pointA];
      const seen = witnesses.get(key) ?? [];
      if (seen.some(([a,b]) => distance(a,pair[0]) <= epsilon && distance(b,pair[1]) <= epsilon)) {
        issue(crossing.id,"duplicate",over.id,under.id);
        return [];
      }
      seen.push(pair);
      witnesses.set(key,seen);
      const id = crossing.id+":"+over.id+"/"+under.id;
      crossingWitnesses.push({id,cords:[over.id,under.id],sense:hits[0].sense,
        indices:[sourceIndex(from,hits[0].i),sourceIndex(to,hits[0].j)]});
      return [{id,axis:crossing.axis,
        over:{cord:over.id,point:pointA},under:{cord:under.id,point:pointB},depth,
        gap:depth-over.radius-under.radius}];
    }));
  });
  const {attachments} = model;
  const expanded = attachments?.map(attachment => {
    const selections = attachment.cords.map(id => groups.get(id));
    const binding = bindings.get(attachment.id);
    if (binding && !Array.isArray(binding.lanes)) throw new Error("Invalid attachment lanes: "+attachment.id);
    const lanes = binding?.lanes ?? [1,1];
    if (lanes.length !== 2 || !lanes.every((lane,i) => Number.isInteger(lane) && lane > 0 && lane <= selections[i].length)) {
      throw new Error("Invalid attachment lanes: "+attachment.id);
    }
    if (selections.every(group => group.length === 1)) return attachment;
    if (!binding) throw new Error("Bundle attachment requires explicit lanes: "+attachment.id);
    const {indices,gap:range} = anchorSamples.attachments.get(attachment.id);
    const strands = selections.map((group,i) => group[lanes[i]-1]);
    const points = strands.map((strand,i) => selections[i].length === 1 ? attachment.points[i] : pointAt(strand.points,indices[i]));
    const gap = distance(...points)-strands[0].radius-strands[1].radius;
    return {...attachment,cords:strands.map(strand => strand.id),points,gap,
      status:gap < range[0]-1e-5 ? "too-close" : gap > range[1]+1e-5 ? "too-far" : "within-range"};
  });
  return {crossings,crossingIssues,crossingSearches,crossingWitnesses,...(expanded && {attachments:expanded})};
}
