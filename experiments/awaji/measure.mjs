import {readFileSync, writeFileSync} from "node:fs";
import {buildModel,inspectModel} from "./model.mjs";
import {measureGeometry} from "./geometry.mjs";

const trace = JSON.parse(readFileSync(new URL("./trace.json",import.meta.url),"utf8").replace(/^\uFEFF/,""));
const rows = [];
for (const [name,options] of [
  ...[8,16,24].flatMap(steps=>[1,2].map(count=>["reference",{count,steps}])),
  ["thick",{radius:1.8}],["shallow",{height:0.5}],["wide",{spacing:8}],
]) {
  const result = {name,options};
  try {
    const model = buildModel(trace,{height:trace.legacyHeight,...options});
    const {minSelf,minBetween} = measureGeometry(model.strands);
    Object.assign(result,{minSelf,minBetween},inspectModel(model));
  } catch (error) {
    result.error = error.message;
  }
  rows.push(result);
}
const template = buildModel(trace,{height:trace.legacyHeight});
const mutual = template.crossings.filter(({over,under})=>over.strand !== under.strand);
const fixedOrder = Object.fromEntries(template.bundle.map(id=>
  [id+" on top",mutual.filter(({over})=>over.strand !== id).length]));
const report = JSON.stringify({node:process.version,trace:trace.id,
  fixedOrder:{mutualCrossings:mutual.length,incorrect:fixedOrder},rows},null,2)+"\n";
if (process.argv.includes("--write")) writeFileSync(new URL("../../evidence/measurements.json",import.meta.url),report);
console.log(report.trimEnd());

