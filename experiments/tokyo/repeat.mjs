import {measureBends, measureGeometry, projectedCrossings} from "../awaji/geometry.mjs";
import {attachPath, compileScene} from "../scene/format.mjs";

// A two-motif construction to test continuous cords across an installation.
export function repeatSideBySide(bundle) {
  const {scene, strands} = bundle;
  const [part] = scene.parts;
  const [left] = scene.instances;
  const xs = strands.flatMap(({points}) => points.map(point => point[0]));
  const pitch = Math.max(...xs) - Math.min(...xs) + 24;
  const right = {...left, id: "next", translation: [pitch, strands[0].points.at(-1)[1] - strands[0].points[0][1], 0]};
  const connector = {id: "connector", provenance: {kind: "generated"},
    paths: part.paths.map(path => attachPath({path, instance: left}, {path, instance: right},
      {id: path.id, handle: 12})), crossings: []};
  const joined = {...left, id: "joined", part: connector.id};
  const result = {...scene, parts: [part, connector], instances: [left, right, joined],
    cords: scene.cords.map(cord => ({...cord, route: [
      ...cord.route, {instance: joined.id, path: cord.id}, {instance: right.id, path: cord.id}
    ]}))};
  const model = compileScene(result);
  const hitCount = projectedCrossings(model.strands.map(strand => strand.points)).length;
  const clearance = measureGeometry(model.strands);
  if (hitCount !== model.crossings.length || model.crossings.some(crossing => crossing.gap <= 0) ||
      Math.min(clearance.minSelf, clearance.minBetween ?? Infinity) <= 1e-6 ||
      measureBends(model.strands).some(bend => bend.maxRatio >= 1)) {
    throw new Error("接続経路の検証失敗 " + JSON.stringify({hitCount, expected: model.crossings.length, clearance, bends: measureBends(model.strands).map(bend => bend.maxRatio)}));
  }
  return result;
}


