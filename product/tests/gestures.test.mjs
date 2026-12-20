import test from "node:test";
import assert from "node:assert/strict";
import {dragTransform,twoFingerMotion} from "../src/gestures.mjs";
import {emptyWorkspace,addPath,parseWorkspace,serialize,validateWorkspace} from "../src/domain.mjs";
import {pickStrand} from "../src/picking.mjs";

test("ドラッグは描画面の座標差から移動量を求める",()=>{
  const plane=(x,y)=>[x/2,-y/2,12];
  assert.deepEqual(dragTransform("move",[4,6],[10,2],plane).offset,[3,2,0]);
  assert.equal(dragTransform("move",[4,6],[10,2],()=>null),null);
});

test("回転は中心と開始点、終了点の向きから求める",()=>{
  assert.equal(dragTransform("rotate",[24,0],[0,-24],null,[0,0]).rotation,90);
  assert.equal(dragTransform("rotate",[24,0],[0,24],null,[0,0]).rotation,-90);
  assert.equal(dragTransform("rotate",[0,0],[0,24],null,[0,0]),null);
});

test("ピンチは2本指の距離の比を返す",()=>{
  assert.equal(twoFingerMotion([[0,0],[3,4]],[[0,0],[6,8]]),2);
});

test("重なる水引は接点での実際の手前を選び、同じ場所なら明示した選択を優先する",()=>{
  const strands=[
    {id:"ends-forward",points:[[-8,0,-12],[8,0,8]]},
    {id:"middle-forward",points:[[0,-8,1],[0,8,1]]},
    {id:"nearby",points:[[-8,4,12],[8,4,12]]}
  ];
  const pick=(x,y,selected=[])=>pickStrand(strands,([x,y])=>[x,y],p=>p[2],x,y,12,selected);
  assert.equal(pick(0,0),"middle-forward");
  assert.equal(pick(0,0,["ends-forward"]),"ends-forward");
  assert.equal(pick(0,4,["ends-forward"]),"nearby");
  assert.equal(pick(50,50),null);
});

test("白紙を保存して読み戻し、最初の経路を追加できる",()=>{
  const empty=emptyWorkspace();
  const {workspace,compiled}=parseWorkspace(serialize(empty));
  assert.deepEqual(workspace,empty);
  assert.equal(compiled.model.strands.length,0);
  const path=addPath(workspace,[[0,0,0],[12,4,0]]);
  assert.equal(validateWorkspace(path.workspace).model.strands[0].id,path.cord);
  const invalid=structuredClone(empty);
  invalid.design.scene.crossings.push({id:"dangling"});
  assert.throws(()=>validateWorkspace(invalid),/未接続/);
});
