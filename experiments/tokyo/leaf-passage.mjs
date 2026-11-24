import {measureBends, measureGeometry} from "../awaji/geometry.mjs";
import {attachPath, compileScene, format} from "../scene/format.mjs";
import {measureLoopPassage} from "../scene/loop-passage.mjs";

export {measureLoopPassage};

const tolerance = 1e-6;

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
