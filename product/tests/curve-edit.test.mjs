import test from "node:test";
import assert from "node:assert/strict";
import {emptyWorkspace,validateWorkspace,addLoop,addPath,attachParts} from "../src/domain.mjs";
import {offsetStrands,roundCorners} from "../src/strands.mjs";
import {curveState,setCurve,setHandle,setSmooth,insertNode,removeNode,moveNode,centreFromNodes,toLocal} from "../src/curve.mjs";
import {valueAt} from "../../experiments/scene/format.mjs";

const strandsOf=(work,instance)=>{
  const {model}=validateWorkspace(work);
  const ids=new Set(work.design.scene.cords.filter(c=>c.route[0].instance===instance).map(c=>c.id));
  return model.strands.filter(s=>ids.has(s.id));
};
const near=(a,b,eps=1e-6)=>a.every((v,i)=>Math.abs(v-b[i])<eps);

function drawn(count=3){
  const added=addPath(emptyWorkspace(),[[0,0,0],[20,0,0],[20,20,0]]);
  return {workspace:count>1?offsetStrands(added.workspace,added.instance,count):added.workspace,instance:added.instance};
}

test("描いた経路の点は描いた角そのもので、取っ手は出ていない",()=>{
  const {workspace,instance}=drawn();
  const state=curveState(workspace,instance);
  assert.equal(state.closed,false);
  assert.equal(state.reason,undefined);
  assert.deepEqual(state.nodes.map(n=>n.p.map(v=>Math.round(v))),[[0,0,0],[20,0,0],[20,20,0]]);
  assert.ok(state.nodes.every(n=>!n.smooth&&n.in.every(v=>v===0)&&n.out.every(v=>v===0)));
});

test("角をなめらかにして取っ手を動かすと、3本とも同じ間隔のまま曲線になり、水引のIDと色は保たれる",()=>{
  const {workspace,instance}=drawn();
  const before=workspace.design.scene.cords.filter(c=>c.route[0].instance===instance).map(({id,color})=>({id,color}));
  let {nodes}=curveState(workspace,instance);
  nodes=setSmooth(nodes,false,1,true);
  assert.ok(nodes[1].smooth);
  assert.ok(Math.abs(nodes[1].in[0]+nodes[1].out[0])<1e-9&&Math.abs(nodes[1].in[1]+nodes[1].out[1])<1e-9,"なめらかな点の取っ手は一直線");
  // Drag the outgoing handle: the incoming one turns to stay in line and keeps its own length.
  const inLength=Math.hypot(...nodes[1].in);
  nodes=setHandle(nodes,1,"out",[0,10,0]);
  assert.ok(near(nodes[1].in,[0,-inLength,0]));
  const next=setCurve(workspace,instance,nodes);
  const after=next.design.scene.cords.filter(c=>c.route[0].instance===instance).map(({id,color})=>({id,color}));
  assert.deepEqual(after,before);
  const part=next.design.scene.parts.find(p=>p.id===instance);
  assert.ok(part.paths.every(p=>p.segments.length>10&&p.segments.every(s=>s.kind==="line")),"曲線は細かな線で持ち、どこでも引ける");
  assert.equal(part.provenance.curve.nodes.length,3,"編集した点は記録に残る");
  assert.deepEqual(curveState(next,instance).nodes.map(n=>n.smooth),[false,true,false],"点の種類は保存して戻る");
  // Lanes stay apart by about the same pitch along the whole curve.
  const [a,b,c]=strandsOf(next,instance);
  const gap=(p,q)=>Math.min(...q.points.map(x=>Math.hypot(...x.map((v,i)=>v-p[i]))));
  const gaps=b.points.filter((_,i)=>i%5===0).flatMap(p=>[gap(p,a),gap(p,c)]);
  assert.ok(Math.max(...gaps)-Math.min(...gaps)<.25*Math.max(...gaps),"レーンの間隔がほぼ一定: "+gaps.map(v=>v.toFixed(2)));
});

test("角の丸みを付けた経路は、丸みの両端の点として編集でき、形は変わらない",()=>{
  const {workspace,instance}=drawn(1);
  const rounded=roundCorners(workspace,instance,.6);
  const {nodes}=curveState(rounded,instance);
  assert.equal(nodes.length,4,"始点・丸みの両端・終点");
  const centre=centreFromNodes(nodes,false);
  const arc=centre.segments[1];
  assert.equal(arc.kind,"cubic");
  // The cubic stays on the circle of the rounded corner within 0.1% of its radius.
  const t=.6*20/2, radius=t, middle=valueAt(centre.segments[0].to,arc,.5);
  assert.ok(Math.abs(Math.hypot(middle[0]-(20-radius),middle[1]-radius)-radius)<radius*1e-3);
  const next=setCurve(rounded,instance,nodes);
  assert.equal(next.design.scene.parts.find(p=>p.id===instance).provenance.corners,undefined,"角の記録は点に置き換わる");
});

test("点の追加は形を変えず、削除と移動もでき、輪は3点未満にならない",()=>{
  const loop=addLoop(emptyWorkspace(),[0,0,0],10);
  const state=curveState(loop.workspace,loop.instance);
  assert.equal(state.closed,true);
  assert.equal(state.nodes.length,4);
  assert.ok(state.nodes.every(n=>n.smooth),"輪の4点はなめらか");
  const before=centreFromNodes(state.nodes,true);
  const added=insertNode(state.nodes,true,0,.5);
  assert.equal(added.length,5);
  const after=centreFromNodes(added,true);
  assert.ok(near(valueAt(after.start,after.segments[0],1),valueAt(before.start,before.segments[0],.5)),"追加した点は元の曲線の上");
  assert.ok(near(valueAt(after.segments[0].to,after.segments[1],.5),valueAt(before.start,before.segments[0],.75)),"後ろ半分の形も同じ");
  const moved=moveNode(added,1,[0,5,0]);
  const next=setCurve(loop.workspace,loop.instance,moved);
  validateWorkspace(next);
  const three=removeNode(state.nodes,true,0);
  assert.equal(three.length,3);
  assert.throws(()=>removeNode(three,true,0),/3つ以上/);
});

test("重なった点、固定のある部品、結びの型は編集しない",()=>{
  const {workspace,instance}=drawn(1);
  const {nodes}=curveState(workspace,instance);
  assert.throws(()=>setCurve(workspace,instance,moveNode(nodes,1,[-20,0,0])),/重なって/);
  const other=addLoop(workspace,[60,0,0],8);
  const tied=attachParts(other.workspace,instance,other.instance);
  assert.match(curveState(tied,instance).reason,/固定/);
  assert.throws(()=>setCurve(tied,instance,nodes),/固定/);
});

test("回して縮めた部品でも、画面上の移動量を部品の単位に直せる",()=>{
  const half=Math.SQRT1_2;
  const placement={translation:[5,0,0],rotation:[0,0,half,half],scale:2};
  assert.ok(near(toLocal(placement,[0,4,0]),[2,0,0]),"90°回した部品で上へ4は、部品の単位で右へ2");
});

test("沿わせると、相手の押した位置で向きをそろえて接する",()=>{
  const first=addPath(emptyWorkspace(),[[0,0,0],[30,0,0]]);
  const second=addPath(first.workspace,[[0,20,0],[20,40,0]]);
  const {workspace}=second, a=second.instance, b=first.instance;
  const touch=attachParts(workspace,a,b,{at:[15,0,0]});
  const along=attachParts(workspace,a,b,{at:[15,0,0],style:"along"});
  for(const work of [touch,along]){
    const {model}=validateWorkspace(work);
    assert.ok(Math.abs(model.attachments[0].gap)<1e-6,"接する");
  }
  const tie=along.design.scene.attachments[0];
  assert.ok(Math.abs(tie.b.t-.5)<.13,"押した位置（相手の中ほど）で固定する: t="+tie.b.t);
  const strand=validateWorkspace(along).model.strands.find(s=>s.id===along.design.scene.cords.find(c=>c.route[0].instance===a).id);
  const [p,q]=[strand.points[0],strand.points.at(-1)];
  assert.ok(Math.abs(p[1]-q[1])<1e-6,"沿わせた経路は相手と平行（水平）");
  assert.ok(p[1]>0,"元の側（上側）に沿う");
  assert.throws(()=>attachParts(workspace,a,b,{style:"glue"}),/くっつけ方/);
});

test("引いて細かな線になった経路も、主な点だけを編集できる",()=>{
  const {workspace,instance}=drawn(1);
  let {nodes}=curveState(workspace,instance);
  const curved=setCurve(workspace,instance,setHandle(setSmooth(nodes,false,1,true),1,"out",[0,8,0]));
  const part=curved.design.scene.parts.find(p=>p.id===instance);
  // As 引く leaves it: a dense polyline without the point record.
  const {curve,...rest}=part.provenance;
  part.provenance=rest;
  const state=curveState(curved,instance);
  assert.ok(state.nodes.length>=3&&state.nodes.length<=8,"点は少数: "+state.nodes.length);
  assert.ok(state.nodes.some(n=>n.smooth),"緩やかな曲がりはなめらかな点");
});

test("沿わせるときは、相手に重ならない向きと側を選ぶ",()=>{
  // An L-shaped path pressed against the middle of a straight one: laying its near corner along
  // would push its other arm through the target, so a free end is laid along instead.
  const first=addPath(emptyWorkspace(),[[0,0,0],[60,0,0]]);
  const second=addPath(first.workspace,[[20,30,0],[40,10,0],[40,40,0]]);
  const {workspace}=second, a=second.instance, b=first.instance;
  const along=attachParts(workspace,a,b,{at:[30,0,0],style:"along"});
  const {model}=validateWorkspace(along);
  assert.ok(Math.abs(model.attachments[0].gap)<1e-6,"接する");
  const [mine,target]=[a,b].map(id=>model.strands.find(s=>s.id===along.design.scene.cords.find(c=>c.route[0].instance===id).id));
  const clearance=Math.min(...mine.points.map(p=>Math.min(...target.points.map(q=>Math.hypot(p[0]-q[0],p[1]-q[1])))));
  assert.ok(clearance>.9*.9,"どこも相手に食い込まない: "+clearance.toFixed(2));
});
