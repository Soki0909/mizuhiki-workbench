import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {measureGeometry, tubeMesh} from "../experiments/awaji/geometry.mjs";
import {buildModel, inspectModel, readModel, recolor, serialize} from "../experiments/awaji/model.mjs";
import {camera, projectDepth} from "../experiments/awaji/renderer.mjs";

const trace = JSON.parse(readFileSync(new URL("../experiments/awaji/trace.json",import.meta.url),"utf8").replace(/^\uFEFF/,""));
const single = buildModel(trace,{count:1});
const bundle = buildModel(trace);

test("source diagram: eight signed crossing pairs in traversal order",()=>{
  const visits = single.crossings.flatMap(({group,over,under})=>[[over.index,group+"+"],[under.index,group+"-"]]);
  assert.deepEqual(visits.sort((a,b)=>a[0]-b[0]).map(([,sign])=>sign),trace.visits);
  assert.equal(inspectModel(single).crossings,8);
});

test("bundle: every crossing has four lane combinations, including two mutual crossings",()=>{
  assert.equal(inspectModel(bundle).crossings,32);
  for (let group = 1; group <= 8; group++) {
    assert.deepEqual(bundle.crossings.filter(hit=>hit.group === group)
      .map(({over,under})=>over.strand+under.strand).sort(),["M1M1","M1M2","M2M1","M2M2"]);
  }
});

test("bad IDs, path gaps, absent or duplicated crossings and inverted depth fail",()=>{
  for (const [mutate,message] of [
    [m=>{m.strands[1].id="M1";},/strand or bundle ID/],
    [m=>{m.strands[0].points.splice(50,40);},/path step/],
    [m=>{m.strands[0].points.splice(5,0,m.strands[0].points[4]);},/path step/],
    [m=>{m.crossings[0].over.strand="missing";},/crossing reference/],
    [m=>{m.crossings.pop();},/count differs/],
    [m=>{m.crossings[1]=m.crossings[0];},/duplicated/],
    [m=>{const hit=m.crossings[0]; [hit.over,hit.under]=[hit.under,hit.over];},/depth contradicts/],
  ]) {
    const bad = structuredClone(bundle);
    mutate(bad);
    assert.throws(()=>inspectModel(bad),message);
  }
});

test("reference traversal and lane-offset checks reject incompatible inputs",()=>{
  const bad = structuredClone(trace);
  bad.visits[0] = "2+";
  assert.throws(()=>buildModel(bad),/Reference traversal changed/);
  assert.throws(()=>buildModel(trace,{spacing:8}),/unexpected crossing/);
});

test("crossing depth alone misses bundle collision; flatter layers fail depth",()=>{
  const thick = buildModel(trace,{radius:1.8});
  assert.equal(inspectModel(thick).crossings,32);
  assert.ok(measureGeometry(thick.strands).minBetween < 0);
  assert.throws(()=>inspectModel(buildModel(trace,{height:0.5})),/depth contradicts/);
  assert.throws(()=>inspectModel(buildModel(trace,{height:Number.EPSILON})),/depth contradicts/);
});

test("nonlocal layer and lane clearances positive across sampling resolutions",()=>{
  for (const steps of [8,16,24]) {
    const one = buildModel(trace,{count:1,steps});
    const two = buildModel(trace,{steps});
    assert.equal(inspectModel(one).crossings,8);
    assert.equal(inspectModel(two).crossings,32);
    assert.ok(measureGeometry(one.strands).minSelf > 0);
    const {minSelf,minBetween} = measureGeometry(two.strands);
    assert.ok(minSelf > 0 && minBetween > 0);
  }
});

test("recolor changes one whole strand binding and persists without geometry changes",()=>{
  const changed = recolor(bundle,"M1","#187756");
  assert.equal(changed.strands[0].color,"#187756");
  assert.equal(changed.strands[0].points,bundle.strands[0].points);
  assert.equal(changed.strands[1],bundle.strands[1]);
  assert.equal(changed.crossings,bundle.crossings);
  assert.deepEqual(readModel(serialize(changed)),changed);
  assert.throws(()=>recolor(bundle,"M3","#187756"),/Invalid color or strand/);
});

test("generated mesh fills every path interval and both end caps",()=>{
  for (const {points,radius} of bundle.strands) {
    const sides = 16;
    const mesh = tubeMesh(points,radius,sides);
    assert.equal(mesh.length,points.length*sides*36);
    assert.ok(mesh.every(Number.isFinite));
  }
});

test("camera closes 360 degrees and reverses which surface is closer to the eye",()=>{
  assert.deepEqual(camera(-180,0),camera(180,0));
  assert.ok(projectDepth([0,0,3],0,0)>projectDepth([0,0,-3],0,0));
  assert.ok(projectDepth([0,0,3],180,0)<projectDepth([0,0,-3],180,0));
  assert.ok(Math.abs(projectDepth([1,0,0],90,0)-1)<1e-10);
});
