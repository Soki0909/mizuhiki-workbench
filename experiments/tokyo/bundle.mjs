import {buildModel} from "../awaji/model.mjs";
import {arcLengths, interpolate, measureBends, measureGeometry, projectedCrossings, unit, sub} from "../awaji/geometry.mjs";
import {compileObservation, sampledScene} from "../catalog/observations.mjs";
import {compileScene} from "../scene/format.mjs";

export const maxCount = 9;
class FitError extends Error {}
const palette = ["#a12c4d", "#a5803e", "#39485e", "#70886a", "#d09199", "#828492", "#ded0ab", "#67505e", "#51727a"];
const validId = value => typeof value === "string" && /^[a-z0-9-]+$/.test(value);

function readGroup(value) {
  const {count, diameter, gap, colors} = value ?? {};
  if (!Number.isInteger(count) || count < 1 || count > maxCount ||
      !Number.isFinite(diameter) || diameter < 0.2 || diameter > 6 ||
      !Number.isFinite(gap) || gap < 0.1 || gap > 4 ||
      !Array.isArray(colors) || colors.length > maxCount ||
      !colors.every(color => typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color))) {
    throw new Error("束の本数・直径・間隔・色を確認してください。");
  }
  return {count, diameter, gap, colors: palette.map((color, index) => colors[index] ?? color)};
}

export function readRecipe(value) {
  if (value?.format !== "mizuhiki-bundle" || ![1, 2].includes(value.version) ||
      !validId(value.template) || !["fixed", "grow"].includes(value.fit)) {
    throw new Error("結びの設定形式を確認してください。");
  }
  const {format, version, template, fit} = value;
  if (version === 1) return {format, version, template, ...readGroup(value), fit};
  if (!Array.isArray(value.groups) || value.groups.length < 2 ||
      !value.groups.every(group => validId(group?.id)) ||
      new Set(value.groups.map(group => group.id)).size !== value.groups.length) {
    throw new Error("基準経路ごとに固有の束設定が必要です。");
  }
  return {format, version, template, fit, groups: value.groups.map(group => ({id: group.id, ...readGroup(group)}))};
}

function depthAt(distance, intervals, height) {
  if (!intervals.length) return 0;
  const next = intervals.findIndex(interval => distance < interval.from);
  if (next < 0) return height * intervals.at(-1).level;
  if (!next) return height * intervals[0].level;
  const a = intervals[next - 1], b = intervals[next];
  const t = Math.max(0, (distance - a.to) / (b.from - a.to));
  return height * (a.level + (b.level - a.level) * (1 - Math.cos(t * Math.PI)) / 2);
}

function referenceGeometry(trace, recipe) {
  if (trace.id !== recipe.template) throw new Error("結びの基準データが一致しません。");
  let strands, crossings;
  if (Array.isArray(trace.strands)) {
    if (recipe.version !== 2 || trace.strands.length !== recipe.groups.length) {
      throw new Error("基準経路ごとに束を設定してください。");
    }
    const {scene} = compileObservation(trace);
    const [part] = scene.parts;
    strands = compileScene(scene).strands;
    const segmentIndices = new Map(part.paths.map(path =>
      [path.id, new Map(path.segments.map(({id}, index) => [id, index]))]));
    const toVisit = ref => ({strand: ref.path, index: segmentIndices.get(ref.path).get(ref.segment) + ref.t});
    crossings = part.crossings.map(({id, over, under}) => ({group: id, over: toVisit(over), under: toVisit(under)}));
  } else {
    if (recipe.version !== 1) throw new Error("単一経路の基準には単一の束を設定してください。");
    ({strands, crossings} = buildModel(trace, {count: 1, steps: 16}));
  }
  if (!crossings.length) throw new Error("交差付きの平面トレースが必要です。");
  const bases = strands.map(({id, points}) => {
    const settings = recipe.version === 1 ? recipe : recipe.groups.find(group => group.id === id);
    if (!settings) throw new Error("基準経路に対応する束設定がありません。");
    const center = points.map(([x, y]) => [x, y]);
    const lengths = arcLengths(center);
    const visits = crossings.flatMap(({group, over, under}) =>
      [[over, 1], [under, -1]].filter(([ref]) => ref.strand === id)
        .map(([ref, sign]) => ({group, sign, s: interpolate(lengths, ref.index)})))
      .sort((a, b) => a.s - b.s);
    for (const visit of visits) {
      const key = visit.group + (visit.sign > 0 ? "+" : "-");
      visit.level = trace.depthLevels?.[key] ?? visit.sign;
      if (![-1, 0, 1].includes(visit.level)) throw new Error("交差の層指定が不正です。");
    }
    const normal = center.map((_, i) => {
      const [dx, dy] = unit(sub(center[Math.min(i + 1, center.length - 1)], center[Math.max(i - 1, 0)]));
      return [-dy, dx];
    });
    return {id, center, lengths, normal, visits, settings};
  });
  const counts = new Map(bases.map(base => [base.id, base.settings.count]));
  const expected = crossings.reduce((total, {over, under}) => total + counts.get(over.strand) * counts.get(under.strand), 0);
  const levels = new Map();
  for (const visit of bases.flatMap(base => base.visits)) {
    const key = visit.group + "/" + visit.sign;
    levels.set(key, visit.level);
  }
  if (trace.depthLevels && Object.keys(trace.depthLevels).some(key =>
    !levels.has(key.slice(0, -1) + (key.endsWith("+") ? "/1" : key.endsWith("-") ? "/-1" : "")))) {
    throw new Error("層指定の交差IDが見つかりません。");
  }
  if (crossings.some(({group}) => levels.get(group + "/1") <= levels.get(group + "/-1"))) {
    throw new Error("交差の層と上下が一致しません。");
  }
  return {bases, expected, multiple: recipe.version === 2, stacked: Boolean(trace.depthLevels)};
}

function generate(reference, scale) {
  const bases = reference.bases.map(base => ({...base,
    intervals: base.visits.map(visit => ({...visit, from: visit.s, to: visit.s}))
  }));
  const lanes = bases.flatMap(base => {
    const {count, diameter, gap, colors} = base.settings;
    return Array.from({length: count}, (_, lane) => {
      const offset = (diameter + gap) * (lane - (count - 1) / 2);
      const path = base.center.map(([x, y], i) => [x * scale + base.normal[i][0] * offset, y * scale + base.normal[i][1] * offset]);
      const id = (reference.multiple ? base.id + "." : "") + "M" + (lane + 1);
      return {id, path, base, radius: diameter / 2, color: colors[lane]};
    });
  });
  const pairs = new Set();
  const identify = (lane, index) => {
    const {id, base: {lengths, intervals}} = lanes[lane];
    if (!intervals.length) throw new FitError("基準にない経路で交差が発生しました。");
    const s = interpolate(lengths, index);
    const interval = intervals.reduce((best, visit) => Math.abs(s - visit.s) < Math.abs(s - best.s) ? visit : best);
    interval.from = Math.min(interval.from, lengths[Math.floor(index)]);
    interval.to = Math.max(interval.to, lengths[Math.ceil(index)]);
    return {group: interval.group, sign: interval.sign, strand: id, index};
  };
  const crossings = projectedCrossings(lanes.map(lane => lane.path)).map(({a, b, i, j}) => {
    const first = identify(a, i), second = identify(b, j);
    if (first.group !== second.group || first.sign === second.sign) {
      throw new FitError("基準の交差に対応しない交点があります。");
    }
    const [over, under] = first.sign === 1 ? [first, second] : [second, first];
    const id = "g" + over.group + "-o" + over.strand + "-u" + under.strand;
    if (pairs.has(id)) throw new FitError("同じ組の交差が重複しています。");
    pairs.add(id);
    return {id, over: {strand: over.strand, index: over.index},
      under: {strand: under.strand, index: under.index}};
  });
  if (crossings.length !== reference.expected) throw new FitError("必要な交差が足りません。");
  const height = Math.max(...bases.map(({settings: {diameter, gap}}) =>
    reference.stacked ? diameter + gap + diameter * 0.15 : diameter / 2 + gap / 2 + diameter * 0.15));
  for (const base of bases) {
    const {intervals, lengths} = base;
    const plateaus = [];
    for (const interval of intervals) {
      const previous = plateaus.at(-1);
      if (previous && interval.from <= previous.to) {
        if (!reference.stacked || previous.level !== interval.level) {
          throw new FitError("隣り合う交差区間が重なります。");
        }
        previous.to = Math.max(previous.to, interval.to);
      } else {
        plateaus.push({...interval});
      }
    }
    base.depth = lengths.map(s => depthAt(s, plateaus, height));
  }
  const strands = lanes.map(({id, radius, color, base, path}) => ({
    id, radius, color, points: path.map((p, i) => [...p, base.depth[i]])
  }));
  const {minSelf, minBetween} = measureGeometry(strands);
  const maxBendRatio = Math.max(...measureBends(strands).map(bend => bend.maxRatio));
  if (Math.min(minSelf, minBetween ?? Infinity) <= 1e-6) throw new FitError("紐の表面が接触または交差します。");
  if (maxBendRatio >= 1) throw new FitError("紐の半径に対して曲げが急すぎます。");
  return {strands, crossings, minSelf, minBetween, maxBendRatio, scale};
}

export function buildBundle(trace, value) {
  const recipe = readRecipe(value);
  const reference = referenceGeometry(trace, recipe);
  let rejected;
  for (const scale of recipe.fit === "fixed" ? [1] : [1, 1.5, 2.25, 3.375, 5.0625, 7.59375, 11.390625, 17.0859375]) {
    let result;
    try {
      result = generate(reference, scale);
    } catch (error) {
      if (!(error instanceof FitError)) throw error;
      rejected = error;
      continue;
    }
    const scene = sampledScene({id: "bundle-" + trace.id, strands: result.strands, crossings: result.crossings,
      provenance: {kind: "generated", source: trace.source,
        note: [trace.id + " の交差順序から生成した平行束。", trace.scope].filter(Boolean).join(" ")}});
    compileScene(scene);
    return {recipe, scene, ...result};
  }
  throw new Error("指定条件で経路を生成できません。 " + rejected.message);
}


