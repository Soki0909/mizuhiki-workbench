import {buildBundle} from "./bundle.mjs";
import {measureBends, measureGeometry} from "../awaji/geometry.mjs";
import {modelBounds} from "../awaji/renderer.mjs";
import {attachPath, axisRotation, compileScene} from "../scene/format.mjs";
import {attachBundle} from "./connector.mjs";

const source = "https://tokyomizuhiki.com/products/rasen-01-silver-wall-art";
export const rasenNote = "抱き淡路を立体反復する経路試験。高さはRasen / Silverの公表値を目安にした。実作品の反復数、継ぎ目、支持、付属花は未採点。";

export function makeRasenStudy(trace, {counts = [3, 2], ...placement} = {}) {
  if (trace.id !== "hugging-awaji") throw new Error("抱き淡路の出典トレースが必要です。");
  const recipe = {format: "mizuhiki-bundle", version: 2, template: trace.id, fit: "fixed",
    groups: [
      {id: "purple", count: counts[0], diameter: 1.2, gap: 0.3, colors: Array(counts[0]).fill("#c5b9c8")},
      {id: "magenta", count: counts[1], diameter: 0.8, gap: 0.25, colors: Array(counts[1]).fill("#ad955f")}
    ]};
  return repeatHuggingBundle(buildBundle(trace, recipe), placement);
}

export function repeatHuggingBundle(bundle, {copies = 4, pitch = 156, roll = Math.PI / 7, handle = 20,
  samples = 64, joining = "sweep"} = {}) {
  if (bundle.recipe.template !== "hugging-awaji" || bundle.recipe.version !== 2) {
    throw new Error("抱き淡路の2束を選んでください。");
  }
  if (!Number.isInteger(copies) || copies < 2 || copies > 8 ||
      !Number.isFinite(pitch) || pitch <= 0 || !Number.isFinite(roll) ||
      !Number.isInteger(samples) || samples < 16 || samples > 128 ||
      !["sweep", "individual"].includes(joining)) {
    throw new Error("反復個数、間隔、回転、接続条件を確認してください。");
  }
  const [definition] = bundle.scene.parts;
  const part = {...definition, id: "rasen-hugging", provenance: {
    ...definition.provenance, note: rasenNote
  }};
  const [base] = bundle.scene.instances;
  const motifs = Array.from({length: copies}, (_, index) => ({...base, id: "motif-" + (index + 1),
    part: part.id, translation: [0, -index * pitch, 0], rotation: axisRotation([0, 1, 0], index * roll)}));
  const bridges = [];
  const orders = new Map([
    ["purple", motifs],
    ["magenta", [...motifs].reverse()]
  ]);
  for (const [group, order] of orders) {
    const paths = part.paths.filter(path => path.id.startsWith(group + "."));
    for (let index = 1; index < order.length; index++) {
      const from = order[index - 1], to = order[index], suffix = ".join-" + index;
      const bridgesForGroup = joining === "sweep"
        ? attachBundle(paths, from, to, {suffix, handle, samples})
        : paths.map(path => attachPath({path, instance: from}, {path, instance: to}, {id: path.id + suffix, handle}));
      bridges.push(...bridgesForGroup);
    }
  }
  const cords = bundle.scene.cords.map(cord => {
    const order = orders.get(cord.id.split(".")[0]);
    const route = [{instance: order[0].id, path: cord.id}];
    for (let index = 1; index < order.length; index++) {
      route.push({instance: "connections", path: cord.id + ".join-" + index}, {instance: order[index].id, path: cord.id});
    }
    return {...cord, route};
  });
  const connector = {id: "rasen-connections", provenance: {kind: "generated", source, note: rasenNote},
    paths: bridges, crossings: []};
  const design = {...bundle.scene, parts: [part, connector], instances: [
    ...motifs, {...base, id: "connections", part: connector.id}
  ], cords};
  const scale = 150 / modelBounds(compileScene(design)).halfExtents[1];
  const scene = {...design, units: "mm",
    instances: design.instances.map(instance => ({...instance, scale: instance.scale * scale,
      translation: instance.translation.map(value => value * scale)})),
    cords: cords.map(cord => ({...cord, radius: cord.radius * scale}))};

  const model = compileScene(scene, {subdivisions: 32});
  const bounds = modelBounds(model).halfExtents.map(value => 2 * value);
  const {minSelf, minBetween, betweenWitness} = measureGeometry(model.strands);
  const maxBendRatio = Math.max(...measureBends(model.strands).map(bend => bend.maxRatio));
  if (Math.min(minSelf, minBetween) <= 0 || maxBendRatio >= 1 || model.crossings.some(crossing => crossing.gap <= 0)) {
    throw new Error("反復経路の幾何条件を満たしません。 " + JSON.stringify({minSelf, minBetween, maxBendRatio, betweenWitness}));
  }
  return {scene, bounds, minSelf, minBetween, maxBendRatio,
    crossings: model.crossings.length, connectors: bridges.length};
}



