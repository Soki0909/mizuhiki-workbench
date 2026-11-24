import {buildBundle} from "./bundle.mjs";
import {compileScene} from "../scene/format.mjs";
import {modelBounds} from "../awaji/renderer.mjs";

const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

function convexHull(points) {
  const ordered = [...new Map(points.map(point => [point.join(","), point])).values()]
    .sort(([x, y], [a, b]) => x - a || y - b);
  if (ordered.length < 3) return ordered;
  const half = source => {
    const edge = [];
    for (const point of source) {
      while (edge.length > 1 && cross(edge.at(-2), edge.at(-1), point) <= 0) edge.pop();
      edge.push(point);
    }
    return edge.slice(0, -1);
  };
  return [...half(ordered), ...half([...ordered].reverse())];
}

// Test a horizontal reference plane using sampled tube envelopes.
export function measureTableContact(model, {z = 0, tolerance = 0.05, probe = [0, 0]} = {}) {
  if (!Number.isFinite(z) || !Number.isFinite(tolerance) || tolerance < 0 ||
      !Array.isArray(probe) || probe.length !== 2 || !probe.every(Number.isFinite)) {
    throw new Error("接地面の測定条件を確認してください。");
  }
  let minimum = Infinity;
  const contacts = [];
  for (const {id, radius, points} of model.strands) {
    for (const [x, y, height] of points) {
      const gap = height - radius - z;
      minimum = Math.min(minimum, gap);
      if (gap >= -tolerance && gap <= tolerance) contacts.push({id, point:[x,y]});
    }
  }
  const hull = convexHull(contacts.map(({point}) => point));
  const area = Math.abs(hull.reduce((sum, [x, y], i) => {
    const [nextX, nextY] = hull[(i + 1) % hull.length];
    return sum + x * nextY - y * nextX;
  }, 0)) / 2;
  return {minimum, contacts: [...new Set(contacts.map(({id}) => id))], hull, area,
    containsProbe: minimum >= -tolerance && area > 1e-7 &&
      hull.every((point, i) => cross(point, hull[(i + 1) % hull.length], probe) >= -1e-7)};
}

const note = "公表寸法40×25×20 mmの断面配置試験。黒帯と黄の帯は写真の一交差。白い支持輪の形・本数・配置は試験値。黒帯の裏側・部品の固定・実物の接地は未採点。";

function roundedLoop(x, halfWidth, bottom, top, corner) {
  const corners = [[halfWidth - corner, bottom + corner], [halfWidth - corner, top - corner],
    [-halfWidth + corner, top - corner], [-halfWidth + corner, bottom + corner]];
  const points = corners.flatMap(([y, z], index) =>
    Array.from({length: 9}, (_, step) => {
      const angle = (index - 1 + step / 8) * Math.PI / 2;
      return [x, y + corner * Math.cos(angle), z + corner * Math.sin(angle)];
    }));
  return {start: points[0], segments: [...points.slice(1), points[0]].map((to, i) =>
    ({id:"s" + i, kind:"line", to}))};
}

export function makeTamagoSupportStudy(trace) {
  if (trace.id !== "tamago-band-cross") throw new Error("Tamagoの帯の資料が必要です。");
  const {scene: source, strands} = buildBundle(trace, {
    format:"mizuhiki-bundle", version:2, template:trace.id, fit:"fixed",
    groups:trace.strands.map(({id,color}) => ({id,count:1,diameter:0.8,gap:0.25,colors:[color]}))
  });
  const {origin, halfExtents} = modelBounds({strands});
  const radius = 0.5, scale = 0.7;
  const [width, depth, height] = trace.publishedDimensionsMm;
  const upper = {...source.instances[0], scale, translation:[
    -origin[0] * scale, -origin[1] * scale, height - (origin[2] + halfExtents[2]) * scale
  ]};
  const widthLimit = width / 2 - radius;
  const rings = [-widthLimit, -widthLimit / 3, widthLimit / 3, widthLimit].map((x, i) => ({
    id: "support-" + (i + 1), ...roundedLoop(x, depth / 2 - radius, radius, 15.2, 4)
  }));
  const supports = {id:"support-frame", provenance:{kind:"generated", source:trace.source, note},
    paths:rings, crossings:[]};
  const part = {...source.parts[0], provenance:{...source.parts[0].provenance, note}};
  const scene = {...source, units:"mm", parts:[part, supports], instances:[
    upper, {id:"base",part:supports.id,translation:[0,0,0],rotation:[0,0,0,1],scale:1}
  ], cords:[
    ...source.cords.map(cord => ({...cord,radius:cord.radius * scale})),
    ...rings.map(({id}) => ({id,radius,color:"#f0dfc5",closed:true,route:[{instance:"base",path:id}]}))
  ]};
  const model = compileScene(scene);
  const bounds = modelBounds(model).halfExtents.map(value => 2 * value);
  const contact = measureTableContact(model);
  return {scene, bounds, contact};
}
