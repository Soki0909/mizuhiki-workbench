import {add, closestSegments, cross3, dot, measureBends, measureGeometry, mul, sub, unit} from "../awaji/geometry.mjs";
import {attachPath, compileScene, format, valueAt} from "../scene/format.mjs";

const tolerance = 1e-6;
const vector = point => Array.isArray(point) && point.length === 3 && point.every(Number.isFinite);

// Close the mouth of the sampled planar bight with a virtual edge. It bounds the test aperture only.
export function measureLoopPassage(loop, traveler, normal, {loopRadius, travelerRadius}) {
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
      hits.push({point, direction:Math.sign(heights[after]-heights[before]), state, gap});
    }
    before = after;
  }
  return {area:Math.abs(area), hits};
}

const source = "https://mizuhiki-kaka.com/happa-knot/";
const note = "前段の輪を次の区間がくぐる幾何試験。輪は試験用の円弧。葉っぱ結びの作例の経路・寸法・固定は未照合。";
const placement = id => ({id,part:"leaf-gates",translation:[0,0,0],rotation:[0,0,0,1],scale:1});

function bight(index, pitch, radius) {
  const pts = Array.from({length:65}, (_,i) => {
    const angle = 0.56 + i/64 * (2*Math.PI-1.12);
    const u = radius*Math.cos(angle), y = radius*Math.sin(angle)-index*pitch;
    return index%2 ? [0,y,u] : [u,y,0];
  });
  return {id:"stage-"+(index+1), start:pts[0], segments:pts.slice(1).map((to,i) => ({id:"s"+i,kind:"line",to}))};
}

export function makeLeafPassageStudy({rows = 4, pitch = 14, loopSize = 10, cordRadius = 0.4, subdivisions = 32} = {}) {
  if (!Number.isInteger(rows) || rows < 2 || rows > 4 ||
    ![pitch,loopSize,cordRadius].every(value => Number.isFinite(value) && value > 0)) {
    throw new Error("段数2〜4と輪・間隔・半径の正値が必要です。");
  }
  const instance = placement("main");
  const bights = Array.from({length:rows}, (_,i) => bight(i,pitch,loopSize));
  const paths = [bights[0]];
  for (let i = 1; i < bights.length; i++) {
    paths.push(attachPath({path:bights[i-1],instance},{path:bights[i],instance},
      {id:"join-"+i,handle:loopSize*0.8}),bights[i]);
  }
  const part = {id:instance.part, provenance:{kind:"generated",source,note}, paths, crossings:[]};
  const scene = {format,version:1,units:"design",parts:[part],instances:[instance],crossings:[],
    cords:[{id:"continuous",radius:cordRadius,color:"#276a76",closed:false,route:paths.map(({id}) => ({instance:instance.id,path:id}))}]};
  const model = compileScene(scene,{subdivisions});
  const radiusOptions = {loopRadius:cordRadius,travelerRadius:cordRadius};
  const outline = path => [path.start,...path.segments.map(({to}) => to)];
  const passages = bights.slice(1).map((path,i) => {
    const previous = bights[i];
    const normal = i%2 ? [1,0,0] : [0,0,1];
    const {area,hits} = measureLoopPassage(outline(previous),outline(path),normal,radiusOptions);
    return {from:path.id, through:previous.id, area, hits};
  });
  const {minSelf} = measureGeometry(model.strands);
  const maxBendRatio = measureBends(model.strands)[0].maxRatio;
  const accepted = minSelf > tolerance && maxBendRatio < 1 && passages.every(({hits}) =>
    hits.length === 2 && hits[0].state === "through" && hits[0].direction === -1 &&
    hits[1].state === "outside" && hits[1].direction === 1);
  part.provenance.note += accepted
    ? " 各段の通過と紐の非接触を確認済み。"
    : " 設定した通過・隙間・曲げ条件の一部が未成立。";
  return {scene, passages, minSelf, maxBendRatio, accepted};
}
