import {readFileSync, writeFileSync} from "node:fs";
import {compileDesign} from "./design.mjs";
import {guardDesignEdit} from "./design-edit.mjs";

const read = path => JSON.parse(readFileSync(path,"utf8").replace(/^\uFEFF/,""));
const document = path => read(new URL(path,import.meta.url));
const summary = ({fraction,blocked,trials,compiled}) => ({
  fraction,blocked,trials,crossings:compiled.report.crossingWitnesses,passages:compiled.report.passages,
  attachmentGaps:compiled.model.attachments?.map(({id,gap,status})=>({id,gap,status})) ?? [],
  minBetween:compiled.report.minBetween,physicalStatus:compiled.report.physicalStatus
});
const [command,from,to] = process.argv.slice(2);
if (command === "--check" && from && to) {
  console.log(JSON.stringify(summary(guardDesignEdit(read(from),read(to))),null,2));
} else {
  if (command !== "--write") throw new Error("Use --write or --check <from.json> <to.json>");
  const from = document("guarded-design.json"), to = structuredClone(from);
  const spans = to.scene.parts[0].paths[1].segments;
  spans[2].to[1] = 0.65;
  spans[3].to[1] = 0.4;
  const rim = document("../../tests/fixtures/guarded-aperture.json"), outside = structuredClone(rim);
  outside.scene.instances[1].translation[0] = 20;
  const fixed = structuredClone(rim);
  fixed.scene.attachments = [{id:"tether",kind:"contact",gap:[13.2,15.3],
    a:{instance:"ring",path:"rim",segment:"s0",t:0},b:{instance:"route",path:"stem",segment:"mid",t:0.5}}];
  const fixedOutside = structuredClone(fixed);
  fixedOutside.scene.instances[1].translation[0] = 20;
  const staticEndpoints = [from,to].map(design => {
    const {report} = compileDesign(design);
    return {geometryStatus:report.geometryStatus,crossings:report.crossingWitnesses};
  });
  const cases = {replacement:[from,to],rim:[rim,outside],fixed:[fixed,fixedOutside]};
  const results = Object.fromEntries(Object.entries(cases).map(([id,[initial,target]]) =>
    [id,[8,16,32].map(steps=>({steps,...summary(guardDesignEdit(initial,target,{steps}))}))]));
  const output = JSON.stringify({node:process.version,staticEndpoints,results},null,2)+"\n";
  writeFileSync(new URL("../../evidence/design-edit-measurements.json",import.meta.url),output);
  console.log(JSON.stringify(Object.fromEntries(Object.entries(results).map(([id,rows])=>
    [id,rows.map(({fraction,blocked})=>[fraction,blocked.reason])]))));
}
