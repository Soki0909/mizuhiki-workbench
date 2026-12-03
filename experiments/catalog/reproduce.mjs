import {mkdirSync,readFileSync,writeFileSync} from "node:fs";
import {compileObservation} from "./observations.mjs";
import {makeAttachmentTrial,makeOverhand,migrateTrace} from "./models.mjs";
import {buildModel,inspectModel} from "../awaji/model.mjs";
import {arcLengths,measureBends,measureGeometry} from "../awaji/geometry.mjs";
import {compileScene} from "../scene/format.mjs";
import {crossingSignature} from "./signature.mjs";
import {makePlait,plaitRecipes} from "./plaits.mjs";

const read = url=>JSON.parse(readFileSync(url,"utf8").replace(/^\uFEFF/,""));
const local = path=>new URL(path,import.meta.url);
const catalog = read(local("./catalog.json"));
const awaji = read(local("../awaji/trace.json"));
const photo = read(local("../awaji/trace-awaji-photo.json"));
const eight = read(local("../awaji/trace-eight.json"));
const ids = new Set();
const models = new Map([
  ["awaji-one",migrateTrace(awaji,"awaji-one",{count:1})],
  ["awaji-photo",migrateTrace(photo,"awaji-photo",{count:1})],
  ["eight-one",migrateTrace(eight,"eight-one",{count:1})],
  ["parallel-awaji",migrateTrace(awaji,"parallel-awaji",{count:2})],
  ["eight-narrow",migrateTrace(eight,"eight-narrow",{count:2,spacing:0.65,radius:0.24})],
  ["overhand",makeOverhand()],
  ...plaitRecipes.map(recipe=>[recipe.id,makePlait(recipe)])
]);
const observations = ["awaji-two-tsuda","koma-front","reverse-awaji-tora","hugging-awaji","half-knot","reef"].map(id=>read(local("./traces/"+id+".json")));
const landmarks = {};
for (const observation of observations) {
  const rounds = [8,16,24].map(steps=>({steps,...compileObservation(observation,{steps})}));
  models.set(observation.id,rounds[1].scene);
  landmarks[observation.id] = rounds.map(({steps,landmarks})=>({steps,landmarks}));
}
const measured = {};
for (const entry of catalog.entries) {
  if (!/^[a-z0-9-]+$/.test(entry.id) || ids.has(entry.id) || !entry.name || !entry.locator || !entry.note ||
      !Array.isArray(entry.aliases) || !entry.sources.length ||
      !entry.sources.every(id=>Object.hasOwn(catalog.sources,id))) throw new Error("Invalid catalog entry: "+entry.id);
  ids.add(entry.id);
  const scene = models.get(entry.id);
  const displayable = ["trace","partial","generated"].includes(entry.status);
  if (displayable !== Boolean(scene)) throw new Error("Catalog and model disagree: "+entry.id);
  if (!scene) continue;
  const model = compileScene(scene);
  if (model.strands.length!==entry.cords || model.crossings.length!==entry.crossings) {
    throw new Error("Catalog and counts disagree: "+entry.id);
  }
  const {minSelf,minBetween} = measureGeometry(model.strands);
  const maxBend = Math.max(...measureBends(model.strands).map(bend=>bend.maxRatio));
  if (minSelf<0 || minBetween<0 || maxBend>=1 || model.crossings.some(hit=>hit.gap<0)) {
    throw new Error("Catalog sample fails nominal geometric checks: "+entry.id);
  }
  measured[entry.id] = {scope:entry.status,cords:model.strands.length,declaredCrossings:model.crossings.length,
    crossingSignature:crossingSignature(scene),
    crossingTypes:{
      self:model.crossings.filter(hit=>hit.over.cord===hit.under.cord).length,
      mutual:model.crossings.filter(hit=>hit.over.cord!==hit.under.cord).length
    },minSelf,minBetween,maxBend,lengths:model.strands.map(({id,points})=>({id,length:arcLengths(points).at(-1)}))};
}
if (Object.keys(measured).length!==models.size) throw new Error("Uncataloged model");

const bundleSweep = [0.65,0.8,1,1.5,3.4].map(spacing=>{
  const radius = spacing===0.65?0.24:Math.min(0.45,spacing*0.37);
  try {
    const model = buildModel(eight,{count:2,spacing,radius});
    const {crossings} = inspectModel(model);
    const {minSelf,minBetween} = measureGeometry(model.strands);
    return {spacing,radius,crossings,minSelf,minBetween};
  } catch (error) {
    return {spacing,radius,error:error.message};
  }
});
const narrowRepeat = [8,16,24,32].map(steps=>{
  const model = buildModel(eight,{count:2,spacing:0.65,radius:0.24,steps});
  const {minSelf,minBetween} = measureGeometry(model.strands);
  return {steps,...inspectModel(model),minSelf,minBetween};
});
const attachments = [1.5,2,2.2,2.3].map(spacing=>({spacing,...compileScene(makeAttachmentTrial(spacing)).attachments[0]}));
const signatureGroups = new Map();
for (const [id,model] of Object.entries(measured)) {
  const sig = model.crossingSignature;
  signatureGroups.set(sig,[...(signatureGroups.get(sig) ?? []),id]);
}
const report = {node:process.version,entries:catalog.entries.length,sources:Object.keys(catalog.sources).length,
  statuses:Object.fromEntries(["trace","partial","generated","reviewed","obscured","index"].map(status=>
    [status,catalog.entries.filter(entry=>entry.status===status).length])),
  measured,matchingSignatures:[...signatureGroups.values()].filter(ids=>ids.length>1),
  landmarks,bundleSweep,narrowRepeat,attachments};
if (process.argv.includes("--write")) {
  const modelDir = local("./models/");
  mkdirSync(modelDir,{recursive:true});
  for (const [id,scene] of models) writeFileSync(new URL(id+".json",modelDir),JSON.stringify(scene)+"\n");
  writeFileSync(local("../../evidence/catalog-measurements.json"),JSON.stringify(report,null,2)+"\n");
  writeFileSync(local("../../evidence/scenes/attachment-trial.json"),JSON.stringify(makeAttachmentTrial(),null,2)+"\n");
}
console.log(JSON.stringify({entries:report.entries,sources:report.sources,models:models.size,statuses:report.statuses},null,2));

