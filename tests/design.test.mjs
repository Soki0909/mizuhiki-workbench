import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {compileDesign, recolorDesign} from "../experiments/scene/design.mjs";
import {guardDesignEdit} from "../experiments/scene/design-edit.mjs";
import {detourTranslation} from "../experiments/scene/design-detour.mjs";
import {compileScene, tangentAt, transformPoint, valueAt} from "../experiments/scene/format.mjs";
import {sweptClearance} from "../experiments/scene/swept-clearance.mjs";
import {sculptDesignPoint, sculptDesignPoints} from "../experiments/scene/design-sculpt.mjs";

const read = relative => JSON.parse(readFileSync(new URL(relative,import.meta.url),"utf8").replace(/^\uFEFF/,""));
const spatial = () => read("../experiments/scene/spatial-design.json");
const crossing = () => read("../experiments/scene/spatial-crossing.json");
const local = () => read("../experiments/scene/local-bundles-design.json");

test("local bundles preserve physical identity through a split, reunion and handoff to a different group", () => {
  const document = local(), compiled = compileDesign(document);
  assert.equal(compiled.report.geometryStatus,"pass");
  assert.equal(compiled.model.strands.length,6);
  const groups = compiled.report.localBundles;
  assert.deepEqual(groups.map(group=>group.members.length),[5,2,3,5,3,3,5]);
  assert.deepEqual(groups.find(group=>group.id === "joined-other").members.map(({cord})=>cord),["c2","c4","c6"]);
  assert.deepEqual(compiled.model.attachments[0].cords,["c5","c6"]);
  const variant = recolorDesign(document,"c2","c2","#123456");
  const reloaded = compileDesign(JSON.parse(JSON.stringify(variant)));
  assert.deepEqual(reloaded.report.localBundles,groups);
  assert.equal(reloaded.model.strands.find(({id})=>id === "c2").color,"#123456");
  assert.deepEqual(reloaded.model.strands.map(({points})=>points),compiled.model.strands.map(({points})=>points));
});

test("local membership rejects broken routes, shared pieces, duplicate members and reversed open intervals", () => {
  const missing = local();
  missing.localBundles[0].members[0].to.path = "c2";
  assert.throws(()=>compileDesign(missing),/Invalid local bundle route interval/);
  const reversed = local();
  reversed.localBundles[0].members[0].from.instance = "exit";
  assert.throws(()=>compileDesign(reversed),/Invalid local bundle route interval/);
  const duplicated = local();
  duplicated.localBundles[0].members.push(duplicated.localBundles[0].members[0]);
  assert.throws(()=>compileDesign(duplicated),/Invalid physical member/);
  const overlap = local();
  overlap.localBundles[0].members[0].to.instance = "split";
  assert.throws(()=>compileDesign(overlap),/Overlapping local bundle membership/);
  const broken = local();
  broken.scene.cords[0].route.splice(1,1);
  assert.throws(()=>compileDesign(broken),/Disconnected route/);
  const joined = spatial(), original = joined.scene.cords[0];
  const copy = {...structuredClone(original),id:"another"};
  copy.route = original.route.map(ref=>({...ref,instance:"other-"+ref.instance}));
  joined.scene.cords.push(copy);
  joined.scene.instances.push(...joined.scene.instances.map(item=>({...item,id:"other-"+item.id,
    translation:item.translation.map((value,i)=>value+(i === 1 ? 100 : 0))})));
  joined.joins.push({...joined.joins[0],id:"other-bridge",cord:copy.id});
  joined.localBundles = [{id:"across-join",members:[original,copy].map(({id,route})=>({cord:id,
    from:{instance:route[0].instance,path:route[0].path},to:{instance:route[1].instance,path:route[1].path}}))}];
  assert.throws(()=>compileDesign(joined),/Invalid physical member/);
  delete joined.bundles;
  const interval = compileDesign(joined).report.localBundles[0];
  assert.deepEqual(interval.members.map(({route})=>route[1]),[
    {instance:"generated-joins",path:"bridge"},{instance:"generated-joins",path:"other-bridge"}]);
});

test("a batch of local edits changes only the selected physical paths and rolls back as a unit", () => {
  const document = local(), baseline = compileDesign(document), snapshot = JSON.stringify(document);
  const command = (instance,path)=>({instance,path,segment:"shape",t:0.5,offset:[0,0,2]});
  const result = sculptDesignPoints(document,[command("split","c1"),command("split","c2"),command("exchange","c4")]);
  assert.equal(result.status,"applied");
  assert.equal(JSON.stringify(document),snapshot);
  assert.deepEqual(result.compiled.report.localBundles,baseline.report.localBundles);
  assert.deepEqual(result.compiled.model.attachments,baseline.model.attachments);
  assert.deepEqual(result.compiled.model.strands.filter(({id})=>["c3","c5","c6"].includes(id)),
    baseline.model.strands.filter(({id})=>["c3","c5","c6"].includes(id)));
  assert.deepEqual(result.compiled.model.strands.map(({id,color})=>[id,color]),baseline.model.strands.map(({id,color})=>[id,color]));
  const locked = sculptDesignPoints(document,[command("split","c1"),command("return","c5")]);
  assert.deepEqual(locked,{status:"blocked",reason:"locked-point"});
  assert.equal(JSON.stringify(document),snapshot);
});

test("a portable design joins reversed 3D parts and regenerates every continuous bundle lane", () => {
  const design = spatial();
  const original = JSON.stringify(design);
  assert.throws(() => compileScene(design.scene), /Disconnected route/);
  const compiled = compileDesign(design);
  assert.equal(JSON.stringify(design),original);
  assert.deepEqual(compiled.scene.cords[0].route.map(ref=>ref.instance),["near","generated-joins","far"]);
  assert.equal(compiled.report.geometryStatus,"pass");
  assert.equal(compiled.report.physicalStatus,"NEEDS_HUMAN_VALIDATION");
  assert.equal(compiled.model.strands.length,3);
  assert.ok(compiled.model.strands.every(strand=>strand.points.length === 97));
  const moved = spatial();
  moved.scene.instances[1].translation = [88,50,10];
  moved.bundles[0].count = 5;
  const expanded = compileDesign(moved,{subdivisions:32});
  assert.equal(expanded.report.geometryStatus,"pass");
  assert.equal(expanded.model.strands.length,5);
  assert.notDeepEqual(expanded.model.strands[1].points.at(-1),compiled.model.strands[1].points.at(-1));
  const recolored = recolorDesign(moved,"ribbon.4","ribbon","#1166af");
  const reloaded = compileDesign(JSON.parse(JSON.stringify(recolored)),{subdivisions:32});
  assert.deepEqual(reloaded.model.strands.map(({id,color})=>[id,color]), [
    ["ribbon.1","#235568"],["ribbon.2","#b58051"],["ribbon.3","#864260"],["ribbon.4","#1166af"],["ribbon.5","#235568"]
  ]);
  assert.deepEqual(reloaded.model.strands.map(strand=>strand.points),expanded.model.strands.map(strand=>strand.points));
});

test("short joins and narrow pitches expose independent geometry and material failures", () => {
  const shortJoin = spatial();
  shortJoin.joins[0].handle = 8;
  assert.equal(compileDesign(shortJoin,{subdivisions:8}).report.geometryStatus,"pass");
  assert.equal(compileDesign(shortJoin,{subdivisions:32}).report.geometryStatus,"issues");
  const crowded = spatial();
  crowded.bundles[0].pitch = 0.5;
  assert.ok(compileDesign(crowded).report.minBetween < 0);
  const tightMaterial = spatial();
  tightMaterial.materials[0].minBendRadius = 200;
  const result = compileDesign(tightMaterial);
  assert.equal(result.report.geometryStatus,"pass");
  assert.ok(result.report.bends.every(bend=>bend.materialStatus === "below-limit"));
  assert.equal(result.report.physicalStatus,"NEEDS_HUMAN_VALIDATION");
});

test("a design preserves existing local crossing anchors and diagnoses overlaps in authored windows", () => {
  const scene = read("../evidence/scenes/awaji-and-original.json");
  const design = {format:"mizuhiki-design",version:1,scene};
  assert.deepEqual(compileDesign(design).model,compileScene(scene,{subdivisions:32}));
  design.bundles = [{cord:scene.cords[0].id,count:2,pitch:2,lateral:[0,0,1]}];
  design.crossingWindows = compileScene(scene).crossings.map(crossing => ({id:crossing.id,radius:1000}));
  const wide = compileDesign(design);
  assert.equal(wide.report.geometryStatus,"issues");
  assert.ok(wide.report.crossingIssues.length > 0);
  assert.ok(wide.report.crossingIssues.every(issue=>issue.reason === "overlapping-windows"));
});

test("a new file can combine a warped closed loop and an independently bundled vertical path", () => {
  const newShape = read("./fixtures/orbit-and-riser.json");
  for (const subdivisions of [16,32,64]) {
    const {model,report} = compileDesign(newShape,{subdivisions});
    assert.equal(report.geometryStatus,"pass");
    assert.deepEqual(model.strands.map(({id,closed})=>[id,closed]),
      [["rim-loop",true],["stem-line.1",false],["stem-line.2",false]]);
    assert.ok(report.minBetween > 1);
    assert.ok(report.bends.every(bend=>bend.materialStatus === "unknown"));
  }
});

test("world-space crossings and a selected attachment follow the expanded lanes", () => {
  for (const subdivisions of [8,16,32,64]) {
    const {model,report} = compileDesign(crossing(),{subdivisions});
    assert.equal(report.geometryStatus,"pass");
    assert.equal(model.crossings.filter(cross=>cross.id.startsWith("flat/")).length,6);
    assert.equal(model.crossings.filter(({axis})=>Math.abs(axis[1]+1)<1e-8).length,2);
    assert.ok(model.crossings.every(cross=>cross.gap > 0));
    assert.deepEqual(model.attachments[0].cords,["north.2","east.2"]);
    assert.equal(model.attachments[0].status,"within-range");
  }
  const edited = crossing();
  edited.scene.instances[1].translation = [33,12,13];
  edited.scene.instances[1].scale = 0.9;
  edited.bundles[2].count = 4;
  assert.equal(compileDesign(edited).model.crossings.length,10);
  delete edited.attachmentLanes;
  assert.throws(() => compileDesign(edited),/requires explicit lanes/);
});

test("crossing windows and lane bindings expose missing intersections, inverted depth and rejected gaps", () => {
  const narrow = crossing(), inverted = crossing(), far = crossing();
  narrow.crossingWindows[0].radius = 0.25;
  inverted.bundles[0].lateral = [0,0,1];
  inverted.bundles[0].pitch = 4;
  far.attachmentLanes[0].lanes = [3,2];
  const missing = compileDesign(narrow), reversed = compileDesign(inverted), detached = compileDesign(far);
  assert.equal(missing.report.crossingIssues.length,6);
  assert.ok(missing.report.crossingIssues.every(issue=>issue.reason === "missing"));
  assert.equal(reversed.report.crossingIssues.length,2);
  assert.ok(reversed.report.crossingIssues.every(issue=>issue.reason === "order"));
  assert.equal(detached.model.attachments[0].status,"too-far");
  assert.equal(detached.model.crossings.length,8);
  for (const result of [missing,reversed,detached]) assert.equal(result.report.geometryStatus,"issues");
  const doubled = crossing();
  const local = doubled.scene.parts[0].crossings[0];
  doubled.scene.parts[0].crossings.push({...local,id:"again"});
  doubled.crossingWindows.push({id:"flat/again",radius:8},{id:"raised/again",radius:8});
  const duplicate = compileDesign(doubled);
  assert.equal(duplicate.model.crossings.length,8);
  assert.equal(duplicate.report.crossingIssues.length,8);
  assert.ok(duplicate.report.crossingIssues.every(issue=>issue.reason === "duplicate"));
});

test("a new data-only closed bundle preserves lane identity across a seam-straddling crossing window", () => {
  const document = read("./fixtures/seam-and-crossing.json");
  delete document.crossingWindows;
  for (const subdivisions of [8,16,32,64]) {
    const {model,report} = compileDesign(document,{subdivisions});
    assert.equal(report.geometryStatus,"pass");
    assert.equal(model.crossings.length,6);
    assert.equal(report.crossingSearches[0].mode,"derived");
    const loops = model.strands.filter(strand=>strand.closed);
    assert.deepEqual(loops.map(strand=>strand.id),["rim.1","rim.2","rim.3"]);
    for (const {points} of loops) assert.deepEqual(points.at(-1),points[0]);
    assert.ok(report.minBetween > 0.5);
  }
});

test("new data reuses derived joins and separated crossing searches after editing", () => {
  const document = read("../experiments/scene/derived-design.json");
  const original = compileDesign(document);
  assert.deepEqual(original.report.crossingSearches.map(search=>search.over[search.id.endsWith("1") ? 1 : 0]),[4.05,4.05]);
  assert.equal(original.model.crossings.length,12);
  assert.equal(original.report.geometryStatus,"pass");
  assert.equal(original.report.joins[0].handle,original.report.joins[0].chord/3);
  document.scene.instances[1].translation = [49,12,20];
  document.bundles[0].count = 4;
  const placed = compileDesign(document);
  assert.equal(placed.model.crossings.length,16);
  assert.ok(placed.report.joins[0].handle > original.report.joins[0].handle);
  assert.equal(placed.report.geometryStatus,"pass");
  document.scene.parts[0].paths.push({id:"lead",start:[-28,0,3],segments:[{id:"span",kind:"line",to:[-20,0,3]}]});
  document.scene.cords[0].route.unshift({instance:"grid",path:"lead"});
  const extended = compileDesign(document);
  assert.deepEqual(extended.scene.cords[0].route.map(ref=>ref.path),["lead","sweep","sweep-to-rise","curve"]);
  assert.equal(extended.report.geometryStatus,"pass");
});

test("derived crossing searches leave multiple candidates and coincident intent unresolved", () => {
  const document = crossing();
  delete document.crossingWindows;
  const asset = document.scene.parts[0];
  asset.crossings[0].over.t = 0.45;
  asset.crossings[0].under.segment = "middle";
  asset.paths[0].segments[0] = {id:"span",kind:"line",to:[20,0,3]};
  asset.paths[1] = {id:"under",start:[-6,-3,0],segments:[
    {id:"first",kind:"line",to:[-4,3,0]},
    {id:"middle",kind:"line",to:[0,-3,0]},
    {id:"third",kind:"line",to:[4,3,0]},
    {id:"tail",kind:"line",to:[12,3,0]}
  ]};
  document.scene.instances = document.scene.instances.slice(0,1);
  document.scene.cords = document.scene.cords.slice(0,2);
  document.bundles = document.bundles.slice(0,1);
  delete document.scene.attachments;
  delete document.attachmentLanes;
  const ambiguous = compileDesign(document);
  assert.equal(ambiguous.report.geometryStatus,"issues");
  assert.ok(ambiguous.report.crossingIssues.some(issue=>issue.reason === "ambiguous"));
  asset.crossings.push({...asset.crossings[0],id:"coincident"});
  const coincident = compileDesign(document);
  assert.deepEqual(coincident.report.crossingIssues.map(issue=>issue.reason),["unisolated-reference","unisolated-reference"]);
});
test("a guarded edit rejects a replacement crossing even when both endpoint documents pass", () => {
  const before = read("../experiments/scene/guarded-design.json");
  const target = structuredClone(before);
  const spans = target.scene.parts[0].paths[1].segments;
  spans[2].to[1] = 0.65;
  spans[3].to[1] = 0.4;
  const first = compileDesign(before), final = compileDesign(target);
  assert.equal(first.report.geometryStatus,"pass");
  assert.equal(final.report.geometryStatus,"pass");
  assert.deepEqual(first.model.crossings.map(cross=>cross.id),final.model.crossings.map(cross=>cross.id));
  assert.ok(first.report.crossingWitnesses[1].indices[1] < 3 && final.report.crossingWitnesses[1].indices[1] > 4);
  const result = guardDesignEdit(before,target);
  assert.ok(result.fraction > 0.39 && result.fraction < 0.41);
  assert.equal(result.blocked.reason,"crossing-ambiguous");
  assert.equal(result.compiled.report.geometryStatus,"pass");
  assert.equal(compileDesign(JSON.parse(JSON.stringify(result.document))).report.geometryStatus,"pass");
  const safe = structuredClone(before);
  safe.scene.parts[0].paths[1].segments[2].to[1] = 1.6;
  assert.equal(guardDesignEdit(before,safe).fraction,1);
  target.bundles[0].count++;
  assert.throws(() => guardDesignEdit(before,target),/Only position edits/);
});

test("guarded motion preserves a directed passage and respects a separately authored fixation gap", () => {
  const before = read("./fixtures/guarded-aperture.json");
  const target = structuredClone(before);
  target.scene.instances[1].translation[0] = 20;
  assert.equal(compileDesign(before).report.passages[0].status,"pass");
  assert.equal(compileDesign(target).report.passages[0].status,"issues");
  const sampled = guardDesignEdit(before,target,{continuous:false});
  const result = guardDesignEdit(before,target);
  assert.ok(result.fraction > 0.74 && result.fraction <= sampled.fraction);
  assert.equal(sampled.blocked.reason,"passage-constraint");
  assert.equal(result.blocked.reason,"inter-cord-clearance-unresolved");
  assert.equal(result.compiled.report.passages[0].status,"pass");
  const fixed = structuredClone(before);
  fixed.scene.attachments = [{id:"tether",kind:"contact",
    a:{instance:"ring",path:"rim",segment:"s0",t:0},
    b:{instance:"route",path:"stem",segment:"mid",t:0.5},gap:[13.2,15.3]}];
  const moved = structuredClone(fixed);
  moved.scene.instances[1].translation[0] = 20;
  const constrained = guardDesignEdit(fixed,moved);
  assert.equal(constrained.blocked.reason,"attachment-constraint");
  assert.equal(constrained.blocked.id,"tether");
  assert.ok(constrained.fraction > 0.09 && constrained.fraction < 0.11);
});

test("affine swept clearance catches a collision absent from all sixteen static edit samples", () => {
  const before = read("../experiments/scene/swept-design.json");
  const target = structuredClone(before);
  target.scene.instances[0].translation = [16,0,0];
  const sampled = guardDesignEdit(before,target,{continuous:false});
  assert.equal(sampled.fraction,1);
  const checked = guardDesignEdit(before,target);
  assert.equal(checked.motionMode,"affine-inter-cord");
  assert.equal(checked.trigger.reason,"inter-cord-clearance-unresolved");
  assert.equal(checked.trigger.id,"moving/obstacle");
  assert.ok(checked.fraction < 0.21/16 && checked.fraction > 0.20/16);
  assert.ok(checked.trigger.interval[0] <= 0.21/16 && checked.trigger.interval[1] >= 0.21/16);
});

test("a bounded dogleg keeps the exact target and can find the other side of two obstacles", () => {
  const before = read("../experiments/scene/swept-design.json");
  const options = {instance:"moving",target:[16,0,0],axis:[0,0,1],maxOffset:1};
  const straightObstruction = detourTranslation(before,options);
  assert.equal(straightObstruction.status,"detour");
  assert.deepEqual(straightObstruction.path,[[0,0,0],[0,0,0.25],[16,0,0.25],[16,0,0]]);
  assert.equal(detourTranslation(before,{...options,maxOffset:0.12}).status,"unresolved");
  before.scene.instances.push({...before.scene.instances[1],id:"upper",translation:[0.45,0,0.4]});
  before.scene.cords.push({...before.scene.cords[1],id:"upper",route:[{instance:"upper",path:"span"}]});
  const otherSide = detourTranslation(before,options);
  assert.equal(otherSide.status,"detour");
  assert.ok(otherSide.attempts[0].blocked);
  assert.equal(otherSide.attempts[1].offset,-0.25);
  assert.deepEqual(otherSide.document.scene.instances.map(item=>item.translation),
    [[16,0,0],[0.45,0,0],[0.45,0,0.4]]);
});

test("moving a generated connector uses an exact affine path or a conservative handle envelope", () => {
  const before = read("./fixtures/swept-join.json");
  const target = structuredClone(before);
  target.scene.instances[0].translation[0] = 9;
  target.scene.instances[1].translation[0] = 17;
  assert.equal(guardDesignEdit(before,target,{continuous:false}).fraction,1);
  const bounded = guardDesignEdit(before,target);
  assert.equal(bounded.motionMode,"bounded-join-inter-cord");
  assert.equal(bounded.trigger.id,"curve/bar");
  assert.equal(bounded.trigger.temporalDeviation,0.0625);
  assert.equal(bounded.trigger.contactAt,null);
  assert.ok(bounded.fraction > 0.014 && bounded.fraction < 0.015);
  before.joins[0].handle = target.joins[0].handle = 2;
  const affine = guardDesignEdit(before,target);
  assert.equal(affine.motionMode,"affine-inter-cord");
  assert.equal(affine.trigger.temporalDeviation,0);
  assert.ok(affine.fraction > 0.014 && affine.fraction < 0.015);
  const bundle = spatial(), edit = structuredClone(bundle);
  edit.scene.instances[1].translation[0] += 0.01;
  const nonRigid = guardDesignEdit(bundle,edit);
  assert.equal(nonRigid.motionMode,"sampled");
  assert.equal(nonRigid.fraction,1);
  const unsupported = detourTranslation(bundle,{instance:edit.scene.instances[1].id,
    target:edit.scene.instances[1].translation,axis:[0,0,1],maxOffset:1});
  assert.equal(unsupported.status,"unsupported-motion");
  assert.equal(unsupported.document,undefined);
  const translated = structuredClone(bundle);
  for (const item of translated.scene.instances) item.translation[0] += 1;
  const rigid = guardDesignEdit(bundle,translated);
  assert.equal(rigid.motionMode,"affine-inter-cord");
  assert.equal(rigid.fraction,1);
});

test("a cubic chord error bound catches an analytic curve contact missed by every coarse polyline", () => {
  const before = read("./fixtures/swept-curve.json");
  const target = structuredClone(before);
  target.scene.instances[1].translation[2] = 2;
  const coarse = compileDesign(before,{subdivisions:8}).report.chordBounds.curve;
  const fine = compileDesign(before,{subdivisions:32}).report.chordBounds.curve;
  assert.equal(coarse/fine,16);
  assert.equal(guardDesignEdit(before,target,{subdivisions:8,continuous:false}).fraction,1);
  const bounded = guardDesignEdit(before,target,{subdivisions:8});
  assert.ok(bounded.fraction > 0.35 && bounded.fraction < 0.475);
  assert.equal(bounded.trigger.temporalDeviation,0);
  assert.equal(bounded.trigger.deviation,coarse);
  assert.equal(bounded.trigger.contactAt,null);
});

test("the swept distance bound agrees with analytic contact times for translating parallel cords", () => {
  const cord = (id,radius,x,z)=>({id,radius,points:[[x,-1,z],[x,1,z]]});
  for (let i = 1; i <= 64; i++) {
    const radius = 0.1+i/256, diameter = 2*radius;
    const speed = 5+i/8, initial = 0.5+i/16;
    const lateral = diameter*((i*31)%61)/64;
    const firstContact = (initial-Math.sqrt(diameter**2-lateral**2))/speed;
    const before = [cord("a",radius,0,0),cord("b",radius,initial,lateral)];
    const after = [cord("a",radius,speed/2,0),cord("b",radius,initial-speed/2,lateral)];
    for (const [start,end] of [[before,after],[[...before].reverse(),[...after].reverse()]]) {
      const result = sweptClearance(start,end);
      assert.ok(result && result.interval[0] <= firstContact && firstContact-result.interval[0] < 0.00025,
        `case ${i}, expected contact at ${firstContact}, interval ${result?.interval}`);
    }
    const clear = strand => strand.id === "a" ? strand : cord("b",radius,strand.points[0][0],diameter+0.001);
    assert.equal(sweptClearance(before.map(clear),after.map(clear)),null);
  }
});

test("a world-space curve edit reaches its target on a reversed shared part and retains the 3D join", () => {
  const document = spatial(), before = compileDesign(document);
  const saved = JSON.stringify(document);
  const t = 0.37, offset = [0.3,-0.2,1];
  const result = sculptDesignPoint(document,{instance:"far",path:"curve",segment:"s1",t,offset});
  assert.equal(result.status,"applied");
  assert.equal(JSON.stringify(document),saved);
  const {scene} = result.document;
  assert.deepEqual(scene.parts[0],document.scene.parts[0]);
  assert.deepEqual(scene.cords,document.scene.cords);
  const far = scene.instances[1], path = scene.parts.find(part=>part.id === far.part).paths[0];
  const [left,right] = path.segments;
  const point = transformPoint(left.to,far);
  assert.ok(point.every((value,i)=>Math.abs(value-result.from[i]-offset[i]) < 1e-10));
  const leftTangent = tangentAt(path.start,left,1).map(value=>value/t);
  const rightTangent = tangentAt(left.to,right,0).map(value=>value/(1-t));
  assert.ok(leftTangent.every((value,i)=>Math.abs(value-rightTangent[i]) < 1e-10));
  assert.deepEqual(result.compiled.model.strands.map(({id,color})=>[id,color]),before.model.strands.map(({id,color})=>[id,color]));
  const connector = design=>design.scene.parts.find(part=>part.id === "generated-joins").paths[0].segments[0];
  for (const [i,control] of connector(result.compiled).controls.entries()) {
    assert.ok(control.every((value,j)=>Math.abs(value-connector(before).controls[i][j]) < 1e-10));
  }
  assert.equal(compileDesign(JSON.parse(JSON.stringify(result.document))).report.geometryStatus,"pass");
});

test("crossing and fixation anchors bound a local edit and keep the other side of a split line exact", () => {
  const document = crossing(), before = compileDesign(document);
  const command = {instance:"flat",path:"under",segment:"span",t:0.25,offset:[0,0,2]};
  const applied = sculptDesignPoint(document,command);
  assert.equal(applied.status,"applied");
  assert.deepEqual(applied.bounds,[0,0.5]);
  const {scene} = applied.document;
  const edited = scene.parts.find(part=>part.id === scene.instances[0].part);
  const path = edited.paths.find(item=>item.id === "under");
  assert.deepEqual(path.segments.map(({kind})=>kind),["cubic","cubic","line"]);
  const original = document.scene.parts[0].paths.find(item=>item.id === "under");
  for (const t of [0.5,0.67,0.83,1]) {
    const p = valueAt(path.segments[1].to,path.segments[2],(t-0.5)*2);
    const q = valueAt(original.start,original.segments[0],t);
    assert.ok(p.every((value,i)=>Math.abs(value-q[i]) < 1e-10));
  }
  assert.equal(edited.crossings[0].under.segment,path.segments[1].id);
  assert.equal(scene.attachments[0].b.segment,path.segments[1].id);
  assert.equal(scene.attachments[0].b.t,1);
  assert.equal(applied.compiled.model.attachments[0].id,before.model.attachments[0].id);
  assert.ok(Math.abs(applied.compiled.model.attachments[0].gap-before.model.attachments[0].gap) < 1e-10);
  assert.deepEqual(applied.compiled.model.crossings.map(({id})=>id),before.model.crossings.map(({id})=>id));
  assert.deepEqual(sculptDesignPoint(document,{...command,t:0.5}),{status:"blocked",reason:"locked-point"});
  const second = structuredClone(document.scene.attachments[0]);
  second.id = "second";
  second.a.t = 0.78;
  second.b.t = 0.8;
  second.gap = [0,100];
  document.scene.attachments.push(second);
  document.attachmentLanes.push({id:second.id,lanes:[2,2]});
  const between = sculptDesignPoint(document,{...command,t:0.7,offset:[0,0,-0.5]});
  assert.equal(between.status,"applied");
  assert.deepEqual(between.bounds,[0.5,0.8]);
  const priorGaps = compileDesign(document).model.attachments.map(({gap})=>gap);
  assert.ok(between.compiled.model.attachments.every(({gap},i)=>Math.abs(gap-priorGaps[i]) < 1e-10));
});

test("a planar loop can change silhouette and an invalid end state leaves the original untouched", () => {
  const document = read("./fixtures/guarded-aperture.json"), saved = JSON.stringify(document);
  const command = {instance:"ring",path:"rim",segment:"s1",t:0.5,offset:[8,0,0]};
  const stretched = sculptDesignPoint(document,command);
  assert.equal(stretched.status,"applied");
  assert.equal(stretched.compiled.report.passages[0].status,"pass");
  assert.ok(stretched.compiled.model.strands.find(({id})=>id === "loop").closed);
  const outside = sculptDesignPoint(document,{...command,offset:[25,0,0]});
  assert.equal(outside.reason,"geometry-constraint");
  assert.equal(outside.document,undefined);
  assert.equal(JSON.stringify(document),saved);
  const material = sculptDesignPoint(spatial(),{instance:"far",path:"curve",segment:"s1",t:0.5,offset:[0,0,4]});
  assert.equal(material.reason,"material-constraint");
});
