import {readFileSync, writeFileSync} from "node:fs";
import {compileDesign} from "./design.mjs";
import {guardDesignEdit} from "./design-edit.mjs";
import {detourTranslation} from "./design-detour.mjs";

const read = path => JSON.parse(readFileSync(path,"utf8").replace(/^\uFEFF/,""));
const document = path => read(new URL(path,import.meta.url));
const summary = ({fraction,blocked,trigger,trials,motionMode,compiled}) => ({
  fraction,blocked,trigger,trials,motionMode,crossings:compiled.report.crossingWitnesses,passages:compiled.report.passages,
  attachmentGaps:compiled.model.attachments?.map(({id,gap,status})=>({id,gap,status})) ?? [],
  minBetween:compiled.report.minBetween,chordBounds:compiled.report.chordBounds,physicalStatus:compiled.report.physicalStatus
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
    [id,[8,16,32].map(steps=>({steps,...summary(guardDesignEdit(initial,target,{steps,continuous:false}))}))]));
  const swept = document("swept-design.json"), sweptTarget = structuredClone(swept);
  sweptTarget.scene.instances[0].translation = [16,0,0];
  const options = {instance:"moving",target:[16,0,0],axis:[0,0,1],maxOffset:1};
  const twoObstacles = structuredClone(swept);
  twoObstacles.scene.instances.push({...swept.scene.instances[1],id:"upper",translation:[0.45,0,0.4]});
  twoObstacles.scene.cords.push({...swept.scene.cords[1],id:"upper",route:[{instance:"upper",path:"span"}]});
  const summarizeDetour = ({status,path,direct,attempts}) => ({status,path,direct:summary(direct),attempts});
  const sweptCases = {
    sampled:summary(guardDesignEdit(swept,sweptTarget,{continuous:false})),
    continuous:summary(guardDesignEdit(swept,sweptTarget)),
    detour:summarizeDetour(detourTranslation(swept,options)),
    bounded:summarizeDetour(detourTranslation(swept,{...options,maxOffset:0.12})),
    twoObstacles:summarizeDetour(detourTranslation(twoObstacles,options))
  };
  const autoJoin = document("../../tests/fixtures/swept-join.json");
  const joinTarget = structuredClone(autoJoin);
  joinTarget.scene.instances[0].translation[0] = 9;
  joinTarget.scene.instances[1].translation[0] = 17;
  const fixedJoin = structuredClone(autoJoin), fixedJoinTarget = structuredClone(joinTarget);
  fixedJoin.joins[0].handle = fixedJoinTarget.joins[0].handle = 2;
  const connectorCases = {
    sampled:summary(guardDesignEdit(autoJoin,joinTarget,{continuous:false})),
    derived:summary(guardDesignEdit(autoJoin,joinTarget)),
    authored:summary(guardDesignEdit(fixedJoin,fixedJoinTarget))
  };
  const curve = document("../../tests/fixtures/swept-curve.json"), acrossCurve = structuredClone(curve);
  acrossCurve.scene.instances[1].translation[2] = 2;
  const spatialCases = [8,16,32,64].map(subdivisions=>({subdivisions,
    sampled:summary(guardDesignEdit(curve,acrossCurve,{subdivisions,continuous:false})),
    bounded:summary(guardDesignEdit(curve,acrossCurve,{subdivisions}))
  }));
  const output = JSON.stringify({node:process.version,staticEndpoints,results,sweptCases,connectorCases,spatialCases},null,2)+"\n";
  writeFileSync(new URL("../../evidence/design-edit-measurements.json",import.meta.url),output);
  console.log(JSON.stringify(Object.fromEntries(Object.entries(results).map(([id,rows])=>
    [id,rows.map(({fraction,blocked})=>[fraction,blocked.reason])]))));
}
