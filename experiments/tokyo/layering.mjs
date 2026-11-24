import {buildBundle} from "./bundle.mjs";
import {measureBends, measureGeometry} from "../awaji/geometry.mjs";
import {modelBounds} from "../awaji/renderer.mjs";
import {axisRotation, compileScene} from "../scene/format.mjs";
import {placeKnot} from "../catalog/models.mjs";

export const layeringNote = "梅結び3層の配置試験。商品公表寸法を外形目安とし、各層の個数・厚み・色は試験値。裏留め、金具と中央の飾りは未採点。";
export const layeringSource =
  "https://tokyomizuhiki.com/products/brooch-hanagasane-%E3%83%96%E3%83%AD%E3%83%BC%E3%83%81-tokyo-mizuhiki-by-emi";

export function makeLayeringStudy(trace) {
  if (trace.id !== "hiraume-tsuda-front-01") throw new Error("梅結び表側の資料が必要です。");
  const bundle = buildBundle(trace, {format: "mizuhiki-bundle", version: 1, template: trace.id,
    count: 5, diameter: 2.3, gap: 0.25, fit: "fixed", colors: []});
  const {origin, halfExtents} = modelBounds(bundle);
  const scale = 60 / (2 * Math.max(...halfExtents.slice(0, 2)));
  const id = "layered-ume-study";
  const part = {...bundle.scene.parts[0], id, provenance: {kind: "generated", source: layeringSource,
    note: layeringNote + " 各層の経路は津田水引折型の梅結び表側。"}};
  const layer = {...bundle.scene, units: "mm", parts: [part], instances: [{...bundle.scene.instances[0], part: id}]};
  let scene = {...layer, instances: [], cords: []};
  const layers = [
    {id: "outer", ratio: 1, angle: 0, z: 0, color: "#c3b5b8"},
    {id: "middle", ratio: 0.65, angle: 0.36, z: 3, color: "#b9a16d"},
    {id: "inner", ratio: 0.36, angle: -0.26, z: 6, color: "#ddcec2"}
  ];
  for (const {id, ratio, angle, z, color} of layers) {
    const layerScale = scale * ratio;
    const tuned = {...layer, cords: layer.cords.map(cord => ({...cord, radius: cord.radius * layerScale, color}))};
    const [x, y] = origin;
    const translation = [
      -layerScale * (x * Math.cos(angle) - y * Math.sin(angle)),
      -layerScale * (x * Math.sin(angle) + y * Math.cos(angle)),
      z
    ];
    scene = placeKnot(scene, tuned, {id, scale: layerScale, translation, rotation: axisRotation([0, 0, 1], angle)});
  }
  const model = compileScene(scene);
  const bounds = modelBounds(model).halfExtents.map(value => 2 * value);
  const {minSelf, minBetween} = measureGeometry(model.strands);
  const maxBendRatio = Math.max(...measureBends(model.strands).map(bend => bend.maxRatio));
  if (Math.min(minSelf, minBetween) <= 0 || maxBendRatio >= 1 || model.crossings.some(crossing => crossing.gap <= 0)) {
    throw new Error("重ねた経路は幾何条件を満たしません。");
  }
  return {scene, bounds, minSelf, minBetween, maxBendRatio};
}
