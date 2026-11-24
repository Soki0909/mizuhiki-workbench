import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {buildBundle, readRecipe, maxCount} from "../experiments/tokyo/bundle.mjs";
import {makeTamagoSupportStudy, measureTableContact} from "../experiments/tokyo/table-support.mjs";
import {makeVisibleTassel} from "../experiments/tokyo/tassel.mjs";
import {makeRasenStudy} from "../experiments/tokyo/rasen.mjs";
import {makeLayeringStudy} from "../experiments/tokyo/layering.mjs";
import {makeLeafRepeat} from "../experiments/tokyo/leaf-repeat.mjs";
import {makeLeafPassageStudy, measureLoopPassage} from "../experiments/tokyo/leaf-passage.mjs";
import {compileObservation} from "../experiments/catalog/observations.mjs";
import {crossingSignature} from "../experiments/catalog/signature.mjs";
import {productCandidate} from "../experiments/tokyo/candidates.mjs";
import {compareLandmarks, buildModel} from "../experiments/awaji/model.mjs";
import {sampleTrace} from "../experiments/awaji/geometry.mjs";
import {repeatSideBySide} from "../experiments/tokyo/repeat.mjs";
import {compileScene, recolorScene} from "../experiments/scene/format.mjs";

const json = path => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8").replace(/^\uFEFF/, ""));
const awaji = json("../experiments/awaji/trace.json");
const eight = json("../experiments/awaji/trace-eight.json");
const plum = json("../experiments/tokyo/hiraume-front.json");
const clef = json("../experiments/tokyo/clef-upper.json");
const wave = json("../experiments/tokyo/wave-cross.json");
const leaf = json("../experiments/tokyo/leaf-outer-arc.json");
const awajiPhoto = json("../experiments/awaji/trace-awaji-photo.json");
const recipe = (trace, overrides) => ({
  format: "mizuhiki-bundle", version: 1, template: trace.id,
  count: 3, diameter: 0.8, gap: 0.25, fit: "grow", colors: [], ...overrides
});

test("leaf fragment preserves both signed crossings with three independently sized groups", () => {
  for (const steps of [8,16,32]) {
    const {landmarks} = compileObservation(leaf, {steps});
    assert.deepEqual(landmarks.map(hit => hit.label), ["shoulder","rim"]);
    assert.ok(landmarks.every(hit => hit.errorPixels < 6));
  }
  const groups = [
    {id:"outer", count:3, diameter:0.8, gap:0.25, colors:[]},
    {id:"stem", count:2, diameter:1, gap:0.3, colors:[]},
    {id:"return", count:4, diameter:0.65, gap:0.2, colors:["#518b81"]}
  ];
  const settings = {format:"mizuhiki-bundle", version:2, template:leaf.id, fit:"fixed", groups};
  const model = buildBundle(leaf, settings);
  const outerOver = model.crossings.filter(({over,under}) =>
    over.strand.startsWith("outer.") && under.strand.startsWith("stem."));
  const returnOver = model.crossings.filter(({over,under}) =>
    over.strand.startsWith("return.") && under.strand.startsWith("outer."));
  assert.equal(outerOver.length, 6);
  assert.equal(returnOver.length, 12);
  assert.equal(model.crossings.length, 18);
  assert.ok(model.minBetween > 0.19);
  const restored = buildBundle(leaf, {...model.recipe, groups: [...model.recipe.groups].reverse()});
  assert.deepEqual(compileScene(restored.scene), compileScene(model.scene));
  const large = {...settings, groups:groups.map(group => ({...group, count:9}))};
  assert.throws(() => buildBundle(leaf, large), /指定条件で経路を生成できません/);
  const expanded = buildBundle(leaf, {...large, fit:"grow"});
  assert.ok(expanded.scale > 1);
  assert.equal(expanded.crossings.length, 162);
});

test("repeated leaf study preserves one whole cord and the Awaji landmarks across row counts", () => {
  for (const rows of [1,2,3,4]) {
    const {trace, stages} = makeLeafRepeat(awajiPhoto, {rows});
    for (const steps of [8,32]) {
      const resampled = makeLeafRepeat(awajiPhoto, {rows, steps});
      assert.deepEqual(resampled.trace.visits, trace.visits);
      assert.deepEqual(resampled.stages, stages);
      assert.ok(Math.max(...resampled.seedLandmarkErrors) < 8.1);
    }
    assert.equal(stages.length, rows);
    const bundle = buildBundle(trace, recipe(trace, {count:1, fit:"fixed"}));
    assert.equal(bundle.crossings.length, 8 + rows * 3);
    assert.deepEqual(bundle.scene.cords.map(({closed,route}) => [closed, route.length]), [[false,1]]);
    assert.ok(bundle.minSelf > 0);
  }
  const {trace} = makeLeafRepeat(awajiPhoto);
  assert.throws(() => buildBundle(trace, recipe(trace, {count:2, fit:"fixed"})), /指定条件で経路を生成できません/);
  const parallel = buildBundle(trace, recipe(trace, {count:2, colors:["#2f6687","#b48142"]}));
  assert.deepEqual(parallel.scene.cords.map(({id,color,route}) => [id,color,route.length]),
    [["M1","#2f6687",1],["M2","#b48142",1]]);
  assert.equal(parallel.crossings.length, 80);
  assert.ok(parallel.minBetween > 0);
});

test("leaf passage distinguishes interior threading, exterior overlap and boundary contact", () => {
  const rim = [[-2,-2,0],[2,-2,0],[2,2,0],[-2,2,0]];
  const radii = {loopRadius:0.2,travelerRadius:0.2};
  const measure = points => measureLoopPassage(rim, points, [0,0,1], radii);
  assert.deepEqual(measure([[0,0,-2],[0,0,0],[0,0,1]]).hits,
    [{point:[0,0,0],direction:1,state:"through",gap:1.6}]);
  assert.equal(measure([[3,0,1],[3,0,-1]]).hits[0].state, "outside");
  assert.equal(measure([[1.9,0,1],[1.9,0,-1]]).hits[0].state, "blocked");
  assert.deepEqual(measure([[0,-3,1],[0,0,0],[0,3,1]]).hits, []);
  assert.throws(() => measureLoopPassage(rim.with(3,[-2,2,0.1]), [[0,0,-1],[0,0,1]], [0,0,1], radii),
    /同一平面/);
});

test("the four successive bights form one cord with three clear directed passages", () => {
  for (const subdivisions of [16,32,64]) {
    const linked = makeLeafPassageStudy({subdivisions});
    assert.equal(linked.accepted, true);
    assert.equal(linked.scene.cords.length, 1);
    assert.equal(linked.scene.cords[0].route.length, 7);
    assert.deepEqual(linked.passages.map(({from,through,hits}) => [from,through,
      hits.map(({state,direction}) => [state,direction])]), [1,2,3].map(i =>
      ["stage-"+(i+1),"stage-"+i,[["through",-1],["outside",1]]]));
    assert.ok(linked.minSelf > 0.55);
  }
  const missed = makeLeafPassageStudy({pitch:21});
  assert.equal(missed.accepted, false);
  assert.ok(missed.minSelf > 0);
  assert.ok(missed.passages.every(({hits}) => hits.every(({state}) => state === "outside")));
  const edge = makeLeafPassageStudy({pitch:19.5});
  assert.equal(edge.accepted, false);
  assert.ok(edge.passages.every(({hits}) => hits[0].state === "blocked" && hits[0].gap < 0));
  const compressed = makeLeafPassageStudy({pitch:8});
  assert.equal(compressed.accepted, false);
  assert.ok(compressed.minSelf < 0);
  assert.ok(compressed.passages.every(({hits}) => hits[0].state === "through"));
});

for (const [trace, groups] of [[awaji, 8], [awajiPhoto, 8], [eight, 4], [plum, 11], [clef, 1]]) {
  test(trace.id + " preserves one ordered crossing per lane pair at 1–9 strands", () => {
    for (let count = 1; count <= maxCount; count++) {
      const model = buildBundle(trace, recipe(trace, {count}));
      const compiled = compileScene(model.scene);
      const ids = Array.from({length: count}, (_, i) => "M" + (i + 1));
      assert.deepEqual(compiled.strands.map(strand => strand.id), ids);
      assert.equal(compiled.crossings.length, groups * count ** 2);
      const crossings = new Map(compiled.crossings.map(crossing => [crossing.id, crossing]));
      for (let group = 1; group <= groups; group++) {
        for (const over of ids) {
          for (const under of ids) {
            const crossing = crossings.get(`main/g${group}-o${over}-u${under}`);
            assert.equal(crossing.over.cord, over);
            assert.equal(crossing.under.cord, under);
            assert.ok(crossing.gap > 0);
          }
        }
      }
      assert.ok(model.minSelf > 0 && (model.minBetween === null || model.minBetween > 0));
      assert.ok(model.maxBendRatio < 1);
    }
  });
}

test("constrained figure-eight rejects an invalid bundle and grows the same design", () => {
  assert.throws(() => buildBundle(eight, recipe(eight, {count: 5, fit: "fixed"})), /指定条件/);
  const expanded = buildBundle(eight, recipe(eight, {count: 5}));
  assert.ok(expanded.scale > 1);
  assert.equal(expanded.crossings.length, 100);
  assert.equal(buildBundle(awaji, recipe(awaji, {fit: "fixed"})).scale, 1);
  const narrow = buildBundle(eight, recipe(eight, {count: 3, diameter: 0.24, gap: 0.1, fit: "fixed"}));
  assert.equal(narrow.scale, 1);
  assert.equal(narrow.crossings.length, 36);
  assert.equal(narrow.strands[0].radius, 0.12);
  assert.ok(narrow.minBetween > 0.09);
});

test("recipe reload and changes in count preserve individual colors and reproduce the scene", () => {
  const wide = buildBundle(awaji, recipe(awaji, {count: 5, colors: ["#7f2b28","#d5a12a","#5a1fbb","#c1a596","#889933"]}));
  const reduced = buildBundle(awaji, {...wide.recipe, count: 2});
  const recovered = buildBundle(awaji, {...JSON.parse(JSON.stringify(reduced.recipe)), count: 5});
  assert.deepEqual(recovered.scene, wide.scene);
  assert.throws(() => buildBundle(eight, wide.recipe), /基準データ/);
  assert.throws(() => readRecipe({...wide.recipe, count: 10}), /本数/);
  assert.throws(() => readRecipe({...wide.recipe, diameter: NaN}), /直径/);
  assert.throws(() => readRecipe({...wide.recipe, version: 3}), /形式/);
});

test("continuous awaji retains one ID and color across two reusable parts", () => {
  const scene = repeatSideBySide(buildBundle(awaji, recipe(awaji)));
  const compiled = compileScene(recolorScene(scene, "M2", "#623e8a"));
  assert.equal(compiled.crossings.length, 144);
  assert.deepEqual(compiled.strands.map(strand => strand.id), ["M1","M2","M3"]);
  assert.equal(compiled.strands[1].color, "#623e8a");
  assert.equal(scene.cords[1].route.length, 3);
  assert.equal(scene.instances[0].part, scene.instances[1].part);
});

test("Tokyo inventory snapshot reconciles source counts and reviewed URLs", () => {
  const inventory = json("../experiments/tokyo/inventory.json");
  const cases = json("../experiments/tokyo/cases.json");
  assert.equal(new Set(inventory.entries.map(row => row.path)).size, inventory.entries.length);
  for (const [category, length] of Object.entries(inventory.summary)) {
    assert.equal(inventory.entries.filter(row => row.category === category).length, length);
  }
  assert.ok(inventory.summary.work >= 13 && inventory.summary.product >= 94);
  for (const {path} of inventory.entries.filter(row => row.category === "work")) {
    assert.ok(cases[path]?.finding, path);
  }
  for (const path of Object.keys(cases)) {
    assert.ok(inventory.entries.some(entry => entry.path === path), path);
  }
});




test("plum reconstruction keeps the obscured rear out of the source-scoped scene", () => {
  const rejected = json("../experiments/awaji/rejected-ume-observation.json");
  assert.deepEqual(plum.points, rejected.points.slice(0, 68));
  for (const steps of [8, 16, 24, 32]) {
    const {comparisons} = compareLandmarks(plum, sampleTrace(plum.points, steps, plum));
    assert.equal(comparisons.length, 11);
    assert.ok(comparisons.every(item => item.error < 2));
    assert.equal(buildModel(plum, {count: 1, steps}).crossings.length, 11);
  }
  const {scene} = buildBundle(plum, recipe(plum));
  assert.match(scene.parts[0].provenance.note, /裏面経路と固定は未検証/);
  assert.equal(scene.parts[0].provenance.source, plum.source);
});

test("all listed product titles carry an observation checklist and variants remain distinct", () => {
  const {entries} = json("../experiments/tokyo/inventory.json");
  const products = entries.filter(entry => entry.category === "product");
  const counts = {};
  for (const entry of products) {
    const {kind, needed} = productCandidate(entry);
    assert.ok(needed.length > 10);
    counts[kind] = (counts[kind] ?? 0) + 1;
  }
  assert.deepEqual(counts, {hair:30, space:17, ring:5, ear:21, fastener:13, wrist:2, table:4, neck:2});
  assert.equal(products.filter(entry => productCandidate(entry).series === "Double Flowers").length, 3);
  assert.equal(products.filter(entry => productCandidate(entry).series === "Sushi").length, 4);
  assert.equal(productCandidate({category:"work"}), null);
});


const hugging = json("../experiments/catalog/traces/hugging-awaji.json");
const pairedRecipe = (first, second) => ({
  format: "mizuhiki-bundle", version: 2, template: hugging.id, fit: "fixed",
  groups: [
    {id: "purple", count: first, diameter: 1.2, gap: 0.3, colors: ["#454170","#8c72b0","#a98ec9"]},
    {id: "magenta", count: second, diameter: 0.8, gap: 0.25, colors: ["#79254e","#b3507a"]}
  ]
});

test("two Awaji bundles retain each source crossing and admit unequal widths and counts", () => {
  const overGroup = ["purple","magenta","magenta","purple","magenta","purple","purple","magenta"];
  const underGroup = ["purple","purple","purple","magenta","purple","magenta","magenta","magenta"];
  for (const [a, b] of [[1, 1], [3, 2], [1, 4], [5, 3], [9, 9]]) {
    const model = buildBundle(hugging, pairedRecipe(a, b));
    const compiled = compileScene(model.scene);
    const paths = group => compiled.strands.filter(strand => strand.id.startsWith(group + "."));
    assert.equal(paths("purple").length, a);
    assert.equal(paths("magenta").length, b);
    assert.equal(compiled.crossings.length, a ** 2 + b ** 2 + 6 * a * b);
    const crossings = new Map(compiled.crossings.map(crossing => [crossing.id, crossing]));
    for (const [i, top] of overGroup.entries()) {
      for (const {id: over} of paths(top)) {
        for (const {id: under} of paths(underGroup[i])) {
          const crossing = crossings.get(`main/gc${i+1}-o${over}-u${under}`);
          assert.equal(crossing.over.cord, over);
          assert.equal(crossing.under.cord, under);
          assert.ok(crossing.gap > 0);
        }
      }
    }
    assert.ok(paths("purple").every(strand => strand.radius === 0.6));
    assert.ok(paths("magenta").every(strand => strand.radius === 0.4));
    assert.ok(model.minSelf > 0 && model.minBetween > 0 && model.maxBendRatio < 1);
  }
});

test("two-group recipe is ID-bound and keeps colors when the other group is shortened or restored", () => {
  const value = pairedRecipe(3, 2);
  const original = buildBundle(hugging, value);
  const reloaded = JSON.parse(JSON.stringify(original.recipe));
  reloaded.groups.reverse();
  assert.deepEqual(buildBundle(hugging, reloaded).scene, original.scene);
  reloaded.groups.find(group => group.id === "purple").count = 1;
  const reduced = buildBundle(hugging, reloaded);
  assert.equal(reduced.scene.cords.find(cord => cord.id === "magenta.M2").color, "#b3507a");
  const {groups} = reduced.recipe;
  groups.find(group => group.id === "purple").count = 3;
  assert.deepEqual(buildBundle(hugging, reduced.recipe).scene, original.scene);
  assert.throws(() => buildBundle(hugging, {...value, groups: [{...value.groups[0], id: "missing"}, value.groups[1]]}), /対応する束設定/);
  assert.throws(() => buildBundle(hugging, {...value, groups: [value.groups[0], value.groups[0]]}), /固有の束設定/);
  assert.throws(() => buildBundle(hugging, recipe(hugging)), /基準経路ごと/);
});


test("complete plum diagram uses three levels and corroborates the eleven Tsuda crossings", () => {
  const trace = json("../experiments/tokyo/ume-walker.json");
  for (const steps of [8, 16, 32]) {
    const {comparisons} = compareLandmarks(trace, sampleTrace(trace.points, steps, trace));
    assert.equal(comparisons.length, 17);
    assert.ok(comparisons.every(item => item.error < 8));
    assert.equal(buildModel(trace, {count: 1, steps}).crossings.length, 17);
  }
  const single = buildBundle(trace, recipe(trace, {count: 1}));
  const model = compileScene(single.scene);
  assert.ok(model.crossings.every(crossing => crossing.gap > 0));
  const crossing = group => model.crossings.find(crossing => crossing.id.startsWith("main/g" + group + "-"));
  assert.equal(crossing(12).under.point[2], 0);
  assert.equal(crossing(11).over.point[2], 0);
  assert.ok(crossing(16).over.point[2] > 0 && crossing(16).under.point[2] < 0);
  const groups = new Set([4, 5, 6, 8, 9, 10, 11, 12, 13, 15, 16].map(group => "g" + group + "-oM1-uM1"));
  const [part] = single.scene.parts;
  const shared = {...single.scene, parts: [{...part, crossings: part.crossings.filter(({id}) => groups.has(id))}]};
  const front = buildBundle(plum, recipe(plum, {count: 1}));
  assert.equal(crossingSignature(shared), crossingSignature(front.scene));
  assert.throws(() => buildBundle({...trace, depthLevels: {"11+":-1}}, recipe(trace)), /層と上下/);
  assert.throws(() => buildBundle({...trace, depthLevels: {"100+":0}}, recipe(trace)), /交差ID/);
  assert.throws(() => buildBundle(trace, recipe(trace, {count: 5, fit: "fixed"})), /指定条件/);
  for (const count of [3, 5]) {
    const bundle = buildBundle(trace, recipe(trace, {count}));
    assert.equal(bundle.crossings.length, 17 * count ** 2);
    assert.ok(bundle.minSelf > 0 && bundle.minBetween > 0 && bundle.maxBendRatio < 1);
  }
});

test("three-layer plum study reuses paths with independent cord IDs at the nominated size", () => {
  const {scene, bounds, minBetween} = makeLayeringStudy(plum);
  assert.deepEqual(JSON.parse(JSON.stringify(scene)), json("../experiments/tokyo/layered-ume-study.json"));
  const compiled = compileScene(scene);
  assert.equal(compiled.crossings.length, 825);
  assert.equal(scene.parts.length, 1);
  assert.equal(scene.units, "mm");
  assert.equal(scene.instances.length, 3);
  assert.ok(Math.abs(bounds[0] - 60) < 1e-6 && bounds[1] <= 60 && minBetween > 0);
  const recolored = recolorScene(scene, "inner.M2", "#acd381");
  assert.equal(recolored.cords.find(cord => cord.id === "inner.M2").color, "#acd381");
  assert.equal(recolored.cords.find(cord => cord.id === "outer.M2").color, "#c3b5b8");
});



test("twisted hugging Awaji connects five real cords through four placements without compression", () => {
  const {scene, bounds, crossings, connectors, minSelf, minBetween, maxBendRatio} = makeRasenStudy(hugging);
  assert.deepEqual(JSON.parse(JSON.stringify(scene)), json("../experiments/tokyo/rasen-study.json"));
  assert.ok(Math.abs(bounds[1] - 300) < 1e-6 && bounds[0] < 100);
  assert.ok(minSelf > 0.3 && minBetween > 0.11 && maxBendRatio < 0.2);
  assert.equal(crossings, 196);
  assert.equal(connectors, 15);
  assert.equal(scene.parts.length, 2);
  assert.equal(scene.instances.length, 5);
  const ascending = ["motif-4","motif-3","motif-2","motif-1"];
  for (const cord of scene.cords) {
    assert.equal(cord.route.length, 7);
    const motifOrder = cord.route.filter(item => item.instance !== "connections").map(item => item.instance);
    assert.deepEqual(motifOrder, cord.id.startsWith("magenta.") ? ascending : [...ascending].reverse());
  }
  const altered = compileScene(recolorScene(scene, "magenta.M2", "#bfd4ba"));
  assert.equal(altered.strands.find(strand => strand.id === "magenta.M2").color, "#bfd4ba");
  assert.equal(altered.strands.find(strand => strand.id === "magenta.M1").color, "#ad955f");
  assert.equal(altered.crossings.length, 196);
  assert.throws(() => makeRasenStudy(hugging, {joining:"individual"}), /"minBetween":-/);
});


test("every product on the sitemap has its own photo observation and missing detail", () => {
  const inventory = json("../experiments/tokyo/inventory.json");
  const photos = json("../experiments/tokyo/product-photos.json");
  const products = inventory.entries.filter(entry => entry.category === "product");
  assert.equal(photos.basis, "product-sitemap-image");
  assert.deepEqual(Object.keys(photos.entries).sort(), products.map(({path}) => path).sort());
  for (const {path} of products) {
    const {image, visible, needed} = photos.entries[path];
    const source = new URL(image);
    assert.equal(source.origin, "https://cdn.shopify.com");
    assert.ok(visible.length > 8 && needed.length > 8, path);
  }
});

test("visible tassel paths preserve five open cord IDs and reject additional projected crossings", () => {
  const trace = json("../experiments/tokyo/tassel-observation.json");
  const photos = json("../experiments/tokyo/product-photos.json");
  const inventory = json("../experiments/tokyo/inventory.json");
  const path = inventory.entries.find(entry => entry.url === trace.source).path;
  assert.equal(photos.entries[path].image, trace.image);
  for (const steps of [8,16,32]) {
    const {scene, minSelf, minBetween, maxBendRatio} = makeVisibleTassel(trace, {steps});
    const model = compileScene(scene);
    assert.equal(model.crossings.length, 0);
    assert.deepEqual(model.strands.map(strand => strand.id), trace.strands.map(strand => strand.id));
    assert.ok(model.strands.every(strand => !strand.closed));
    assert.ok(minSelf > 0 && minBetween > 0.22 && maxBendRatio < 0.02);
    assert.match(scene.parts[0].provenance.note, /かしめの内部/);
    if (steps === 16) assert.deepEqual(JSON.parse(JSON.stringify(scene)), json("../experiments/tokyo/tassel-visible.json"));
  }
  const [a, b] = trace.strands;
  assert.throws(() => makeVisibleTassel({...trace, strands: [
    {...a, points: [[100, 100], [200, 200]]}, {...b, points: [[100, 200], [200, 100]]}
  ]}), /未記録の交差/);
});


test("photo landmarks agree across sampling and the visible wave keeps the front bundle above the rear", () => {
  for (const steps of [8, 16, 32]) {
    const {comparisons} = compareLandmarks(clef, sampleTrace(clef.points, steps, clef));
    assert.equal(comparisons.length, 1);
    assert.ok(comparisons[0].error < 6);
    const {landmarks, scene} = compileObservation(wave, {steps});
    assert.equal(landmarks.length, 1);
    assert.ok(landmarks[0].errorPixels < 2);
    const [crossing] = compileScene(scene).crossings;
    assert.equal(crossing.over.cord, "front");
    assert.equal(crossing.under.cord, "rear");
  }
  const model = buildBundle(wave, {
    format: "mizuhiki-bundle", version: 2, template: wave.id, fit: "fixed",
    groups: [
      {id:"front", count:3, diameter:0.8, gap:0.25, colors:["#b98e5e"]},
      {id:"rear", count:2, diameter:0.8, gap:0.25, colors:["#9d773f"]}
    ]
  });
  const compiled = compileScene(model.scene);
  assert.equal(compiled.strands.length, 5);
  assert.equal(compiled.crossings.length, 6);
  assert.ok(compiled.crossings.every(hit => hit.gap > 0 &&
    hit.over.cord.startsWith("front.") && hit.under.cord.startsWith("rear.")));
  assert.match(model.scene.parts[0].provenance.note, /鎖は未採点/);
});

test("new reconstructed portions link to their individual photos and retain scope when serialized", () => {
  const photos = json("../experiments/tokyo/product-photos.json").entries;
  const inventory = json("../experiments/tokyo/inventory.json");
  const cases = json("../experiments/tokyo/cases.json");
  for (const trace of [clef, wave]) {
    const entry = inventory.entries.find(entry => entry.url === trace.source);
    assert.equal(photos[entry.path].image, trace.image);
    assert.equal(cases[entry.path].template, trace.id);
  }
  const model = buildBundle(clef, recipe(clef, {count: 3}));
  const serialized = JSON.parse(JSON.stringify(model.scene));
  assert.match(serialized.parts[0].provenance.note, /下の玉/);
  assert.equal(compileScene(serialized).crossings.length, 9);
});


test("Tamago photo band keeps its sampled overlap when the two visible groups change size", () => {
  const trace = json("../experiments/tokyo/tamago-band.json");
  for (const steps of [8,16,32]) {
    const {scene, landmarks} = compileObservation(trace, {steps});
    const [hit] = compileScene(scene).crossings;
    assert.equal(hit.over.cord, "black");
    assert.equal(hit.under.cord, "yellow");
    assert.ok(landmarks[0].errorPixels < 4 && hit.gap > 0);
  }
  const value = {format:"mizuhiki-bundle", version:2, template:trace.id, fit:"grow",
    groups: trace.strands.map(({id,color}, i) =>
      ({id,count:[3,2][i],diameter:0.8,gap:0.25,colors:[color]}))};
  const model = buildBundle(trace, value);
  assert.equal(model.crossings.length, 6);
  assert.ok(model.crossings.every(({over, under}) =>
    over.strand.startsWith("black.") && under.strand.startsWith("yellow.")));
  assert.throws(() => buildBundle(trace, {...value, fit:"fixed"}), /指定条件/);
  assert.match(model.scene.parts[0].provenance.note, /黒帯の裏の閉じ方/);
});

test("Tamago reference envelope and sampled tabletop contact reject gaps and penetration", () => {
  const trace = json("../experiments/tokyo/tamago-band.json");
  const {scene, bounds, contact} = makeTamagoSupportStudy(trace);
  assert.deepEqual(JSON.parse(JSON.stringify(scene)), json("../experiments/tokyo/tamago-support.json"));
  assert.deepEqual(bounds, trace.publishedDimensionsMm);
  assert.ok(contact.containsProbe);
  assert.equal(contact.contacts.length, 4);
  assert.equal(contact.area, 624);
  const model = compileScene(scene);
  assert.equal(model.crossings.length, 1);
  assert.equal(model.strands.filter(strand => strand.closed).length, 4);
  assert.equal(measureTableContact(model, {probe:[40,0]}).containsProbe, false);
  const high = measureTableContact(model, {z:0.1});
  assert.equal(high.minimum, -0.1);
  assert.equal(high.containsProbe, false);
  const low = measureTableContact(model, {z:-0.1});
  assert.equal(low.minimum, 0.1);
  assert.deepEqual(low.contacts, []);
  assert.equal(low.containsProbe, false);
});
