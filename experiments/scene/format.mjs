import {add, cross3, distance, dot, mul, sub, unit} from "../awaji/geometry.mjs";

export const format = "mizuhiki-scene";
const epsilon = 1e-5;
const validId = value => typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9_.-]*$/.test(value);
const vector = (value,n=3) => Array.isArray(value) && value.length === n && value.every(Number.isFinite);
const length = value => Math.hypot(...value);
const pointBetween = (a,b,t) => add(mul(a,1-t),mul(b,t));
const fail = message => { throw new Error(message); };

function index(items,where,{optional = false} = {}) {
  if (!Array.isArray(items) || (!optional && items.length === 0)) fail("Expected items: "+where);
  const result = new Map();
  for (const item of items) {
    if (!validId(item?.id) || result.has(item.id)) fail("Invalid or duplicate ID: "+where);
    result.set(item.id,item);
  }
  return result;
}

export function rotate(point,rotation) {
  const axis = rotation.slice(0,3);
  const twice = mul(cross3(axis,point),2);
  return add(point,add(mul(twice,rotation[3]),cross3(axis,twice)));
}

export function transformPoint(point,instance) {
  return add(mul(rotate(point,instance.rotation),instance.scale),instance.translation);
}

export function valueAt(start,segment,t) {
  if (segment.kind === "line") return pointBetween(start,segment.to,t);
  const [left,right] = segment.controls;
  const a = pointBetween(start,left,t), b = pointBetween(left,right,t), c = pointBetween(right,segment.to,t);
  return pointBetween(pointBetween(a,b,t),pointBetween(b,c,t),t);
}

export function tangentAt(start,segment,t) {
  if (segment.kind === "line") return sub(segment.to,start);
  const [left,right] = segment.controls;
  return add(add(mul(sub(left,start),(1-t)**2),mul(sub(right,left),2*t*(1-t))),mul(sub(segment.to,right),t*t));
}

function validatePath(path,partId) {
  const key = partId+"/"+path.id;
  if (!vector(path.start)) fail("Invalid path start: "+key);
  const segments = index(path.segments,key);
  let previous = path.start;
  const spans = new Map();
  for (const segment of segments.values()) {
    if (!vector(segment.to) || !["line","cubic"].includes(segment.kind)) fail("Invalid segment: "+key+"/"+segment.id);
    if (segment.kind === "line" && distance(previous,segment.to) <= epsilon) fail("Zero-length line: "+key);
    if (segment.kind === "cubic") {
      if (!Array.isArray(segment.controls) || segment.controls.length !== 2 ||
          !segment.controls.every(value=>vector(value))) fail("Invalid Bézier controls: "+key);
      if ([segment.to,...segment.controls].every(point=>distance(previous,point)<=epsilon)) fail("Zero-length cubic: "+key);
    }
    spans.set(segment.id,{start:previous,segment});
    previous = segment.to;
  }
  return {path,spans};
}

function sample(path,instance,subdivisions) {
  const points = [transformPoint(path.start,instance)];
  let previous = path.start;
  for (const segment of path.segments) {
    const count = segment.kind === "line" ? 1 : subdivisions;
    for (let step = 1; step <= count; step++) points.push(transformPoint(valueAt(previous,segment,step/count),instance));
    previous = segment.to;
  }
  return points;
}

function chordBound(path,scale,subdivisions) {
  let maximum = 0, start = path.start;
  for (const segment of path.segments) {
    if (segment.kind === "cubic") {
      const [a,b] = segment.controls;
      const first = add(sub(start,a),sub(b,a)), last = add(sub(a,b),sub(segment.to,b));
      // The second derivative is linear; the maximum of its norm is at an endpoint.
      const bound = 6*scale*Math.max(Math.hypot(...first),Math.hypot(...last))/(8*subdivisions**2);
      maximum = Math.max(maximum,bound);
    }
    start = segment.to;
  }
  return maximum;
}

function anchor(paths,ref,id) {
  const span = paths.get(ref?.path)?.spans.get(ref?.segment);
  if (!span || !Number.isFinite(ref.t) || ref.t<0 || ref.t>1) fail("Invalid crossing segment/parameter: "+id);
  return {point:valueAt(span.start,span.segment,ref.t),tangent:tangentAt(span.start,span.segment,ref.t)};
}

function crossingDepth(id,axis,above,below) {
  if (!vector(axis) || Math.abs(length(axis)-1)>epsilon) fail("Invalid crossing axis: "+id);
  const offset = sub(above.point,below.point);
  const depth = dot(offset,axis);
  if (!Number.isFinite(depth) || depth<=epsilon || length(sub(offset,mul(axis,depth)))>epsilon) {
    fail("Crossing alignment or order: "+id);
  }
  const planar = tangent => sub(tangent,mul(axis,dot(tangent,axis)));
  const a = planar(above.tangent), b = planar(below.tangent);
  if (!(length(a)>epsilon && length(b)>epsilon && Math.abs(dot(cross3(unit(a),unit(b)),axis))>1e-4)) {
    fail("Crossing is not transverse: "+id);
  }
  return depth;
}

export function compileScene(scene,{subdivisions = 16, includeAnchorSamples = false} = {}) {
  if (scene?.format !== format || scene.version !== 1 || !["design","mm"].includes(scene.units) ||
      !Number.isInteger(subdivisions) || subdivisions < 4 || subdivisions > 128) fail("Unsupported scene format or sampling");
  const definitions = index(scene.parts,"parts");
  const parts = new Map();
  for (const [id,part] of definitions) {
    if (part.provenance !== undefined) {
      const origin = part.provenance;
      if (!["source-trace","authored","generated"].includes(origin?.kind) ||
          ((origin.kind === "source-trace" || origin.source !== undefined) &&
            (typeof origin.source !== "string" || !origin.source.trim())) ||
          (origin.note !== undefined && typeof origin.note !== "string")) fail("Invalid provenance: "+id);
    }
    const paths = new Map([...index(part.paths,id)].map(([pathId,path])=>[pathId,validatePath(path,id)]));
    const crossings = index(part.crossings,id+"/crossings",{optional:true});
    for (const item of crossings.values()) {
      const key = id+"/"+item.id;
      crossingDepth(key,item.axis,anchor(paths,item.over,key),anchor(paths,item.under,key));
    }
    parts.set(id,{paths,crossings});
  }

  const instances = index(scene.instances,"instances");
  const paths = new Map();
  for (const [id,instance] of instances) {
    const part = parts.get(instance.part);
    if (!part || !vector(instance.translation) || !vector(instance.rotation,4) ||
        Math.abs(length(instance.rotation)-1)>epsilon || !(instance.scale>0) || !Number.isFinite(instance.scale)) {
      fail("Invalid placement: "+id);
    }
    for (const [pathId,path] of part.paths) paths.set(id+"/"+pathId,{instance,...path});
  }
  const resolve = ref => {
    const key = ref?.instance+"/"+ref?.path, record = paths.get(key);
    if (!record) fail("Unknown instance/path: "+key);
    return {key,record};
  };
  const owners = new Map();
  const sampleOffsets = new Map();
  const chordBounds = new Map();
  const strands = [];
  for (const [id,cord] of index(scene.cords,"cords")) {
    if (!(cord.radius>0) || !Number.isFinite(cord.radius) || typeof cord.color !== "string" ||
        !/^#[a-f\d]{6}$/i.test(cord.color) || typeof cord.closed !== "boolean" ||
        !Array.isArray(cord.route) || cord.route.length === 0) fail("Invalid cord: "+id);
    const points = [];
    let maximum = 0, seamError = 0;
    for (const item of cord.route) {
      const {key,record} = resolve(item);
      if (owners.has(key)) fail("Path already has a cord: "+key);
      if (item.reverse !== undefined && typeof item.reverse !== "boolean") fail("Invalid route direction: "+key);
      const next = sample(record.path,record.instance,subdivisions);
      if (item.reverse) next.reverse();
      if (points.length && distance(points.at(-1),next[0]) > epsilon) fail("Disconnected route: "+id+" at "+key);
      if (includeAnchorSamples) {
        maximum = Math.max(maximum,chordBound(record.path,record.instance.scale,subdivisions));
        if (points.length) seamError = Math.max(seamError,distance(points.at(-1),next[0]));
        const spans = new Map();
        let offset = 0;
        for (const segment of record.path.segments) {
          const count = segment.kind === "line" ? 1 : subdivisions;
          spans.set(segment.id,{offset,count});
          offset += count;
        }
        sampleOffsets.set(key,{start:Math.max(0,points.length-1),last:offset,reverse:item.reverse,spans});
      }
      for (let i = points.length ? 1 : 0; i < next.length; i++) points.push(next[i]);
      owners.set(key,id);
    }
    if (!vector(points[0])) fail("Degenerate samples: "+id);
    const close = distance(points[0],points.at(-1)) <= epsilon;
    if (cord.closed !== close) fail("Open/closed endpoints disagree: "+id);
    if (cord.closed && points.length < 4) fail("Too few closed samples: "+id);
    if (includeAnchorSamples) {
      if (cord.closed) seamError = Math.max(seamError,distance(points.at(-1),points[0]));
      chordBounds.set(id,maximum+seamError);
    }
    if (cord.closed) points[points.length-1] = points[0];
    for (let i = 1; i < points.length; i++) {
      if (!vector(points[i]) || distance(points[i-1],points[i])<=epsilon) fail("Degenerate samples: "+id);
    }
    strands.push({id,radius:cord.radius,color:cord.color,closed:cord.closed,points});
  }
  if (owners.size !== paths.size) fail("Unassigned path in placed part");
  const strandById = new Map(strands.map(strand=>[strand.id,strand]));

  function location(ref) {
    const {key,record} = resolve(ref);
    const local = anchor(parts.get(record.instance.part).paths,ref,key);
    const samples = sampleOffsets.get(key);
    const span = samples?.spans.get(ref.segment);
    const position = span && span.offset + span.count*ref.t;
    return {
      cord:owners.get(key),
      point:transformPoint(local.point,record.instance),
      tangent:rotate(local.tangent,record.instance.rotation),
      index:samples && samples.start + (samples.reverse ? samples.last-position : position)
    };
  }

  const anchorSamples = {crossings:new Map(),attachments:new Map(),chordBounds};
  function crossing(id,axis,over,under) {
    const above = location(over), below = location(under);
    const depth = crossingDepth(id,axis,above,below);
    const gap = depth-strandById.get(above.cord).radius-strandById.get(below.cord).radius;
    if (includeAnchorSamples) anchorSamples.crossings.set(id,[above.index,below.index]);
    return {id,axis,over:{cord:above.cord,point:above.point},under:{cord:below.cord,point:below.point},depth,gap};
  }

  const crossings = [];
  for (const [id,instance] of instances) {
    for (const item of parts.get(instance.part).crossings.values()) {
      crossings.push(crossing(id+"/"+item.id,rotate(item.axis,instance.rotation),
        {...item.over,instance:id},{...item.under,instance:id}));
    }
  }
  for (const item of index(scene.crossings,"crossings",{optional:true}).values()) {
    crossings.push(crossing(item.id,item.axis,item.over,item.under));
  }
  const result = {strands,crossings};
  if (scene.attachments !== undefined) {
    result.attachments = [...index(scene.attachments,"attachments",{optional:true}).values()].map(item=>{
      if (!["tie","adhesive","contact"].includes(item.kind) || !vector(item.gap,2) || item.gap[0]>item.gap[1]) {
        fail("Invalid attachment: "+item.id);
      }
      const same = ["instance","path","segment","t"].every(key=>item.a?.[key]===item.b?.[key]);
      if (same) fail("Attachment anchors must differ: "+item.id);
      const a = location(item.a), b = location(item.b);
      const gap = distance(a.point,b.point)-strandById.get(a.cord).radius-strandById.get(b.cord).radius;
      if (!Number.isFinite(gap)) fail("Invalid attachment geometry: "+item.id);
      if (includeAnchorSamples) anchorSamples.attachments.set(item.id,{indices:[a.index,b.index],gap:item.gap});
      return {id:item.id,kind:item.kind,cords:[a.cord,b.cord],points:[a.point,b.point],gap,
        status:gap<item.gap[0]-epsilon ? "too-close" : gap>item.gap[1]+epsilon ? "too-far" : "within-range"};
    });
  }
  return includeAnchorSamples ? {...result,anchorSamples} : result;
}

export function recolorScene(scene,id,color) {
  if (typeof color !== "string" || !/^#[a-f\d]{6}$/i.test(color) ||
      !scene.cords.some(cord=>cord.id === id)) fail("Invalid cord or color");
  return {...scene,cords:scene.cords.map(cord=>cord.id === id ? {...cord,color} : cord)};
}

export function axisRotation(axis,angle) {
  return [...mul(unit(axis),Math.sin(angle/2)),Math.cos(angle/2)];
}

export function attachPath(from,to,{id = "bridge",handle = 12} = {}) {
  if (!Number.isFinite(handle) || handle<=epsilon) fail("Invalid connector handle");
  const end = transformPoint(from.path.segments.at(-1).to,from.instance);
  const start = transformPoint(to.path.start,to.instance);
  const last = from.path.segments.at(-1), first = to.path.segments[0];
  const prior = from.path.segments.at(-2)?.to ?? from.path.start;
  const tail = last.kind === "cubic" ? [...last.controls].reverse().concat([prior]) : [prior];
  const head = first.kind === "cubic" ? [...first.controls,first.to] : [first.to];
  const before = tail.find(point=>distance(point,last.to)>epsilon);
  const after = head.find(point=>distance(point,to.path.start)>epsilon);
  if (!before || !after) fail("Connector requires nondegenerate endpoints");
  const outgoing = unit(sub(end,transformPoint(before,from.instance)));
  const incoming = unit(sub(transformPoint(after,to.instance),start));
  return {id,start:end,segments:[{
    id:"span",kind:"cubic",controls:[add(end,mul(outgoing,handle)),sub(start,mul(incoming,handle))],to:start
  }]};
}

