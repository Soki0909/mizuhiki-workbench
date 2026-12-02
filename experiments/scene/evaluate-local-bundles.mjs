import {readFileSync,writeFileSync} from "node:fs";
import {compileDesign} from "./design.mjs";
import {sculptDesignPoints} from "./design-sculpt.mjs";
import {placeBeside} from "../catalog/models.mjs";

const read = name=>JSON.parse(readFileSync(new URL(name,import.meta.url),"utf8"));
const baseline = read("local-bundles-design.json");
const asset = read("../catalog/models/awaji-one.json");
const commands = ["c1","c2"].map(path=>({instance:"split",path,segment:"shape",t:0.5,offset:[0,0,2]}));
const source = compileDesign(baseline);
const edited = sculptDesignPoints(baseline,commands);
if (edited.status !== "applied") throw new Error("Reference edit failed: "+edited.reason);
const stored = compileDesign(JSON.parse(JSON.stringify(edited.document)));
const combined = compileDesign({...edited.document,scene:placeBeside(edited.document.scene,asset,edited.compiled.model)});
const summary = ({model,report})=>({
  physicalCords:model.strands.map(({id,color,points})=>({id,color,samples:points.length})),
  groups:report.localBundles.map(({id,members})=>({id,members:members.map(member=>member.cord)})),
  crossings:model.crossings.length,attachments:model.attachments?.map(({id,gap,status})=>({id,gap,status})),
  geometryStatus:report.geometryStatus,physicalStatus:report.physicalStatus
});
const unchanged = source.model.strands.filter(({id,points})=>
  JSON.stringify(points) === JSON.stringify(stored.model.strands.find(item=>item.id === id).points)).map(({id})=>id);
const proof = {node:process.version,before:summary(source),after:summary(stored),combined:summary(combined),unchanged};
const json = JSON.stringify(proof,null,2)+"\n";
if (process.argv.includes("--write")) {
  writeFileSync(new URL("../../evidence/local-bundle-measurements.json",import.meta.url),json);
}
if (process.argv.includes("--timings")) {
  let large = baseline;
  for (let i = 0; i < 3; i++) large = {...large,scene:placeBeside(large.scene,asset,compileDesign(large).model)};
  for (const design of [baseline,large]) {
    const elapsed = Array.from({length:12},()=>{
      const start = performance.now();
      const result = sculptDesignPoints(design,commands);
      if (result.status !== "applied") throw new Error("Benchmark edit failed: "+result.reason);
      return performance.now()-start;
    }).slice(2).sort((a,b)=>a-b);
    console.log(JSON.stringify({cords:design.scene.cords.length,sampleCount:compileDesign(design).model.strands
      .reduce((sum,cord)=>sum+cord.points.length,0),medianMs:(elapsed[4]+elapsed[5])/2,maxMs:elapsed.at(-1)}));
  }
} else if (!process.argv.includes("--write")) process.stdout.write(json);
