import {readFileSync,writeFileSync} from "node:fs";
import {distance} from "../awaji/geometry.mjs";
import {compileDesign} from "./design.mjs";
import {sculptDesignPoint} from "./design-sculpt.mjs";
import {transformPoint} from "./format.mjs";

const read = path=>JSON.parse(readFileSync(new URL(path,import.meta.url),"utf8"));
const placement = (scene,id)=>scene.instances.find(item=>item.id === id);
const part = (scene,instance)=>scene.parts.find(item=>item.id === instance.part);
const joins = ({scene})=>scene.parts.find(item=>item.id === "generated-joins")?.paths.map(({start,segments})=>
  [start,...segments.flatMap(({controls,to})=>[...controls,to])]).flat() ?? [];

function measure(source,command) {
  const document = read(source), before = compileDesign(document);
  const change = sculptDesignPoint(document,command);
  if (change.status !== "applied") return {source,command,status:change.status,reason:change.reason,
    documentOffered:false,physicalStatus:before.report.physicalStatus};
  const {scene} = change.document, instance = placement(scene,command.instance);
  const inserted = part(scene,instance).paths.find(({id})=>id === command.path).segments;
  const split = inserted.findIndex(({id})=>id === command.segment)+Number(change.bounds[0] > 0);
  const reached = transformPoint(inserted[split].to,instance);
  const after = compileDesign(JSON.parse(JSON.stringify(change.document)));
  const fromJoin = joins(before), toJoin = joins(after);
  return {source,command,status:change.status,bounds:change.bounds,targetError:distance(reached,change.to),
    joinControlDrift:fromJoin.length ? Math.max(...fromJoin.map((point,i)=>distance(point,toJoin[i]))) : null,
    before:summary(before),after:summary(after)};
}

function summary({model,report}) {
  return {lanes:model.strands.map(({id,color,closed})=>({id,color,closed})),
    crossingIds:model.crossings.map(({id})=>id),attachments:model.attachments?.map(({id,gap,status})=>({id,gap,status})) ?? [],
    passages:report.passages.map(({id,status})=>({id,status})), geometryStatus:report.geometryStatus,
    physicalStatus:report.physicalStatus};
}

const spatial = {instance:"far",path:"curve",segment:"s1",t:0.5,offset:[0,0,1]};
const crossing = {instance:"flat",path:"under",segment:"span",t:0.25,offset:[0,0,2]};
const loop = {instance:"ring",path:"rim",segment:"s1",t:0.5,offset:[8,0,0]};
const aperture = "../../tests/fixtures/guarded-aperture.json";
const trials = {
  spatial:measure("spatial-design.json",spatial),
  bendLimit:measure("spatial-design.json",{...spatial,offset:[0,0,4]}),
  crossing:measure("spatial-crossing.json",crossing),
  lockedCrossing:measure("spatial-crossing.json",{...crossing,t:0.5}),
  loop:measure(aperture,loop),
  oversizedLoop:measure(aperture,{...loop,offset:[25,0,0]}),
  closedBundle:measure("../../tests/fixtures/seam-and-crossing.json",
    {instance:"frame",path:"rim",segment:"b",t:0.5,offset:[0,0,2]})
};

const baseline = read("spatial-design.json");
let current = baseline;
const repeatedPoint = [0.1,0.2,0.3].map(total=>{
  const baked = sculptDesignPoint(current,{...spatial,offset:[0,0,0.1]});
  const replayed = sculptDesignPoint(baseline,{...spatial,offset:[0,0,total]});
  if (baked.document) current = baked.document;
  const report = ({status,reason,from})=>({status,reason,from});
  return {total,baked:report(baked),replayed:report(replayed),
    anchorDrift:baked.from && replayed.from ? distance(baked.from,replayed.from) : null};
});
const result = JSON.stringify({node:process.version,trials,repeatedPoint},null,2)+"\n";
if (process.argv[2] === "--write") writeFileSync(new URL("../../evidence/design-sculpt-measurements.json",import.meta.url),result);
else process.stdout.write(result);
