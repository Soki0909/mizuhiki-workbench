import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {makeAssembly,makeMorningGlory,makeOriginal,migrateAwaji} from "../experiments/scene/examples.mjs";
import {axisRotation,compileScene,recolorScene,transformPoint} from "../experiments/scene/format.mjs";
import {distance,measureBends,measureGeometry,tubeMesh} from "../experiments/awaji/geometry.mjs";
import {buildModel} from "../experiments/awaji/model.mjs";

const trace = JSON.parse(readFileSync(new URL("../experiments/awaji/trace.json",import.meta.url),"utf8").replace(/^\uFEFF/,""));
const near = (a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+" differs from "+b);
const item = (id,part="path")=>({id,part,translation:[0,0,0],rotation:[0,0,0,1],scale:1});
const line = (id,start,to)=>({id,start,segments:[{id:"s",kind:"line",to}]});
const route = (instance,path="p",reverse=false)=>({instance,path,reverse});
const cord = (id,route,closed=false)=>({id,route,radius:0.25,color:"#845b7f",closed});
const design = (paths,instances,cords,crossings=[])=>({format:"mizuhiki-scene",version:1,units:"design",
  parts:[{id:"path",paths,crossings:[]}],instances,cords,crossings});

test("legacy Awaji migration preserves all 609 points and eight analytic crossing anchors",()=>{
  const part = migrateAwaji(trace);
  const instance = item("awaji","awaji");
  const example = {format:"mizuhiki-scene",version:1,units:"design",parts:[part],instances:[instance],
    cords:[cord("one",[route("awaji","weave")])],crossings:[]};
  const result = compileScene(example);
  const before = buildModel(trace,{count:1});
  for (let i = 0; i < before.strands[0].points.length; i++) {
    near(distance(result.strands[0].points[i],before.strands[0].points[i]),0);
  }
  assert.equal(result.crossings.length,8);
  assert.ok(result.crossings.every(hit=>hit.over.cord==="one" && hit.under.cord==="one"));
  for (const hit of result.crossings) near(hit.depth,4.6);
});

test("one reusable definition supports multiple placements and reversed routes without a splice gap",()=>{
  const segments = [line("p",[0,0,0],[0,0,8])];
  const left = item("left"), right = {...item("right"),translation:[0,0,16],rotation:axisRotation([1,0,0],Math.PI)};
  const doc = design(segments,[left,right],[cord("same",[route("left"),route("right","p",true)])]);
  const [strand] = compileScene(doc).strands;
  assert.equal(strand.points.length,3);
  near(distance(strand.points[1],[0,0,8]),0);
  near(distance(strand.points[2],[0,0,16]),0);
  assert.ok(tubeMesh(strand.points,strand.radius).every(Number.isFinite));
  const gap = structuredClone(doc);
  gap.instances[1].translation[2] += 1;
  assert.throws(()=>compileScene(gap),/Disconnected route/);
});

test("crossing between separate placements can have a vertical projection plane and independent strand IDs",()=>{
  const records = [cord("front",[route("first","a")]),cord("back",[route("second","b")])];
  const crossing = {id:"cross",axis:[1,0,0],over:{instance:"first",path:"a",segment:"s",t:0.5},
    under:{instance:"second",path:"b",segment:"s",t:0.5}};
  const doc = design([line("a",[0,-5,0],[0,5,0])],
    [{...item("first"),translation:[3,0,0]},item("second","vertical")],records,[crossing]);
  doc.parts.push({id:"vertical",paths:[line("b",[0,0,-5],[0,0,5])],crossings:[]});
  const [hit] = compileScene(doc).crossings;
  assert.deepEqual([hit.over.cord,hit.under.cord],["front","back"]);
  near(hit.gap,2.5);
  const swapped = structuredClone(doc);
  swapped.crossings[0].axis = [-1,0,0];
  assert.throws(()=>compileScene(swapped),/Crossing alignment or order/);
  const slid = structuredClone(doc);
  slid.crossings[0].over.t = 0.8;
  assert.throws(()=>compileScene(slid),/Crossing alignment or order/);
  const tangent = structuredClone(doc);
  tangent.parts[1].paths[0] = line("b",[0,-5,0],[0,5,0]);
  assert.throws(()=>compileScene(tangent),/not transverse/);
});

test("composition swaps modules, retains 11 crossings and recolors the entire continuous cord",()=>{
  const left = makeAssembly(trace), right = makeAssembly(trace,{swapped:true});
  assert.equal(left.instances[0].part,"awaji");
  assert.equal(right.instances[0].part,"original");
  for (const scene of [left,right]) {
    assert.equal(scene.cords[0].route.length,3);
    const {strands,crossings} = compileScene(scene);
    assert.equal(strands.length,1);
    assert.equal(crossings.length,11);
    assert.ok(crossings.every(item=>item.over.cord==="continuous" && item.gap>0));
    assert.ok(measureGeometry(strands).minSelf>0.28);
    const recolored = compileScene(recolorScene(scene,"continuous","#177c60"));
    assert.equal(recolored.strands[0].color,"#177c60");
    assert.deepEqual(recolored.strands[0].points,strands[0].points);
    assert.deepEqual(recolored.crossings,crossings);
    assert.deepEqual(compileScene(JSON.parse(JSON.stringify(scene))),{strands,crossings});
  }
});

test("original Bézier-based knot holds three rotated local crossings across sampling densities",()=>{
  const doc = makeOriginal();
  const coarse = compileScene(doc,{subdivisions:8}), fine = compileScene(doc,{subdivisions:32});
  assert.equal(coarse.crossings.length,3);
  assert.deepEqual(coarse.crossings,fine.crossings);
  assert.ok(Math.abs(coarse.crossings[0].axis[1])>0.3);
  assert.ok(fine.strands[0].points.length>coarse.strands[0].points.length);
  const placed = doc.instances[0];
  near(distance(coarse.crossings[0].over.point,transformPoint([0,0,3],placed)),0);
});

test("closed tube uses a welded ring seam, supports vertical tangents, and adds no end caps",()=>{
  const path = [[0,0,4],[0,1,0],[1,0,-4],[0,-1,0],[0,0,4]];
  const mesh = tubeMesh(path,0.1,8,{closed:true});
  assert.equal(mesh.length,4*8*36);
  assert.ok(mesh.every(Number.isFinite));
  assert.deepEqual(mesh.slice(0,6),mesh.slice(3*8*36+12,3*8*36+18));
  const vertical = tubeMesh([[0,0,0],[0,0,1],[0,0,2]],0.5);
  assert.ok(vertical.every(Number.isFinite));
});

test("morning glory uses the same compiled format, 13 color IDs and a flared silhouette in depth",()=>{
  const scene = makeMorningGlory();
  const model = compileScene(scene,{subdivisions:8});
  assert.equal(model.strands.length,13);
  assert.equal(model.strands.filter(strand=>strand.closed).length,10);
  const byId = id=>model.strands.find(strand=>strand.id===id).points;
  assert.ok(Math.max(...byId("rim").map(([x,y])=>Math.hypot(x,y))) >
    4*Math.max(...byId("collar").map(([x,y])=>Math.hypot(x,y))));
  const petal = byId("petal-1").map(p=>p[2]);
  near(Math.max(...petal)-Math.min(...petal),28);
  const gaps = measureGeometry(model.strands);
  assert.ok(gaps.minSelf>0 && gaps.minBetween>0.3);
  assert.ok(measureBends(model.strands).every(item=>item.maxRatio<1));
  const recolored = recolorScene(scene,"rim","#204e9a");
  assert.deepEqual(recolored.cords.filter(c=>c.id!=="rim"),scene.cords.filter(c=>c.id!=="rim"));
});

test("malformed references, duplicate ownership, unassigned paths and false loop seams are rejected",()=>{
  const base = makeOriginal();
  for (const [mutate,error] of [
    [d=>{d.version=2;},/Unsupported scene/],
    [d=>{d.instances[0].rotation=[0,0,0,2];},/Invalid placement/],
    [d=>{d.cords[0].route[0].path="missing";},/Unknown instance\/path/],
    [d=>{d.cords[0].route.push(d.cords[0].route[0]);},/already has a cord/],
    [d=>{d.parts[0].paths.push(line("orphan",[0,0,0],[1,0,0]));},/Unassigned path/],
    [d=>{d.cords[0].closed=true;},/Open\/closed endpoints disagree/],
    [d=>{d.parts[0].crossings[0].over.segment="missing";},/Invalid crossing segment/],
    [d=>{d.parts[0].crossings[0].under.t=1.1;},/Invalid crossing segment/],
  ]) {
    const invalid = structuredClone(base);
    mutate(invalid);
    assert.throws(()=>compileScene(invalid),error);
  }
});
