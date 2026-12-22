import test from "node:test";
import assert from "node:assert/strict";
import {emptyWorkspace,validateWorkspace,addPath,addLoop,addFixation,groupParts,removePart,placementOf,movePart,joinOpenRoutes} from "../src/domain.mjs";
import {recordCrossing,recordPassage} from "../src/structure.mjs";

test("部品を削除すると、その水引と参照する記録だけを除き、他の部品は保つ",()=>{
  const a=addLoop(emptyWorkspace(),[0,0,0],15);
  const b=addPath(a.workspace,[[-30,0,0],[30,0,0]],"通す経路");
  const c=addPath(b.workspace,[[0,40,0],[20,40,0]],"残る経路");
  let work=recordPassage(c.workspace,a.cord,b.cord,"z");
  work=addFixation(work,b.instance,c.instance,5);
  work=groupParts(work,[a.instance,b.instance,c.instance]);
  work.allowance[b.cord]=12;
  work.stock[b.cord]={label:"例",length:900,pack:50,kerf:0};
  const next=removePart(work,b.instance);
  const ids=next.design.scene.cords.map(x=>x.id);
  assert.deepEqual(ids,[a.cord,c.cord]);
  assert.equal(next.design.passages.length,0);
  assert.equal(next.design.scene.attachments.length,0);
  assert.deepEqual(Object.values(next.groups),[[a.instance,c.instance]]);
  assert.equal(next.allowance[b.cord],undefined);
  assert.equal(next.stock[b.cord],undefined);
  assert.equal(next.names[b.instance],undefined);
  assert.doesNotThrow(()=>validateWorkspace(next));
  assert.equal(work.design.scene.cords.length,3,"元の作品を変更しない");
});

test("最後の部品を消すと白紙として検査でき、交差の記録も消える",()=>{
  const first=addPath(emptyWorkspace(),[[-10,-10,1],[10,10,1]]);
  const second=addPath(first.workspace,[[-10,10,0],[10,-10,0]]);
  const hit={axis:[0,0,1],over:{instance:first.instance,path:"route",segment:"s0",t:.5},under:{instance:second.instance,path:"route",segment:"s0",t:.5}};
  const crossed=recordCrossing(second.workspace,hit);
  const once=removePart(crossed,first.instance);
  assert.equal(once.design.scene.crossings.length,0);
  once.design.passages=[];
  const empty=removePart(once,second.instance);
  assert.equal(validateWorkspace(empty).report.geometryStatus,"empty");
  assert.equal(empty.title,crossed.title);
});

test("別の部品へ続く水引を持つ部品は削除を拒否する",()=>{
  const first=addPath(emptyWorkspace(),[[0,0,0],[10,0,0]]);
  const second=addPath(first.workspace,[[20,0,0],[30,0,0]]);
  const joined=joinOpenRoutes(second.workspace,first.cord,second.cord);
  assert.throws(()=>removePart(joined,first.instance),/別の部品へ続いて/);
});

test("配置の数値は移動と回転を反映する",()=>{
  const {workspace,instance}=addPath(emptyWorkspace(),[[0,0,0],[10,0,0]]);
  const moved=movePart(workspace,instance,[3,-4,2],30);
  assert.deepEqual(placementOf(moved,instance),{translation:[3,-4,2],scale:1,angle:30});
  assert.equal(placementOf(moved,"none"),null);
});

test("削除した部品の交差と固定に付く窓・レーンも除き、作品は検証を通る",async()=>{
  const {findCrossings}=await import("../src/structure.mjs");
  const a=addPath(emptyWorkspace(),[[-30,0,0],[30,0,0]],"横");
  const b=addPath(a.workspace,[[0,-30,4],[0,30,4]],"縦");
  const c=addPath(b.workspace,[[50,40,0],[70,40,0]],"離れた経路");
  const [hit]=findCrossings(c.workspace,a.cord,b.cord,"z");
  let work=recordCrossing(c.workspace,hit);
  work=addFixation(work,b.instance,c.instance,5);
  const crossing=work.design.scene.crossings[0].id, attachment=work.design.scene.attachments[0].id;
  work.design.crossingWindows=[{id:crossing,radius:20}];
  work.design.attachmentLanes=[{id:attachment,lanes:[1,1]}];
  validateWorkspace(work);
  const next=removePart(work,b.instance);
  assert.deepEqual(next.design.crossingWindows,[]);
  assert.deepEqual(next.design.attachmentLanes,[]);
  assert.doesNotThrow(()=>validateWorkspace(next));
});

test("配置の角度は −180〜180° で返す",()=>{
  const a=addLoop(emptyWorkspace(),[0,0,0],10);
  let work=movePart(a.workspace,a.instance,[0,0,0],200);
  work=movePart(work,a.instance,[0,0,0],200);
  assert.equal(placementOf(work,a.instance).angle,40);
});
