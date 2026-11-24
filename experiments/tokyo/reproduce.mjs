import {readFile, writeFile} from "node:fs/promises";
import {compareLandmarks} from "../awaji/model.mjs";
import {compileObservation} from "../catalog/observations.mjs";
import {buildBundle, maxCount} from "./bundle.mjs";
import {productCandidate} from "./candidates.mjs";
import {makeRasenStudy} from "./rasen.mjs";
import {makeTamagoSupportStudy, measureTableContact} from "./table-support.mjs";
import {makeVisibleTassel} from "./tassel.mjs";
import {makeLayeringStudy} from "./layering.mjs";
import {makeLeafRepeat} from "./leaf-repeat.mjs";
import {makeLeafPassageStudy} from "./leaf-passage.mjs";
import {repeatSideBySide} from "./repeat.mjs";
import {crossingSignature} from "../catalog/signature.mjs";
import {compileScene} from "../scene/format.mjs";
import {modelBounds} from "../awaji/renderer.mjs";
import {measureGeometry, sampleTrace} from "../awaji/geometry.mjs";

const read = async file => JSON.parse((await readFile(new URL(file, import.meta.url), "utf8")).replace(/^\uFEFF/, ""));
const round = value => value === null ? null : Number(value.toFixed(6));
const defaults = {format: "mizuhiki-bundle", version: 1, diameter: 0.8, gap: 0.25, fit: "grow", colors: []};
const cases = [];
let awajiThree, walkerSingle, tsudaSingle;
for (const file of ["../awaji/trace.json", "../awaji/trace-awaji-photo.json", "../awaji/trace-eight.json", "hiraume-front.json", "ume-walker.json", "clef-upper.json"]) {
  const trace = await read(file);
  for (let count = 1; count <= maxCount; count++) {
    const {recipe, ...model} = buildBundle(trace, {...defaults, template: trace.id, count});
    cases.push({recipe, source: trace.source, scope: trace.scope, scale: model.scale, crossings: model.crossings.length,
      bounds: modelBounds(model).halfExtents.map(half => round(2 * half)),
      minSelf: round(model.minSelf), minBetween: round(model.minBetween), maxBendRatio: round(model.maxBendRatio)});
    if (trace.id === "awaji-tsuda-01" && count === 3) awajiThree = {recipe, ...model};
    if (trace.id === "ume-walker-01" && count === 1) walkerSingle = model.scene;
    if (trace.id === "hiraume-tsuda-front-01" && count === 1) tsudaSingle = model.scene;
  }
}
const eight = await read("../awaji/trace-eight.json");
const constrained = {...defaults, template: eight.id, count: 5, fit: "fixed"};
let rejected;
try {
  buildBundle(eight, constrained);
} catch (error) {
  rejected = error.message;
}
if (!rejected) throw new Error("The constrained figure-eight was expected to be rejected");
const continuousScene = repeatSideBySide(awajiThree);
const continuous = compileScene(continuousScene);
const continuousClearance = measureGeometry(continuous.strands);
const hugging = await read("../catalog/traces/hugging-awaji.json");
const paired = [[1, 1], [3, 2], [1, 4], [5, 3], [9, 9]].map(([first, second]) => {
  const {recipe, ...model} = buildBundle(hugging, {...defaults, version: 2, template: hugging.id, fit: "fixed",
    groups: [
      {id: "purple", count: first, diameter: 1.2, gap: 0.3, colors: ["#4c367c"]},
      {id: "magenta", count: second, diameter: 0.8, gap: 0.25, colors: ["#972659"]}
    ]});
  return {recipe, strands: model.strands.length, crossings: model.crossings.length,
    scale: model.scale, minSelf: round(model.minSelf), minBetween: round(model.minBetween),
    maxBendRatio: round(model.maxBendRatio)};
});
let pairedRepeatError;
try {
  repeatSideBySide(buildBundle(hugging, paired[1].recipe));
} catch (error) {
  pairedRepeatError = error.message;
}
if (!pairedRepeatError) throw new Error("Expected the simple side-by-side connector to reject this paired bundle");
const inventory = await read("inventory.json"), reviewed = await read("cases.json");
const photoAudit = await read("product-photos.json");
const tasselObservation = await read("tassel-observation.json");
const {scene: tasselScene, ...tassel} = makeVisibleTassel(tasselObservation);
const products = inventory.entries.filter(entry => entry.category === "product").map(entry => {
  const candidate = productCandidate(entry);
  const note = reviewed[entry.path];
  const photo = photoAudit.entries[entry.path];
  return {path: entry.path, ...candidate, evidence: note ? "source-reviewed" : photo ? "sitemap-photo" : "title-only", photo,
    observation: note?.finding, verifiedComponent: note?.model, study: note?.study};
});
const sharedGroups = [4, 5, 6, 8, 9, 10, 11, 12, 13, 15, 16];
const [walkerPart] = walkerSingle.parts;
const sharedPart = {...walkerPart, crossings: walkerPart.crossings.filter(({id}) =>
  sharedGroups.some(group => id.startsWith("g" + group + "-")))};
const sharedPlum = {walkerGroups: sharedGroups, walker: crossingSignature({...walkerSingle, parts: [sharedPart]}),
  tsuda: crossingSignature(tsudaSingle)};
if (sharedPlum.walker !== sharedPlum.tsuda) throw new Error("The shared plum crossings changed");
const {scene: layeredScene, ...layeredUme} = makeLayeringStudy(await read("hiraume-front.json"));
const {scene: rasenScene, ...rasen} = makeRasenStudy(hugging);
const rasenVariants = [{samples:32}, {samples:128}, {copies:2, counts:[6,6]}].map(options => {
  const {scene, ...summary} = makeRasenStudy(hugging, options);
  return {options, ...summary};
});
let rasenIndividualError;
try {
  makeRasenStudy(hugging, {joining:"individual"});
} catch (error) {
  rasenIndividualError = error.message;
}
if (!rasenIndividualError) throw new Error("Expected independent Cubics to fail the same arrangement");
const wave = await read("wave-cross.json"), clef = await read("clef-upper.json");
const waveBundles = [[1, 1], [2, 2], [3, 2], [5, 5], [9, 9]].map(([front, rear]) => {
  const group = {diameter: 0.8, gap: 0.25, colors: []};
  const {recipe, ...model} = buildBundle(wave, {format: "mizuhiki-bundle", version: 2, template: wave.id, fit: "grow",
    groups: [{id:"front", count:front, ...group}, {id:"rear", count:rear, ...group}]});
  return {recipe, crossings: model.crossings.length, scale: model.scale, minBetween: round(model.minBetween)};
});
const photoLandmarks = [8, 16, 32].map(steps => ({steps,
  clef: compareLandmarks(clef, sampleTrace(clef.points, steps, clef)).comparisons,
  wave: compileObservation(wave, {steps}).landmarks}));
const tamago = await read("tamago-band.json");
const {scene: tamagoScene, ...tamagoSupport} = makeTamagoSupportStudy(tamago);
const tamagoModel = compileScene(tamagoScene);
const tableTrials = [0.1, -0.1].map(z => ({z, ...measureTableContact(tamagoModel, {z})}));
const tamagoBundles = [[1,1],[2,2],[3,2],[5,5],[9,9]].map(([front, rear]) => {
  const {recipe, ...model} = buildBundle(tamago, {format: "mizuhiki-bundle", version: 2,
    template: tamago.id, fit:"grow", groups: tamago.strands.map(({id,color}, i) =>
      ({id,count:[front,rear][i],diameter:0.8,gap:0.25,colors:[color]}))});
  return {recipe, crossings: model.crossings.length, scale:model.scale, minBetween: round(model.minBetween)};
});
const tamagoLandmarks = [8,16,32].map(steps => ({steps, landmarks:compileObservation(tamago, {steps}).landmarks}));
const leaf = await read("leaf-outer-arc.json");
const leafLandmarks = [8,16,32].map(steps => ({steps, landmarks:compileObservation(leaf, {steps}).landmarks}));
const leafRecipe = (counts, fit) => ({format:"mizuhiki-bundle", version:2, template:leaf.id, fit,
  groups:leaf.strands.map(({id,color}, i) => ({id, count:counts[i], diameter:[0.8,1,0.65][i],
    gap:[0.25,0.3,0.2][i], colors:[color]}))});
const leafBundles = [[1,1,1], [2,2,2], [3,2,4], [5,4,2], [9,9,9]].map(counts => {
  const {recipe, scale, crossings, minBetween} = buildBundle(leaf, leafRecipe(counts, "grow"));
  return {recipe, scale, crossings:crossings.length, minBetween:round(minBetween)};
});
let leafFixedError;
try {
  buildBundle(leaf, leafRecipe([9,9,9], "fixed"));
} catch (error) {
  leafFixedError = error.message;
}
if (!leafFixedError) throw new Error("Expected the fixed leaf fragment at 9+9+9 to fail");
const awajiPhoto = await read("../awaji/trace-awaji-photo.json");
const leafRepeat = [];
for (const rows of [1,2,3,4]) {
  const samples = [8,16,32].map(steps => {
    const {trace, stages, seedLandmarkErrors} = makeLeafRepeat(awajiPhoto, {rows, steps});
    return {steps, stages, visits: trace.visits, seedErrorPixels: round(Math.max(...seedLandmarkErrors))};
  });
  const {trace} = makeLeafRepeat(awajiPhoto, {rows});
  const bundles = (rows === 4 ? [1,2,3] : [1]).map(count => {
    const {recipe, scene, scale, crossings, minSelf, minBetween} =
      buildBundle(trace, {...defaults, template:trace.id, count});
    return {recipe, scale, crossings:crossings.length, routes:scene.cords.map(({id,route}) => ({id, spans:route.length})),
      minSelf:round(minSelf), minBetween:round(minBetween)};
  });
  leafRepeat.push({rows, samples, bundles});
}
const linkedLeaf = makeLeafPassageStudy();
const missedLeaf = makeLeafPassageStudy({pitch:21});
const leafPassage = [{}, {rows:2}, {rows:3}, {subdivisions:16}, {subdivisions:64},
  {pitch:8}, {pitch:18}, {pitch:19.5}, {pitch:21}, {cordRadius:0.8}].map(options => {
  const {scene, ...measures} = makeLeafPassageStudy(options);
  return {options, spans:scene.cords[0].route.length, ...measures};
});
const report = {products, leafPassage, leafRepeat, leafLandmarks, leafBundles, leafFixedError, tamagoBundles, tamagoLandmarks, tamagoSupport, tableTrials, photoLandmarks, waveBundles, tassel, rasen, rasenVariants, rasenIndividualError, layeredUme, sharedPlum, node: process.version, scope: "sampled geometry, design units", cases, paired, pairedRepeatError,
  rejected: {recipe: constrained, reason: rejected},
  continuous: {recipe: awajiThree.recipe, instances: continuousScene.instances.length,
    strands: continuous.strands.length, crossings: continuous.crossings.length,
    minSelf: round(continuousClearance.minSelf), minBetween: round(continuousClearance.minBetween)}};
const output = JSON.stringify(report, null, 2) + "\n";
if (process.argv.includes("--write")) {
  await writeFile(new URL("./leaf-passage.json", import.meta.url), JSON.stringify(linkedLeaf.scene) + "\n");
  await writeFile(new URL("./leaf-passage-miss.json", import.meta.url), JSON.stringify(missedLeaf.scene) + "\n");
  await writeFile(new URL("./tamago-support.json", import.meta.url), JSON.stringify(tamagoScene) + "\n");
  await writeFile(new URL("./tassel-visible.json", import.meta.url), JSON.stringify(tasselScene) + "\n");
  await writeFile(new URL("./rasen-study.json", import.meta.url), JSON.stringify(rasenScene) + "\n");
  await writeFile(new URL("./layered-ume-study.json", import.meta.url), JSON.stringify(layeredScene) + "\n");
  await writeFile(new URL("../../evidence/tokyo-bundle-measurements.json", import.meta.url), output);
}
process.stdout.write(output);










