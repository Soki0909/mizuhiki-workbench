import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {closestSegments, distance, measureBends, measureGeometry} from "../experiments/awaji/geometry.mjs";
import {buildModel, compareLandmarks, inspectModel, recolor, restoreModel, serialize} from "../experiments/awaji/model.mjs";
import {modelBounds, projectPoint, viewFrame} from "../experiments/awaji/renderer.mjs";

const load = name => JSON.parse(readFileSync(new URL("../experiments/awaji/"+name+".json",import.meta.url),"utf8").replace(/^\uFEFF/,""));
const [diagram,photo,eight] = ["trace","trace-awaji-photo","trace-eight"].map(load);
const close = (a,b,tolerance=1e-7) => assert.ok(Math.abs(a-b)<tolerance,a+" vs "+b);

test("two Awaji sources have the same signed order and separately checked landmarks",()=>{
  const signed = ({crossings})=>crossings
    .flatMap(({group,over,under})=>[[over.index,group+"+"],[under.index,group+"-"]])
    .sort((a,b)=>a[0]-b[0]).map(([,v])=>v);
  assert.deepEqual(signed(buildModel(diagram,{count:1})),signed(buildModel(photo)));
  for (const fixture of [diagram,photo,eight]) {
    assert.equal(compareLandmarks(fixture).comparisons.length,fixture.visits.length/2);
  }
  const misregistered = structuredClone(photo);
  misregistered.landmarks[0][1] += 30;
  assert.throws(()=>buildModel(misregistered),/Reference landmark missed: 1/);
});

test("figure-eight works as a single strand; thicker and parallel proposals fail different checks",()=>{
  for (const steps of [8,16,24]) {
    const single = buildModel(eight,{steps});
    assert.equal(inspectModel(single).crossings,4);
    assert.ok(measureGeometry(single.strands).minSelf > 0.1);
  }
  const thick = buildModel(eight,{radius:0.85,height:6});
  assert.equal(inspectModel(thick).crossings,4);
  const {selfWitness,minSelf} = measureGeometry(thick.strands);
  assert.ok(minSelf < -0.3);
  assert.deepEqual(selfWitness.strands,["M1","M1"]);
  close(distance(...selfWitness.points)-1.7,minSelf);
  assert.throws(()=>buildModel(eight,{count:2}),/Missing lane crossing/);
});

test("minimum segment distance agrees with analytic skew, endpoint, parallel and near-parallel cases",()=>{
  const cases = [
    {ends:[[-1,0,0],[1,0,0],[0,-1,3],[0,1,3]],gap:3, parameters:[0.5,0.5]},
    {ends:[[0,0,0],[1,0,0],[2,1,0],[2,2,0]],gap:Math.SQRT2,parameters:[1,0]},
    {ends:[[0,0,0],[1,0,0],[0.2,4,0],[0.8,4,0]],gap:4},
    {ends:[[-1,0,0],[1,0,0],[-1,-1e-8,2],[1,1e-8,2]],gap:2,parameters:[0.5,0.5]},
    {ends:[[0.25,0,3],[0.25,0,3],[0,0,0],[1,0,0]],gap:3,parameters:[0,0.25]},
  ];
  for (const {ends,gap,parameters} of cases) {
    const {distance:actual,s,t} = closestSegments(...ends);
    close(actual,gap);
    close(closestSegments(ends[2],ends[3],ends[0],ends[1]).distance,gap);
    if (parameters) {
      close(s,parameters[0]);
      close(t,parameters[1]);
    }
    const moved = ends.map(([x,y,z])=>[3*y+5,-3*x-7,3*z+9]);
    close(closestSegments(...moved).distance,3*gap);
  }
});

test("curvature estimator distinguishes a known circle, straight line and exact reversal",()=>{
  const strand = (points,radius=1)=>({id:"M1",radius,points});
  const runs = measureBends([
    strand([[-2,0,0],[0,2,0],[2,0,0]]),
    strand([[0,0,0],[1,0,0],[2,0,0]]),
    strand([[0,0,0],[1,0,0],[0,0,0]]),
  ]);
  close(runs[0].maxRatio,0.5);
  assert.equal(runs[1].maxRatio,0);
  assert.equal(runs[2].maxRatio,Infinity);
});

test("revised Awaji depth passes the fine bend check and keeps inter-strand separation",()=>{
  const old = buildModel(diagram,{height:diagram.legacyHeight,steps:96});
  const next = buildModel(diagram,{steps:96});
  assert.ok(Math.max(...measureBends(old.strands).map(b=>b.maxRatio)) > 1);
  assert.ok(Math.max(...measureBends(next.strands).map(b=>b.maxRatio)) < 0.9);
  const ordinary = buildModel(diagram);
  assert.equal(inspectModel(ordinary).crossings,32);
  assert.ok(measureGeometry(ordinary.strands).minBetween > 0.65);
});

test("revised, older and alternative saved geometry restore, while a shifted geometry does not",()=>{
  for (const [input,legacy] of [
    [buildModel(diagram),false],
    [buildModel(diagram,{height:diagram.legacyHeight}),true],
    [buildModel(photo),false],
    [buildModel(eight),false],
  ]) {
    const palette = recolor(input,"M1","#187756");
    const reversedKeys = Object.fromEntries(Object.entries(palette).reverse());
    assert.deepEqual(restoreModel(serialize(reversedKeys),[diagram,photo,eight]),{model:palette,legacy});
  }
  const shifted = buildModel(diagram);
  shifted.strands.forEach(strand=>strand.points.forEach(point=>{ point[0] += 1; }));
  assert.equal(inspectModel(shifted).crossings,32);
  assert.throws(()=>restoreModel(serialize(shifted),[diagram]),/このデモから保存/);
});

test("zoom-one frame contains every sampled center plus tube radius in varied orientations and aspect ratios",()=>{
  for (const trace of [diagram,photo,eight]) {
    const model = buildModel(trace);
    const bounds = modelBounds(model);
    for (const [width,height] of [[782,478],[342,228],[200,500]]) {
      for (const angles of [[0,0],[-180,0],[90,90],[60,40],[-50,-75]]) {
        const frame = viewFrame(bounds,width,height,1,angles);
        for (const {points,radius} of model.strands) {
          for (const point of points) {
            const [x,y] = projectPoint(point,angles,frame);
            assert.ok(Math.abs(x-0.5)+radius/(2*frame.halfWidth)<0.5);
            assert.ok(Math.abs(y-0.5)+radius/(2*frame.halfHeight)<0.5);
          }
        }
      }
    }
  }
});
