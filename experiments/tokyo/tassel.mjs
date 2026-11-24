import {sampleTrace, measureGeometry, measureBends, projectedCrossings} from "../awaji/geometry.mjs";
import {sampledScene} from "../catalog/observations.mjs";
import {compileScene} from "../scene/format.mjs";

export function makeVisibleTassel(observation, {steps = 16} = {}) {
  const strands = observation.strands.map(({id, radius, color, points, depth}) => ({
    id, radius, color, points: sampleTrace(points, steps, observation).map(point => [...point, depth])
  }));
  const hits = projectedCrossings(strands.map(({points}) => points));
  if (hits.length) throw new Error("観察範囲に未記録の交差があります。");
  const scene = sampledScene({id: observation.id, source: observation.source, strands, crossings: [],
    provenance: {kind: "source-trace", source: observation.source, note: observation.scope}});
  const compiled = compileScene(scene);
  const {minSelf, minBetween} = measureGeometry(compiled.strands);
  const maxBendRatio = Math.max(...measureBends(compiled.strands).map(bend => bend.maxRatio));
  if (Math.min(minSelf, minBetween) <= 0 || maxBendRatio >= 1) throw new Error("タッセル試験座標が幾何条件を満たしません。");
  return {scene, minSelf, minBetween, maxBendRatio};
}
