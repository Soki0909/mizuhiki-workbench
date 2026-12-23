import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {emptyWorkspace,validateWorkspace,addLoop,addPath,attachParts,attachedParts,detachPart,moveParts,resizable} from "../src/domain.mjs";
import {offsetStrands,placeKnot,strandState,cornerState,roundCorners} from "../src/strands.mjs";
import {freeEnds,planPulls,applyPulls,bendReach,bendShapes} from "../src/shape-pull.mjs";
import {knotScene} from "../src/knots.mjs";
import {createHistory} from "../src/history.mjs";

const read=path=>readFile(new URL(path,import.meta.url),"utf8").then(JSON.parse);
const cordsOf=(work,instance)=>work.design.scene.cords.filter(c=>c.route[0].instance===instance).map(c=>c.id);
const translation=(work,id)=>work.design.scene.instances.find(i=>i.id===id).translation;

function twoLoops(){
  const first=addLoop(emptyWorkspace(),[0,0,0],10);
  const second=addLoop(first.workspace,[40,0,0],10);
  return {workspace:second.workspace,a:first.instance,b:second.instance};
}

test("くっつけると、近い側の縁が接する位置まで寄って固定が登録される",()=>{
  const {workspace,a,b}=twoLoops();
  const next=attachParts(workspace,a,b);
  const {model}=validateWorkspace(next);
  assert.equal(model.attachments.length,1);
  const [tie]=model.attachments;
  assert.equal(tie.status,"within-range");
  assert.ok(Math.abs(tie.gap)<1e-6,"水引どうしが接する（隙間0）");
  assert.ok(translation(next,a)[0]>15,"寄せたのは選んだ部品");
  assert.deepEqual(translation(next,b),translation(workspace,b),"相手は動かない");
  assert.deepEqual(next.design.scene.cords.map(c=>c.route),workspace.design.scene.cords.map(c=>c.route),"経路は変えない");
});

test("くっついた部品はまとめて動き、外すと別々に戻る",()=>{
  const {workspace,a,b}=twoLoops();
  const tied=attachParts(workspace,a,b);
  assert.deepEqual(attachedParts(tied,a).sort(),[a,b].sort());
  assert.equal(resizable(tied,a),false,"くっついた部品だけの拡縮はしない");
  const moved=moveParts(tied,attachedParts(tied,a),[5,0,0],90,[20,0,0]);
  const {model}=validateWorkspace(moved);
  assert.ok(Math.abs(model.attachments[0].gap)<1e-6,"一緒に回すと固定が保たれる");
  const free=detachPart(moved,b);
  assert.equal(free.design.scene.attachments.length,0);
  assert.deepEqual(attachedParts(free,a),[a]);
  assert.throws(()=>detachPart(free,b),/くっついていません/);
  assert.throws(()=>attachParts(tied,a,b),/すでにくっついています/);
});

test("3本の束どうしでも外側の水引が接し、本数の変更は固定のある部品では止まる",()=>{
  const {workspace,a,b}=twoLoops();
  const bundled=offsetStrands(offsetStrands(workspace,a,3),b,3);
  const tied=attachParts(bundled,a,b);
  const {model}=validateWorkspace(tied);
  const tie=model.attachments[0];
  assert.ok(Math.abs(tie.gap)<1e-6);
  assert.ok(cordsOf(tied,a).includes(tie.cords[0])&&cordsOf(tied,b).includes(tie.cords[1]));
  const loopRadius=id=>Math.max(...model.strands.find(s=>s.id===id).points.map(p=>Math.hypot(p[0]-translation(tied,a)[0],p[1]-translation(tied,a)[1])));
  assert.equal(Math.max(...cordsOf(tied,a).map(loopRadius)),loopRadius(tie.cords[0]),"接するのは一番外側の水引");
  assert.match(strandState(tied,a).reason??"",/固定/,"固定のある部品は本数を変えない");
});

const maxTurn=points=>{
  let max=0;
  for(let i=1;i<points.length-1;i++){
    const u=points[i].map((v,k)=>v-points[i-1][k]), w=points[i+1].map((v,k)=>v-points[i][k]);
    const c=u.reduce((s,v,k)=>s+v*w[k],0)/Math.hypot(...u)/Math.hypot(...w);
    max=Math.max(max,Math.acos(Math.max(-1,Math.min(1,c))));
  }
  return max*180/Math.PI;
};

test("曲がりを「なめらか」にすると、同じだけ引いても曲がり目の角が小さい",async()=>{
  const seed=knotScene(await read("../../experiments/awaji/trace.json"),1);
  const placed=placeKnot(emptyWorkspace(),seed,"awaji",1,"あわじ結び",[0,0,0]);
  const [id]=cordsOf(placed.workspace,placed.instance);
  const end=freeEnds(placed.workspace,id).find(e=>e.endpoint==="end");
  // A long pull reaches the knot's last crossing, so only the profile can make the difference there.
  for(const distance of [12,60]){
    const offset=[0,distance,0];
    const turn=shape=>{
      const plans=planPulls(placed.workspace,[id],id,end,bendReach(shape,distance,2),16,shape);
      const {model}=validateWorkspace(applyPulls(placed.workspace,plans,offset));
      return maxTurn(model.strands[0].points);
    };
    const [sharp,standard,smooth]=bendShapes.map(s=>turn(s.key));
    assert.ok(sharp>standard&&standard>smooth,`${distance}: 鋭く ${sharp.toFixed(1)}° > 標準 ${standard.toFixed(1)}° > なめらか ${smooth.toFixed(1)}°`);
  }
  assert.equal(bendReach("smooth",0,2),2,"引き始めは最小の広がり");
});

test("直前の編集の置き換えは取り消しの段を増やさない",()=>{
  const history=createHistory("a");
  history.commit("b");
  history.replace("b2");
  assert.equal(history.current,"b2");
  history.undo();
  assert.equal(history.current,"a");
  assert.equal(history.canUndo,false);
});

test("描いた経路の角を丸めると3本とも同心の曲線になり、0%で元の角に戻る",()=>{
  const drawn=addPath(emptyWorkspace(),[[0,0,0],[20,30,0],[40,0,0]]);
  const work=offsetStrands(drawn.workspace,drawn.instance,3);
  const ids=cordsOf(work,drawn.instance);
  assert.deepEqual(cornerState(work,drawn.instance),{amount:0});
  const round=roundCorners(work,drawn.instance,.8);
  assert.deepEqual(cordsOf(round,drawn.instance),ids,"水引のIDと色を保つ");
  const {model}=validateWorkspace(round);
  const strands=ids.map(id=>model.strands.find(s=>s.id===id).points);
  for(const points of strands)assert.ok(maxTurn(points)<10,"角がなく、細かく曲がる");
  const apex=points=>points.reduce((a,p)=>p[1]>a[1]?p:a);
  const gaps=[apex(strands[0])[1]-apex(strands[1])[1],apex(strands[1])[1]-apex(strands[2])[1]];
  assert.ok(Math.abs(Math.abs(gaps[0])-Math.abs(gaps[1]))<.05,"隣との間隔が等しい");
  assert.equal(cornerState(round,drawn.instance).amount,.8);
  const back=roundCorners(round,drawn.instance,0);
  assert.deepEqual(back.design.scene.parts[0].paths,work.design.scene.parts[0].paths,"0%で描いたときの形に戻る");
  const more=roundCorners(roundCorners(round,drawn.instance,.3),drawn.instance,.8);
  assert.deepEqual(more.design.scene.parts[0].paths,round.design.scene.parts[0].paths,"何度変えても描いた角から計算する");
});

test("閉じた経路も全ての角が丸まり、結び・固定のある部品は角を変えない",async()=>{
  const square=addPath(emptyWorkspace(),[[0,0,0],[20,0,0],[20,20,0],[0,20,0]],"四角","#526655",true);
  const round=roundCorners(square.workspace,square.instance,1);
  const {model}=validateWorkspace(round);
  assert.ok(maxTurn(model.strands[0].points)<10);
  const seed=knotScene(await read("../../experiments/awaji/trace.json"),3);
  const knot=placeKnot(emptyWorkspace(),seed,"awaji",3,"あわじ結び",[0,0,0]);
  assert.equal(cornerState(knot.workspace,knot.instance),null);
  const {workspace,a,b}=twoLoops();
  const line=addPath(workspace,[[0,30,0],[10,40,0],[20,30,0]]);
  const tied=attachParts(line.workspace,line.instance,a);
  assert.match(cornerState(tied,line.instance).reason,/固定/);
  assert.throws(()=>roundCorners(tied,line.instance,.5),/固定/);
});
