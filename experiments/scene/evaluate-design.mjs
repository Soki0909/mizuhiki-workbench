import {readFileSync, readdirSync, writeFileSync} from "node:fs";
import {compileDesign} from "./design.mjs";
import {compileScene} from "./format.mjs";

const read = path => JSON.parse(readFileSync(path,"utf8").replace(/^\uFEFF/,""));
const document = path => read(new URL(path,import.meta.url));
const summarize = ({scene,model,report}) => ({
  ...report, sourcePlacements:scene.instances.length, cords:model.strands.map(({id,closed,color,points}) =>
    ({id,closed,color,samples:points.length})), crossings:model.crossings.length,
  minCrossingGap:model.crossings.length ? Math.min(...model.crossings.map(crossing=>crossing.gap)) : null,
  attachments:model.attachments ?? []
});
const [command,input] = process.argv.slice(2);
if (command === "--check") {
  if (!input) throw new Error("Usage: node experiments/scene/evaluate-design.mjs --check <design.json>");
  console.log(JSON.stringify(summarize(compileDesign(read(input))),null,2));
} else {
  if (command !== "--write" && command !== undefined) throw new Error("Use --write or --check <design.json>");
  const base = document("spatial-design.json");
  const moved = structuredClone(base);
  moved.scene.instances[1].translation = [88,50,10];
  moved.bundles[0].count = 5;
  const short = structuredClone(base);
  short.joins[0].handle = 8;
  const paired = document("spatial-crossing.json");
  const movedCrossing = structuredClone(paired);
  movedCrossing.scene.instances[1].translation = [33,12,13];
  movedCrossing.scene.instances[1].scale = 0.9;
  movedCrossing.bundles[2].count = 4;
  const narrowWindow = structuredClone(paired);
  narrowWindow.crossingWindows[0].radius = 0.25;
  const inverted = structuredClone(paired);
  inverted.bundles[0].lateral = [0,0,1];
  inverted.bundles[0].pitch = 4;
  const distantBinding = structuredClone(paired);
  distantBinding.attachmentLanes[0].lanes = [3,2];
  const derivedPaired = structuredClone(paired);
  delete derivedPaired.crossingWindows;
  const closedSeam = document("../../tests/fixtures/seam-and-crossing.json");
  const derivedSeam = structuredClone(closedSeam);
  delete derivedSeam.crossingWindows;
  const derived = document("derived-design.json");
  const derivedEdited = structuredClone(derived);
  derivedEdited.scene.instances[1].translation = [49,12,20];
  derivedEdited.bundles[0].count = 4;
  const cases = Object.fromEntries(Object.entries({spatial:base,movedFive:moved,shortJoin:short,
    holdout:document("../../tests/fixtures/orbit-and-riser.json"),paired,movedCrossing,narrowWindow,inverted,distantBinding,
    closedSeam,derivedPaired,derivedSeam,derived,derivedEdited}).map(([id,design]) =>
    [id,[8,16,32,64].map(subdivisions=>summarize(compileDesign(design,{subdivisions}))) ]));
  const existing = [
    ...["../../evidence/scenes/","../catalog/models/"].flatMap(folder => readdirSync(new URL(folder,import.meta.url))
      .filter(name=>name.endsWith(".json")).sort().map(name=>folder+name)),
    ...["layered-ume-study","rasen-study","tassel-visible","tamago-support","leaf-passage","leaf-passage-miss"]
      .map(name=>"../tokyo/"+name+".json")
  ].map(path => {
    const scene = document(path);
    const model = compileScene(scene,{subdivisions:32});
    const design = compileDesign({format:"mizuhiki-design",version:1,scene});
    const sameModel = JSON.stringify(model) === JSON.stringify(design.model);
    if (!sameModel) throw new Error("Legacy model changed: " + path);
    return {path,sameModel,cords:model.strands.length,crossings:model.crossings.length};
  });
  const output = JSON.stringify({node:process.version,cases,existing},null,2)+"\n";
  if (command === "--write") writeFileSync(new URL("../../evidence/design-measurements.json",import.meta.url),output);
  console.log(JSON.stringify({existing:existing.length,cases:Object.keys(cases)}));
}
