import {mkdirSync,readFileSync,writeFileSync} from "node:fs";
import {compileScene} from "./format.mjs";
import {makeAssembly,makeMorningGlory,makeOriginal} from "./examples.mjs";
import {measureBends,measureGeometry} from "../awaji/geometry.mjs";
import {modelBounds} from "../awaji/renderer.mjs";

const read = file=>JSON.parse(readFileSync(file,"utf8").replace(/^\uFEFF/,""));
const encode = value=>JSON.stringify(value,null,2)+"\n";
const report = (scene,subdivisions=16)=>{
  const {strands,crossings} = compileScene(scene,{subdivisions});
  const {minSelf,minBetween,selfWitness,betweenWitness} = measureGeometry(strands);
  const bends = measureBends(strands);
  return {
    subdivisions,units:scene.units,parts:scene.parts.length,instances:scene.instances.length,
    strands:strands.length,closed:strands.filter(s=>s.closed).length,
    points:strands.reduce((total,strand)=>total+strand.points.length,0),
    extents:modelBounds({strands}).halfExtents.map(value=>2*value),
    declaredCrossings:crossings.length,
    minDeclaredGap:crossings.length ? Math.min(...crossings.map(c=>c.gap)) : null,
    minSelf:Number.isFinite(minSelf) ? minSelf : null,minBetween,selfWitness,betweenWitness,
    bends:bends.map(item=>({...item,maxRatio:Number.isFinite(item.maxRatio)?item.maxRatio:"unbounded"}))
  };
};
if (process.argv[2] === "--check") {
  if (process.argv.length !== 4) throw new Error("Usage: node experiments/scene/reproduce.mjs --check path/to/scene.json");
  console.log(encode(report(read(process.argv[3]))).trimEnd());
} else {
  const trace = read(new URL("../awaji/trace.json",import.meta.url));
  const examples = {
    "morning-glory":makeMorningGlory(),
    "original-knot":makeOriginal(),
    "awaji-and-original":makeAssembly(trace),
    "awaji-and-original-swapped":makeAssembly(trace,{swapped:true,color:"#18684f"})
  };
  const results = {node:process.version,cases:Object.fromEntries(Object.entries(examples).map(([id,example])=>[id,report(example)])),
    morningGlorySampling:[8,32].map(steps=>report(examples["morning-glory"],steps))};
  if (process.argv.includes("--write")) {
    const target = new URL("../../evidence/scenes/",import.meta.url);
    mkdirSync(target,{recursive:true});
    for (const [id,example] of Object.entries(examples)) writeFileSync(new URL(id+".json",target),encode(example));
    writeFileSync(new URL("../scene-measurements.json",target),encode(results));
  }
  for (const [id,{strands,declaredCrossings,minSelf,minBetween,bends}] of Object.entries(results.cases)) {
    console.log(JSON.stringify({id,strands,declaredCrossings,minSelf,minBetween,maxBend:Math.max(...bends.map(b=>b.maxRatio))}));
  }
}
