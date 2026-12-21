import test from "node:test";
import assert from "node:assert/strict";
import {dragTransform,nearestHandle,twoFingerMotion} from "../src/gestures.mjs";
import {emptyWorkspace,addPath,parseWorkspace,serialize,validateWorkspace} from "../src/domain.mjs";
import {pickStrands} from "../src/picking.mjs";
import {cameraFrame,createCamera,depthRangeFor,keepVisibleOffset,groupCrossingPoints,moveViewport} from "../src/view.mjs";
import {projectPoint} from "../../experiments/awaji/renderer.mjs";
import {readViewport,rememberViewport} from "../src/viewport-storage.mjs";

test("操作点のタッチ領域が重なってもつかんだ位置に近い操作を選ぶ",()=>{
  const move={position:[0,0],radius:23}, pull={position:[0,37],radius:22}, scale={position:[37,0],radius:22};
  const handles=[move,scale,pull];
  assert.equal(nearestHandle([0,17],handles),move);
  assert.equal(nearestHandle([0,20],handles),pull);
  assert.equal(nearestHandle([17,0],handles),move);
  assert.equal(nearestHandle([20,0],handles),scale);
  assert.equal(nearestHandle([80,60],handles),null);
});

test("交差の操作域が重なるとまとめ、選択した交差を実際の位置に表示する",()=>{
  const points=[[10,10],[40,30],null,[100,32]];
  assert.deepEqual(groupCrossingPoints(points,-1,44),[[0,1],[3]]);
  assert.deepEqual(groupCrossingPoints(points,1,44),[[1,0],[3]]);
  assert.deepEqual(groupCrossingPoints([[10,10],[54,10]],-1,44),[[0],[1]]);
});
test("輪が収まる軸だけ最小量でパンして指を置ける余白を残す",()=>{
  assert.deepEqual(keepVisibleOffset([[95,336],[290,518]],390,523,28),[0,-23]);
  assert.deepEqual(keepVisibleOffset([[12,30],[210,190]],390,523,28),[16,0]);
  assert.deepEqual(keepVisibleOffset([[-20,32],[420,512]],390,523,28),[0,0]);
});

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

test("ピンチは接点の中心と距離の比を返す",()=>{
  assert.deepEqual(twoFingerMotion([[0,0],[3,4]],[[0,0],[6,8]]),{from:[1.5,2],to:[3,4],factor:2});
});

test("拡縮の上限でもピンチの中心と表示した点を一致させる",()=>{
  const view=createCamera(), bounds={origin:[0,0,0],radius:10,halfExtents:[8,4,3]}, width=390,height=500;
  const point=[3,2,0];
  const display=()=>projectPoint(point,view.angles,cameraFrame(view,bounds,width,height)).map((x,i)=>i?(1-x)*height:x*width);
  for(const factor of [2,1,4]){
    const from=display(),to=[from[0]+9,from[1]-6];
    moveViewport(view,bounds,width,height,{from,to,factor});
    assert.ok(display().every((x,i)=>Math.abs(x-to[i])<1e-9));
  }
  assert.equal(view.zoom,3.5);
});

test("表示中心から離れた部品と回転プレビューを奥行きで切らない",()=>{
  const bounds={origin:[72,-32,0],halfExtents:[9,2,1]}, frameOrigin=[0,0,0];
  assert.ok(depthRangeFor(bounds,frameOrigin,[1,0,0])>81);
  const preview={offset:[0,0,40],rotation:90,pivot:[0,0,0]};
  assert.ok(depthRangeFor(bounds,frameOrigin,[0,1,0],preview)>81);
  assert.ok(depthRangeFor(bounds,frameOrigin,[0,0,1],preview)>41);
  assert.ok(depthRangeFor(bounds,frameOrigin,[0,0,1])<5);
});

test("重なる水引は接点での実際の手前を選び、同じ場所なら明示した選択を優先する",()=>{
  const strands=[
    {id:"ends-forward",points:[[-8,0,-12],[8,0,8]]},
    {id:"middle-forward",points:[[0,-8,1],[0,8,1]]},
    {id:"nearby",points:[[-8,4,12],[8,4,12]]}
  ];
  const pick=(x,y,selected=[])=>pickStrands(strands,([x,y])=>[x,y],p=>p[2],x,y,12,selected);
  assert.deepEqual(pick(0,0),["middle-forward","ends-forward"]);
  assert.deepEqual(pick(0,0,["ends-forward"]),["ends-forward","middle-forward"]);
  assert.deepEqual(pick(0,4,["ends-forward"]),["nearby","middle-forward"]);
  assert.deepEqual(pick(50,50),[]);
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

test("表示位置は同じ下書き版にだけ復元し、壊れたデータを無視する",()=>{
  const a="a".repeat(32), b="b".repeat(32);
  let raw;
  const storage={getItem:()=>raw,setItem:(_,value)=>{raw=value;}};
  const camera={angles:[90,0],zoom:2,pan:[5,-4]};
  const bounds={origin:[8,2,0],halfExtents:[9,2,1],radius:10};
  rememberViewport(storage,a,camera,bounds);
  assert.deepEqual(readViewport(storage,a),{camera,bounds});
  assert.equal(readViewport(storage,b),null);
  raw=raw.replace('"zoom":2','"zoom":1000000');
  assert.equal(readViewport(storage,a),null);
  raw="{";
  assert.equal(readViewport(storage,a),null);
});
