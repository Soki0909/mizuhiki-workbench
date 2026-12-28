import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {emptyWorkspace,validateWorkspace,addPath,addLoop,addFixation,calibrateUnits,resizePart,makeWorkspace} from "../src/domain.mjs";
import {strandState,offsetStrands,placeKnot,knotStrands,knotSizing,laneShift,bundleOf} from "../src/strands.mjs";
import {freeEnds,loopGrips,planPulls,applyPulls} from "../src/shape-pull.mjs";
import {knotScene,knotTypes} from "../src/knots.mjs";
import {solidLanes} from "../src/solid.mjs";

const read=path=>readFile(new URL(path,import.meta.url),"utf8").then(JSON.parse);
const traces={reef:"../../experiments/catalog/traces/reef.json",
  ...Object.fromEntries(knotTypes.map(({key})=>key).map(key=>[key,"../knots/traces/"+key+".json"]))};
const cordsOf=(work,instance)=>work.design.scene.cords.filter(c=>c.route[0].instance===instance);

test("輪を3本にすると同心の輪になり、元の水引は中央に残る",()=>{
  const {workspace,instance,cord}=addLoop(emptyWorkspace(),[0,0,0],20);
  const next=offsetStrands(workspace,instance,3);
  const cords=cordsOf(next,instance);
  assert.equal(cords.length,3);
  assert.equal(cords[1].id,cord);
  const {model}=validateWorkspace(next);
  const radii=cords.map(c=>{
    const strand=model.strands.find(s=>s.id===c.id);
    const r=strand.points.map(p=>Math.hypot(p[0],p[1]));
    return [Math.min(...r),Math.max(...r)];
  });
  for(const [low,high] of radii)assert.ok(high-low<0.05,"同心の円を保つ");
  const pitch=Math.abs(radii[2][0]-radii[1][0]);
  assert.ok(Math.abs(Math.abs(radii[0][0]-radii[1][0])-pitch)<1e-6,"等間隔");
  assert.ok(pitch>2*cords[0].radius,"隣と接しない");
  assert.equal(new Set(cords.map(c=>c.color)).size,3,"新しい本は別の色");
});

test("本数を減らすと両端の水引だけが消え、増やすと元のIDを保って両端に足す",()=>{
  const {workspace,instance}=addPath(emptyWorkspace(),[[-20,0,0],[0,8,0],[20,0,0]]);
  const five=offsetStrands(workspace,instance,5);
  const ids=cordsOf(five,instance).map(c=>c.id);
  five.allowance[ids[0]]=10;
  const three=offsetStrands(five,instance,3);
  assert.deepEqual(cordsOf(three,instance).map(c=>c.id),ids.slice(1,4));
  assert.equal(three.allowance[ids[0]],undefined,"消えた水引の記録も除く");
  const four=offsetStrands(three,instance,4);
  assert.deepEqual(cordsOf(four,instance).map(c=>c.id).slice(0,3),ids.slice(1,4));
  assert.equal(strandState(four,instance).count,4);
  assert.doesNotThrow(()=>validateWorkspace(four));
});

test("固定や交差を登録した部品は本数を変えず、理由を返す",()=>{
  const a=addPath(emptyWorkspace(),[[-20,0,0],[20,0,0]]);
  const b=addPath(a.workspace,[[30,0,0],[50,0,0]]);
  const fixed=addFixation(b.workspace,a.instance,b.instance,5);
  assert.match(strandState(fixed,a.instance).reason,/登録/);
  assert.throws(()=>offsetStrands(fixed,a.instance,3),/登録/);
});

test("結びの型は全て1〜5本で生成でき、出典の交差順を保つ",async()=>{
  for(const {key} of knotTypes){
    const kept=await read(traces[key]), file=kept.version===3&&await readFile(new URL("../knots/solid/"+key+".bin",import.meta.url));
    for(const count of [1,3,5]){
      const trace=file?{...kept,lanes:solidLanes(file.buffer.slice(file.byteOffset,file.byteOffset+file.length),count)}:kept;
      const scene=knotScene(trace,count);
      const groups=Array.isArray(trace.strands)?trace.strands.length:1;
      assert.equal(scene.cords.length,count*groups,key+" "+count);
    }
  }
});

test("置いた結びの本数を変えても、残る水引のIDと色と配置を保つ",async()=>{
  const trace=await read(traces.awaji);
  const placed=placeKnot(emptyWorkspace(),knotScene(trace,3),"awaji",3,"あわじ結び",[5,6,0]);
  const before=cordsOf(placed.workspace,placed.instance);
  placed.workspace.design.scene.cords.find(c=>c.id===before[1].id).color="#123456";
  const sizing=knotSizing(placed.workspace,placed.instance);
  const five=knotStrands(placed.workspace,placed.instance,knotScene(trace,5,sizing),"awaji",5);
  const after=cordsOf(five,placed.instance);
  assert.equal(after.length,5);
  assert.deepEqual(after.slice(1,4).map(c=>c.id),before.map(c=>c.id));
  assert.equal(after[2].color,"#123456");
  assert.deepEqual(five.design.scene.instances.find(i=>i.id===placed.instance).translation,[5,6,0]);
  assert.equal(strandState(five,placed.instance).count,5);
  assert.doesNotThrow(()=>validateWorkspace(five));
});

test("2束の結びは束ごとの本数を数える",async()=>{
  const trace=await read(traces.reef);
  const placed=placeKnot(emptyWorkspace(),knotScene(trace,2),"reef",2,"真結び",[0,0,0]);
  const state=strandState(placed.workspace,placed.instance);
  assert.deepEqual([state.count,state.groups,state.kind],[2,2,"knot"]);
});

test("1本増やしてから減らすと、元の水引に戻る",()=>{
  for(const start of [1,2,3,4,5,6]){
    const {workspace,instance}=addLoop(emptyWorkspace(),[0,0,0],20);
    const base=start>1?offsetStrands(workspace,instance,start):workspace;
    const ids=cordsOf(base,instance).map(c=>c.id);
    const back=offsetStrands(offsetStrands(base,instance,start+1),instance,start);
    assert.deepEqual(cordsOf(back,instance).map(c=>c.id),ids,start+"→"+(start+1)+"→"+start);
  }
  for(const [a,b] of [[3,5],[4,6],[2,5]])assert.equal(laneShift(a,b),-laneShift(b,a),a+"↔"+b);
});

test("拡縮した輪でも、隣の水引との間隔は太さに対して一定",()=>{
  for(const factor of [.5,2]){
    const {workspace,instance}=addLoop(emptyWorkspace(),[0,0,0],20);
    const resized=resizePart(workspace,instance,[0,0,0],factor);
    const next=offsetStrands(resized,instance,3);
    const {model}=validateWorkspace(next);
    const radius=cordsOf(next,instance)[0].radius;
    const r=cordsOf(next,instance).map(c=>Math.hypot(...model.strands.find(s=>s.id===c.id).points[0].slice(0,2)));
    assert.ok(Math.abs(Math.abs(r[1]-r[0])-radius*2.6)<1e-6,"×"+factor);
  }
});

test("mmに換算した作品でも、本数を変えたときの大きさの比は換算前と同じ",async()=>{
  const trace=await read(traces.awaji);
  const placed=placeKnot(emptyWorkspace(),knotScene(trace,3),"awaji",3,"あわじ結び",[0,0,0]);
  const mm=calibrateUnits(placed.workspace,2);
  const span=work=>{const xs=validateWorkspace(work).model.strands.flatMap(s=>s.points.map(p=>p[0]));return Math.max(...xs)-Math.min(...xs);};
  const add=work=>knotStrands(work,placed.instance,knotScene(trace,4,knotSizing(work,placed.instance)),"awaji",4);
  const four=add(mm), growth=span(four)/span(mm), plain=span(add(placed.workspace))/span(placed.workspace);
  assert.ok(Math.abs(growth/plain-1)<.01,"幅の比 "+growth+" / "+plain);
  // 同じ太さの水引を足すぶんだけ、束と結びが大きくなる。
  assert.ok(growth>1&&growth<4/3+.05,"幅の比 "+growth);
  assert.equal(cordsOf(four,placed.instance).at(-1).radius,cordsOf(mm,placed.instance)[0].radius,"新しい本も同じ太さ");
});

test("型の記録がない旧版の結びは、交差を壊さないよう本数を変えない",async()=>{
  const trace=await read(traces.awaji);
  const old=makeWorkspace({format:"mizuhiki-design",version:1,scene:knotScene(trace,3)},"旧版");
  const instance=old.design.scene.instances[0].id;
  assert.match(strandState(old,instance).reason,/結びの型から置き直/);
});

test("束は同じ部品で並ぶ水引をまとめ、別の部品や単独の経路は1本の束になる",async()=>{
  const loop=addLoop(emptyWorkspace(),[0,0,0],20);
  const three=offsetStrands(loop.workspace,loop.instance,3);
  const ids=cordsOf(three,loop.instance).map(c=>c.id);
  for(const id of ids)assert.deepEqual(bundleOf(three,id),ids);
  const path=addPath(three,[[40,0,0],[60,8,0],[80,0,0]]);
  assert.deepEqual(bundleOf(path.workspace,path.cord),[path.cord]);
  assert.deepEqual(bundleOf(path.workspace,ids[0]),ids,"別の部品は混ざらない");
  // A two-bundle knot keeps each bundle apart.
  const seed=knotScene(await read(traces.hugging),2);
  const placed=placeKnot(emptyWorkspace(),seed,"hugging",2,"抱きあわじ結び",[0,0,0]);
  const knotIds=cordsOf(placed.workspace,placed.instance).map(c=>c.id);
  assert.equal(knotIds.length,4);
  const first=bundleOf(placed.workspace,knotIds[0]);
  assert.equal(first.length,2);
  assert.deepEqual(bundleOf(placed.workspace,knotIds.find(id=>!first.includes(id))).length,2);
});

test("束の輪の縁と束の端は、同じ位置の取っ手を全ての水引で同時に引く",()=>{
  const loop=addLoop(emptyWorkspace(),[0,0,0],20);
  const work=offsetStrands(loop.workspace,loop.instance,3);
  const ids=cordsOf(work,loop.instance).map(c=>c.id);
  const lead=ids[1], grip=loopGrips(work,lead)[0];
  const plans=planPulls(work,ids,lead,grip,30,16);
  assert.equal(plans.length,3);
  assert.deepEqual(plans.map(p=>p.cord),[lead,ids[0],ids[2]]);
  const offset=[0,5,0], edited=applyPulls(work,plans,offset);
  const before=validateWorkspace(work).model, after=validateWorkspace(edited).model;
  for(const id of ids){
    const a=before.strands.find(s=>s.id===id), b=after.strands.find(s=>s.id===id);
    assert.notDeepEqual(a.points,b.points,id+" の縁が動く");
  }
  const line=addPath(emptyWorkspace(),[[-20,0,0],[0,8,0],[20,0,0]]);
  const bundle=offsetStrands(line.workspace,line.instance,3);
  const lanes=cordsOf(bundle,line.instance).map(c=>c.id);
  const end=freeEnds(bundle,lanes[1]).find(e=>e.endpoint==="end");
  const pulls=planPulls(bundle,lanes,lanes[1],end,30,16);
  assert.equal(pulls.length,3);
  const moved=validateWorkspace(applyPulls(bundle,pulls,[4,0,0])).model;
  for(const id of lanes){
    const a=validateWorkspace(bundle).model.strands.find(s=>s.id===id).points.at(-1);
    const b=moved.strands.find(s=>s.id===id).points.at(-1);
    assert.ok(Math.abs(b[0]-a[0]-4)<1e-6,id+" の端が同じだけ動く");
  }
});

test("引いて形を変えた結びも型を覚えていて、本数を変えられる",async()=>{
  const seed=knotScene(await read(traces.awaji),3);
  const placed=placeKnot(emptyWorkspace(),seed,"awaji",3,"あわじ結び",[0,0,0]);
  const ids=cordsOf(placed.workspace,placed.instance).map(c=>c.id);
  const end=freeEnds(placed.workspace,ids[1])[0];
  const plans=planPulls(placed.workspace,ids,ids[1],end,30,16);
  assert.equal(plans.length,3);
  const pulled=applyPulls(placed.workspace,plans,[0,3,0]);
  const state=strandState(pulled,placed.instance);
  assert.equal(state.kind,"knot");
  assert.equal(state.reason,undefined);
  validateWorkspace(pulled);
});
