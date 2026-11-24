import {add, closestSegments, cross3, dot, mul, sub, unit} from "../awaji/geometry.mjs";

const tolerance = 1e-6;
const vector = point => Array.isArray(point) && point.length === 3 && point.every(Number.isFinite);

// Close the mouth of the sampled planar bight with a virtual edge. It bounds the test aperture only.
export function measureLoopPassage(loop, traveler, normal, {loopRadius, travelerRadius, includeIndex = false}) {
  if (!Array.isArray(loop) || loop.length < 3 || !loop.every(vector) ||
    !Array.isArray(traveler) || traveler.length < 2 || !traveler.every(vector) ||
    !vector(normal) || Math.hypot(...normal) <= tolerance ||
    ![loopRadius,travelerRadius].every(radius => Number.isFinite(radius) && radius > 0)) {
    throw new Error("輪と通過経路の測定条件が不正です。");
  }
  const origin = loop[0], axis = unit(normal);
  const height = point => dot(sub(point,origin),axis);
  if (loop.some(point => Math.abs(height(point)) > tolerance)) throw new Error("輪の境界が同一平面にありません。");
  const edges = loop.map((point,i) => [point, loop[(i+1)%loop.length]]);
  const firstEdge = sub(loop[1],origin);
  if (Math.hypot(...firstEdge) <= tolerance) throw new Error("輪の境界が退化しています。");
  const right = unit(firstEdge), up = cross3(axis,right);
  const position = point => [dot(sub(point,origin),right),dot(sub(point,origin),up)];
  const projected = edges.map(edge => edge.map(position));
  const area = projected.reduce((sum, [[x,y],[nextX,nextY]]) => sum + x*nextY-y*nextX, 0)/2;
  if (Math.abs(area) <= tolerance) throw new Error("輪の内側を定義できません。");
  const heights = traveler.map(height);
  const hits = [];
  let before = -1;
  for (let after = 0; after < heights.length; after++) {
    if (Math.abs(heights[after]) <= tolerance) continue;
    if (before >= 0 && heights[before]*heights[after] < 0) {
      const onPlane = after-before-1;
      if (onPlane > 1) throw new Error("輪の平面に沿って通る区間は判定できません。");
      const fraction = heights[before]/(heights[before]-heights[after]);
      const point = onPlane === 1 ? traveler[before+1] :
        add(traveler[before],mul(sub(traveler[after],traveler[before]),fraction));
      const [x,y] = position(point);
      const inside = projected.filter(([[a,b],[c,d]]) => (b>y)!==(d>y) && x < a+(c-a)*(y-b)/(d-b)).length%2 === 1;
      const edgeDistance = Math.min(...edges.map(([a,b]) => closestSegments(point,point,a,b).distance));
      const gap = edgeDistance-loopRadius-travelerRadius;
      const state = gap <= tolerance ? "blocked" : inside ? "through" : "outside";
      const index = onPlane === 1 ? before+1 : before+fraction;
      hits.push({point, direction:Math.sign(heights[after]-heights[before]), state, gap,...(includeIndex && {index})});
    }
    before = after;
  }
  return {area:Math.abs(area), hits};
}
