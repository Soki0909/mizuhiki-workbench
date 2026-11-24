import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {buildModel,inspectModel} from "../experiments/awaji/model.mjs";
import {measureGeometry} from "../experiments/awaji/geometry.mjs";
import {compileObservation} from "../experiments/catalog/observations.mjs";
import {makeAttachmentTrial,makeOverhand,placeBeside,placeKnot} from "../experiments/catalog/models.mjs";
import {crossingSignature} from "../experiments/catalog/signature.mjs";
import {axisRotation,compileScene,recolorScene} from "../experiments/scene/format.mjs";

const read = path=>JSON.parse(readFileSync(new URL("../experiments/"+path,import.meta.url),"utf8").replace(/^\uFEFF/,""));
const observation = id=>read("catalog/traces/"+id+".json");
const asset = id=>read("catalog/models/"+id+".json");

test("catalog models and scope counts agree with all entries and source links",async()=>{
  const db = read("catalog/catalog.json");
  const ids = new Set(db.entries.map(entry=>entry.id));
  assert.equal(ids.size,db.entries.length);
  for (const entry of db.entries) {
    assert.ok(entry.sources.every(id=>Object.hasOwn(db.sources,id)));
    assert.ok(entry.sources.every(id=>new URL(db.sources[id].url).protocol==="https:"));
    if (entry.crossings===undefined) {
      await assert.rejects(readFile(new URL("../experiments/catalog/models/"+entry.id+".json",import.meta.url)),{code:"ENOENT"});
      continue;
    }
    const {strands,crossings} = compileScene(asset(entry.id));
    assert.equal(strands.length,entry.cords);
    assert.equal(crossings.length,entry.crossings);
  }
});

test("landmarks and signed source traversal compile independently across drawing densities",()=>{
  for (const [id,count,mutual] of [["awaji-two-tsuda",8,6],["hugging-awaji",8,6],["reverse-awaji-tora",8,0],["koma-front",6,6]]) {
    const source = observation(id);
    for (const steps of [8,16,24]) {
      const {scene,landmarks} = compileObservation(source,{steps});
      const knots = compileScene(scene).crossings;
      assert.equal(knots.length,count);
      assert.equal(knots.filter(hit=>hit.over.cord!==hit.under.cord).length,mutual);
      assert.ok(landmarks.every(mark=>mark.errorPixels<source.tolerancePixels));
    }
    assert.deepEqual(compileObservation(source).scene,asset(id));
  }
});

test("incorrect crossing positions, traversal and over-under assignments are rejected",()=>{
  const source = observation("awaji-two-tsuda");
  const badPoint = structuredClone(source);
  badPoint.crossings[0].xy[0]+=35;
  assert.throws(()=>compileObservation(badPoint),/Unresolved source landmark/);
  const badOrder = structuredClone(source);
  badOrder.strands[0].visits.reverse();
  assert.throws(()=>compileObservation(badOrder),/traversal order mismatch/);
  const badSign = structuredClone(source);
  badSign.strands[0].visits[0]="c1-";
  assert.throws(()=>compileObservation(badSign),/Conflicting source crossing signs/);
});

test("the computed overhand schematic has three crossings on one open cord",()=>{
  for (const steps of [96,144,192]) {
    const scene = makeOverhand({steps});
    const {strands,crossings} = compileScene(scene);
    assert.equal(strands.length,1);
    assert.equal(strands[0].closed,false);
    assert.equal(crossings.length,3);
    assert.ok(crossings.every(hit=>hit.depth>9.9 && hit.over.cord===hit.under.cord));
    const visits = scene.parts[0].crossings.flatMap(({id,over,under})=>[
      [+over.segment.slice(1)+over.t,id+"+"],[+under.segment.slice(1)+under.t,id+"-"]
    ]).sort((a,b)=>a[0]-b[0]).map(([,v])=>v);
    assert.deepEqual(visits,["c1+","c2-","c3+","c1-","c2+","c3-"]);
  }
});

test("adjusted narrow figure-eight pair survives more than one resolution while wide and colliding cases fail",()=>{
  const trace = read("awaji/trace-eight.json");
  for (const steps of [8,16,24,32]) {
    const model = buildModel(trace,{count:2,spacing:0.65,radius:0.24,steps});
    assert.equal(inspectModel(model).crossings,16);
    const gaps = measureGeometry(model.strands);
    assert.ok(gaps.minSelf>0.2 && gaps.minBetween>0.16);
  }
  const collision = buildModel(trace,{count:2,spacing:1,radius:0.37});
  assert.equal(inspectModel(collision).crossings,16);
  assert.ok(measureGeometry(collision.strands).minSelf<0);
  assert.throws(()=>buildModel(trace,{count:2,spacing:3.4,radius:0.45}),/Missing lane crossing/);
});

test("attachment anchors distinguish intended contact from shifts and central overlap",()=>{
  const expected = ["too-close","within-range","within-range","too-far"];
  for (const [index,spacing] of [1.5,2,2.2,2.3].entries()) {
    const design = makeAttachmentTrial(spacing);
    const reloaded = JSON.parse(JSON.stringify(design));
    const [hit] = compileScene(reloaded).attachments;
    assert.equal(hit.status,expected[index]);
    assert.ok(Math.abs(hit.gap-(spacing-2))<1e-9);
  }
  const malformed = makeAttachmentTrial();
  malformed.attachments[0].gap = [1,0];
  assert.throws(()=>compileScene(malformed),/Invalid attachment/);
  malformed.attachments[0].gap = [0,1];
  malformed.attachments[0].b.segment = "missing";
  assert.throws(()=>compileScene(malformed),/Invalid crossing segment/);
});

test("catalog part can be reused as another instance and keep independent colors and local crossings",()=>{
  const original = asset("koma-front");
  const first = compileScene(original);
  const pair = placeBeside(original,original,first);
  const extra = pair.instances[1].id;
  assert.equal(pair.parts.length,1);
  assert.equal(new Set(pair.cords.map(item=>item.id)).size,4);
  const revised = recolorScene(pair,extra+".left-arc","#327353");
  const compiled = compileScene(revised);
  assert.equal(compiled.crossings.length,12);
  assert.ok(measureGeometry(compiled.strands).minBetween>0);
  assert.equal(compiled.strands[2].color,"#327353");
  assert.equal(compiled.strands[0].color,first.strands[0].color);
  const triple = placeKnot(revised,asset("reverse-awaji-tora"),{
    id:"mounted",translation:[0,200,50],rotation:axisRotation([0,1,0],Math.PI/2)
  });
  const redirected = compileScene(triple).crossings.filter(item=>item.id.startsWith("mounted/"));
  assert.equal(redirected.length,8);
  assert.ok(redirected.every(item=>Math.abs(item.axis[0]-1)<1e-8));
  assert.throws(()=>placeBeside({...original,units:"mm"},original,first),/same units/);
});

test("signed visits match independent Awaji drawings yet distinguish equal-count diagrams",()=>{
  const tsuda = asset("awaji-one"), photo = asset("awaji-photo");
  assert.equal(crossingSignature(tsuda),crossingSignature(photo));
  assert.notEqual(crossingSignature(tsuda),crossingSignature(asset("reverse-awaji-tora")));
  assert.notEqual(crossingSignature(tsuda),crossingSignature(asset("awaji-two-tsuda")));
  const turned = structuredClone(asset("awaji-two-tsuda"));
  const before = crossingSignature(turned);
  const [part] = turned.parts;
  const [path] = part.paths;
  const [a,b] = part.crossings;
  [a.id,b.id] = [b.id,a.id];
  part.paths.reverse();
  turned.cords.reverse();
  const end = path.segments.at(-1).to;
  const starts = [path.start,...path.segments.slice(0,-1).map(span=>span.to)];
  path.segments = path.segments.map((span,i)=>({...span,to:starts[i]})).reverse();
  path.start = end;
  for (const hit of part.crossings) {
    for (const ref of [hit.over,hit.under]) if (ref.path===path.id) ref.t = 1-ref.t;
  }
  compileScene(turned);
  assert.equal(crossingSignature(turned),before);
});


test("independent diagrams of two-cord Awaji agree on the signed traversal", () => {
  const hugging = asset("hugging-awaji"), tsuda = asset("awaji-two-tsuda");
  assert.equal(crossingSignature(hugging), crossingSignature(tsuda));
  assert.notEqual(crossingSignature(hugging), crossingSignature(asset("parallel-awaji")));
  assert.ok(measureGeometry(compileScene(hugging).strands).minBetween > 1);
});
