import {add, arcLengths, cross3, distance, dot, measureBends, measureGeometry, mul, sub, transportNormal, unit} from "../awaji/geometry.mjs";
import {attachPath, compileScene, recolorScene, transformPoint} from "./format.mjs";
import {expandConstraints} from "./design-constraints.mjs";
import {measureLoopPassage} from "./loop-passage.mjs";
import {resolveLocalBundles} from "./local-bundles.mjs";

export const designFormat = "mizuhiki-design";
const positive = value => Number.isFinite(value) && value > 0;
const idPattern = /^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/;
const colorPattern = /^#[a-f\d]{6}$/i;
const vector = value => Array.isArray(value) && value.length === 3 && value.every(Number.isFinite);
const fail = message => { throw new Error(message); };

function indexed(items = [], field, key = "id") {
  if (!Array.isArray(items)) fail("Invalid " + field);
  const result = new Map();
  for (const item of items) {
    const id = item?.[key];
    if (typeof id !== "string" || !idPattern.test(id) || result.has(id)) fail("Invalid or duplicate " + field + ": " + id);
    result.set(id,item);
  }
  return result;
}

function oriented(path, reverse) {
  if (!reverse) return path;
  const segments = path.segments.map((segment,i) => {
    const to = path.segments[i-1]?.to ?? path.start;
    return segment.kind === "cubic"
      ? {...segment,to,controls:[...segment.controls].reverse()}
      : {...segment,to};
  }).reverse();
  return {...path,start:path.segments.at(-1).to,segments};
}

function resolveJoins(scene, rules) {
  const joins = indexed(rules,"joins");
  const resolved = [];
  if (!joins.size) return {scene,resolved};
  const byPart = indexed(scene.parts,"parts"), byInstance = indexed(scene.instances,"instances");
  const cords = indexed(scene.cords,"cords");
  const at = (cord, index) => {
    const ref = cord.route[index];
    const instance = byInstance.get(ref?.instance);
    const path = byPart.get(instance?.part)?.paths.find(path => path.id === ref?.path);
    if (!path) fail("Unknown join endpoint: " + cord.id + "/" + index);
    return {path:oriented(path,ref.reverse),instance};
  };
  const id = "generated-joins";
  if (byPart.has(id) || byInstance.has(id)) fail("Reserved join placement ID: " + id);
  const paths = [], insertions = new Map();
  for (const {id:joinId,cord:cordId,after:selector,handle} of joins.values()) {
    const cord = cords.get(cordId);
    if (!Array.isArray(cord?.route)) fail("Invalid join: " + joinId);
    const after = Number.isInteger(selector) ? selector : cord.route.findIndex(ref =>
      selector && ref.instance === selector.instance && ref.path === selector.path);
    if (!Number.isInteger(after) || after < 0 ||
      after >= cord.route.length-Number(!cord.closed) || (handle !== undefined && !positive(handle))) fail("Invalid join: " + joinId);
    const adjacent = insertions.get(cordId) ?? new Map();
    if (adjacent.has(after)) fail("Repeated join position: " + joinId);
    const from = at(cord,after), to = at(cord,(after+1)%cord.route.length);
    const chord = distance(transformPoint(from.path.segments.at(-1).to,from.instance),transformPoint(to.path.start,to.instance));
    const used = handle ?? (chord > 1e-5 ? chord/3 : null);
    if (used !== null) paths.push(attachPath(from,to,{id:joinId,handle:used}));
    adjacent.set(after,used === null ? null : {instance:id,path:joinId});
    insertions.set(cordId,adjacent);
    resolved.push({id:joinId,mode:handle === undefined ? "derived" : "authored",chord,handle:used});
  }
  if (!paths.length) return {scene,resolved};
  return {resolved,scene:{...scene,
    parts:[...scene.parts,{id,paths,crossings:[],provenance:{kind:"generated"}}],
    instances:[...scene.instances,{id,part:id,translation:[0,0,0],rotation:[0,0,0,1],scale:1}],
    cords:scene.cords.map(cord => ({...cord,route:cord.route.flatMap((ref,i) => {
      const next = insertions.get(cord.id)?.get(i);
      return next ? [ref,next] : [ref];
    })}))
  }};
}

function bundleStrands(model, rules, document) {
  const bundles = indexed(rules,"bundles","cord");
  const base = indexed(model.strands,"strands");
  for (const {cord,count,pitch,lateral,colors = []} of bundles.values()) {
    if (!base.has(cord) || !Number.isInteger(count) || count < 1 || count > 9 ||
      !positive(pitch) || !vector(lateral) || !Array.isArray(colors) || colors.length > 9 ||
      colors.some(color => typeof color !== "string" || !colorPattern.test(color))) fail("Invalid bundle: " + cord);
  }
  const sources = new Map();
  const groups = new Map(model.strands.map(strand => [strand.id,expandStrand(strand)]));
  function expandStrand(strand) {
    const rule = bundles.get(strand.id);
    if (!rule || rule.count === 1) {
      sources.set(strand.id,strand.id);
      return [{...strand,color:rule?.colors?.[0] ?? strand.color}];
    }
    const count = strand.points.length-Number(strand.closed);
    const points = strand.points.slice(0,count);
    const tangents = points.map((_,i) => {
      const next = strand.closed ? (i+1)%count : Math.min(i+1,count-1);
      const prev = strand.closed ? (i-1+count)%count : Math.max(0,i-1);
      const direction = sub(points[next],points[prev]);
      if (Math.hypot(...direction) < 1e-8) fail("Degenerate bundle direction: " + strand.id);
      return unit(direction);
    });
    const first = tangents[0];
    const initial = sub(rule.lateral,mul(first,dot(first,rule.lateral)));
    if (Math.hypot(...initial) < 1e-8) fail("Bundle lateral is parallel to route: " + strand.id);
    const laterals = [unit(initial)];
    for (let i = 1; i < tangents.length; i++) {
      if (dot(tangents[i-1],tangents[i]) < -1+1e-8) fail("Bundle route reverses direction: " + strand.id);
      laterals.push(transportNormal(laterals[i-1],tangents[i-1],tangents[i]));
    }
    if (strand.closed) {
      if (dot(tangents.at(-1),first) < -1+1e-8) fail("Bundle reverses direction at the seam: "+strand.id);
      const seam = transportNormal(laterals.at(-1),tangents.at(-1),first);
      const angle = Math.atan2(dot(cross3(seam,laterals[0]),first),dot(seam,laterals[0]));
      const lengths = arcLengths(strand.points);
      // Distribute the residual twist over the entire circuit, including the closing edge.
      for (let i = 1; i < count; i++) {
        const phase = angle*lengths[i]/lengths.at(-1), lateral = laterals[i];
        laterals[i] = add(mul(lateral,Math.cos(phase)),mul(cross3(tangents[i],lateral),Math.sin(phase)));
      }
    }
    return Array.from({length:rule.count},(_,i) => {
      const id = strand.id + "." + (i+1), offset = (i-(rule.count-1)/2)*rule.pitch;
      if (base.has(id)) fail("Generated strand ID is in use: " + id);
      sources.set(id,strand.id);
      const swept = points.map((point,j) => add(point,mul(laterals[j],offset)));
      if (strand.closed) swept.push(swept[0]);
      if (swept.some((point,j) => j > 0 && Math.hypot(...sub(point,swept[j-1])) < 1e-8)) {
        fail("Degenerate bundle samples: "+id);
      }
      return {...strand,id,color:rule.colors?.[i] ?? strand.color,points:swept};
    });
  }
  const {crossingIssues,crossingSearches,crossingWitnesses,...constraints} = expandConstraints(model,groups,document);
  const strands = [...groups.values()].flat();
  return {model:{strands,...constraints},sources,crossingIssues,crossingSearches,crossingWitnesses};
}

function evaluate(model, scene, sources, crossingIssues, document) {
  const materials = indexed(document.materials,"materials");
  const assignments = indexed(document.materialByCord,"material assignments","cord");
  const base = new Set(scene.cords.map(({id}) => id));
  for (const {id,minBendRadius,basis,source} of materials.values()) {
    if (scene.units !== "mm" || !positive(minBendRadius) || !["assumed","measured"].includes(basis) ||
      (basis === "measured" && (typeof source !== "string" || !source.trim()))) fail("Invalid millimetre material: " + id);
  }
  for (const {cord,material} of assignments.values()) {
    if (!base.has(cord) || !materials.has(material)) fail("Unknown material or cord: " + cord);
  }
  const {minSelf,minBetween} = measureGeometry(model.strands);
  const strands = indexed(model.strands,"strands");
  const passages = [...indexed(document.passages,"passages").values()].map(({id,rim,traveler,axis,direction}) => {
    const loop = strands.get(rim), cord = strands.get(traveler);
    if (!loop?.closed || !cord || cord.closed || !vector(axis) || Math.abs(Math.hypot(...axis)-1)>1e-5 ||
      ![-1,1].includes(direction)) fail("Invalid loop passage: "+id);
    let hits;
    try {
      ({hits} = measureLoopPassage(loop.points.slice(0,-1),cord.points,axis,
        {loopRadius:loop.radius,travelerRadius:cord.radius,includeIndex:true}));
    } catch (error) {
      return {id,traveler,status:"indeterminate",reason:error.message};
    }
    const inside = hits.filter(hit=>hit.state === "through");
    const matches = inside.length === 1 && inside[0].direction === direction && hits.every(hit=>hit.state !== "blocked");
    return {id,traveler,status:matches ? "pass" : "issues",hits,
      ...(matches && {index:inside[0].index})};
  });
  const bends = measureBends(model.strands).map(({strand,maxRatio}) => {
    const material = materials.get(assignments.get(sources.get(strand))?.material);
    const radius = model.strands.find(({id}) => id === strand).radius;
    const sampledRadius = maxRatio === 0 ? null : radius/maxRatio;
    return {strand,maxRatio,sampledRadius,material:material?.id ?? null, materialBasis:material?.basis ?? null,
      materialStatus:!material ? "unknown" : sampledRadius === null || sampledRadius >= material.minBendRadius
        ? "within-limit" : "below-limit"};
  });
  const geometryStatus = crossingIssues.length === 0 && passages.every(passage=>passage.status === "pass") &&
    minSelf > 0 && (minBetween === null || minBetween > 0) &&
    bends.every(bend => bend.maxRatio < 1) && model.crossings.every(crossing => crossing.gap > 0) &&
    (model.attachments ?? []).every(attachment => attachment.status === "within-range") ? "pass" : "issues";
  return {geometryStatus,minSelf:Number.isFinite(minSelf) ? minSelf : null,minBetween,bends,crossingIssues,passages,
    physicalStatus:"NEEDS_HUMAN_VALIDATION"};
}

export function compileDesign(document, {subdivisions = 32} = {}) {
  const fields = new Set(["format","version","scene","joins","bundles","localBundles","materials","materialByCord","crossingWindows","attachmentLanes","passages"]);
  if (document?.format !== designFormat || document.version !== 1 || document.scene?.format !== "mizuhiki-scene" ||
    Object.keys(document).some(key => !fields.has(key))) {
    fail("Unsupported design format");
  }
  const {scene,resolved} = resolveJoins(document.scene,document.joins);
  const base = compileScene(scene,{subdivisions,includeAnchorSamples:true});
  const {model,sources,crossingIssues,crossingSearches,crossingWitnesses} = bundleStrands(base,document.bundles,document);
  const localBundles = Object.hasOwn(document,"localBundles") ? resolveLocalBundles(document.localBundles,document.scene,scene,
    new Set([...sources].filter(([id,root])=>id !== root).map(([,root])=>root))) : [];
  const chordBounds = Object.fromEntries(model.strands.map(({id}) =>
    [id,id === sources.get(id) ? base.anchorSamples.chordBounds.get(id) : null]));
  return {scene,model,report:{subdivisions,joins:resolved,chordBounds,crossingSearches,crossingWitnesses,
    ...(Object.hasOwn(document,"localBundles") && {localBundles}),
    ...evaluate(model,scene,sources,crossingIssues,document)},sources};
}

export function recolorDesign(document, id, root, color) {
  if (!root || typeof color !== "string" || !colorPattern.test(color)) fail("Invalid cord or color");
  const bundle = document.bundles?.find(rule => rule.cord === root);
  if (!bundle) return {...document,scene:recolorScene(document.scene,root,color)};
  const lane = id === root ? 0 : Number(id.slice(root.length+1))-1;
  if (!Number.isInteger(lane) || lane < 0 || lane >= bundle.count ||
    id !== (bundle.count === 1 ? root : root + "." + (lane+1))) fail("Unknown bundle strand: " + id);
  const fallback = document.scene.cords.find(cord => cord.id === root).color;
  const colors = Array.from({length:Math.max(bundle.count,bundle.colors?.length ?? 0)},(_,i) =>
    i === lane ? color : bundle.colors?.[i] ?? fallback);
  return {...document,bundles:document.bundles.map(rule => rule === bundle ? {...rule,colors} : rule)};
}
