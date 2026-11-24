import {readFileSync, writeFileSync} from "node:fs";
import {buildModel, compareLandmarks, inspectModel} from "./model.mjs";
import {measureBends, measureGeometry, projectedCrossings, sampleTrace} from "./geometry.mjs";

const load = name => JSON.parse(readFileSync(new URL("./"+name+".json",import.meta.url),"utf8").replace(/^\uFEFF/,""));
const [awaji, photo, eight, ume] = ["trace","trace-awaji-photo","trace-eight","rejected-ume-observation"].map(load);

function run(trace,options = {}) {
  const result = {template:trace.id,options};
  try {
    const model = buildModel(trace,options);
    const metrics = measureGeometry(model.strands);
    const bends = measureBends(model.strands);
    Object.assign(result,metrics,{bends},inspectModel(model));
  } catch (error) {
    result.error = error.message;
  }
  return result;
}

const references = [awaji,photo,eight].map(trace=>{
  const {comparisons} = compareLandmarks(trace);
  return {template:trace.id,source:trace.source,panel:trace.panel,visits:trace.visits,
    toleranceSourcePixels:trace.landmarkTolerance,landmarks:comparisons,
    maxErrorSourcePixels:Math.max(...comparisons.map(item=>item.error))};
});
const cases = [
  ...[awaji,photo,eight].flatMap(trace=>[8,16,24].map(steps=>run(trace,{steps}))),
  ...[1.45,1.6,1.8,2,2.15,2.3,2.5,2.7,3.1].map(height=>run(awaji,{height})),
  ...[0.6,0.7,0.85].map(radius=>run(eight,{radius})),
  run(eight,{radius:0.85,height:6}),
  run(eight,{count:2}),
];
const highResolution = [16,32,64,96,128].flatMap(steps=>
  [awaji.height,awaji.legacyHeight].map(height=>{
    const model = buildModel(awaji,{steps,height});
    return {steps,height,bends:measureBends(model.strands),...inspectModel(model)};
  }));
const neighborhoodSensitivity = [1,2,3].map(selfSkipDiameters=>{
  const {minSelf,selfWitness} = measureGeometry(buildModel(awaji).strands,{selfSkipDiameters});
  return {selfSkipDiameters,minSelf,selfWitness};
});
const umeHits = projectedCrossings([sampleTrace(ume.points,16,{origin:[0,0]})]);
const rejected = {source:ume.source,status:ume.status,projectedCount:umeHits.length,
  centralCluster:umeHits.filter(({xy:[x,y]})=>x>=1508 && x<=1522 && -y>=160 && -y<=175)
    .map(({xy:[x,y],i,j})=>({sourcePixel:[x,-y],pointIntervals:[Math.floor(i/16),Math.floor(j/16)]}))};
const report = JSON.stringify({node:process.version,references,cases,highResolution,neighborhoodSensitivity,rejected},null,2)+"\n";
if (process.argv.includes("--write")) writeFileSync(new URL("../../evidence/research-measurements.json",import.meta.url),report);
console.log(report.trimEnd());
