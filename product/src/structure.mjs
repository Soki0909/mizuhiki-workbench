import {transformPoint, tangentAt, rotate, valueAt} from "../../experiments/scene/format.mjs";
import {sculptDesignPoints} from "../../experiments/scene/design-sculpt.mjs";
import {requireExplicitRoutes} from "./domain.mjs";

export const directions = {z:[0,0,1], "-z":[0,0,-1], y:[0,1,0], "-y":[0,-1,0], x:[1,0,0], "-x":[-1,0,0]};
const axes=["x","y","z"];
const tolerance=1e-5;
const clamp=t=>Math.max(0,Math.min(1,t));
const cross=(ax,ay,bx,by)=>ax*by-ay*bx;
const describe=(segment,t)=>({instance:segment.instance.id,path:segment.path,segment:segment.data.id,t});
const segmentKey=anchor=>[anchor.instance,anchor.path,anchor.segment].join("/");
const near=(a,b)=>segmentKey(a)===segmentKey(b)&&Math.abs(a.t-b.t)<1e-4;
const position=(span,t)=>transformPoint(valueAt(span.start,span.data,t),span.instance);
const velocity=(span,t)=>rotate(tangentAt(span.start,span.data,t),span.instance.rotation)
  .map(x=>x*span.instance.scale*(span.data.kind==="cubic"?3:1));

function spans(scene, id) {
  const cord=scene.cords.find(c=>c.id===id);
  if(!cord)throw new Error("水引を選択してください。");
  return cord.route.flatMap(ref=>{
    const instance=scene.instances.find(i=>i.id===ref.instance);
    const path=scene.parts.find(p=>p.id===instance?.part)?.paths.find(p=>p.id===ref.path);
    if(!path) throw new Error("交差を探す区間の参照がありません。");
    return path.segments.map((data,i)=>({instance,path:path.id,data,start:i?path.segments[i-1].to:path.start}));
  });
}

function samples(span, a, b) {
  const steps=span.data.kind==="line"?1:10;
  const points=Array.from({length:steps+1},(_,i)=>position(span,i/steps));
  const control=[span.start,...(span.data.controls??[]),span.data.to].map(p=>transformPoint(p,span.instance));
  const min=axis=>Math.min(...control.map(p=>p[axis]));
  const max=axis=>Math.max(...control.map(p=>p[axis]));
  return {span,steps,points,rect:[min(a),min(b),max(a),max(b)]};
}
const overlap=(x,y)=>x[0]<=y[2]&&y[0]<=x[2]&&x[1]<=y[3]&&y[1]<=x[3];

function solve(left,right,t,u,x,y){
  for(let i=0;i<10;i++){
    const a=position(left,t),b=position(right,u);
    const dx=a[x]-b[x],dy=a[y]-b[y];
    const va=velocity(left,t),vb=velocity(right,u);
    const div=cross(va[x],va[y],vb[x],vb[y]);
    if(Math.abs(div)<1e-10)return null;
    if(Math.hypot(dx,dy)<tolerance*.05)return {a,b,t,u};
    t-=cross(dx,dy,vb[x],vb[y])/div;
    u-=cross(dx,dy,va[x],va[y])/div;
    if(t<-tolerance||t>1+tolerance||u<-tolerance||u>1+tolerance)return null;
    t=clamp(t);u=clamp(u);
  }
  return null;
}

export function findCrossings(workspace, first, second, direction="z"){
  requireExplicitRoutes(workspace);
  const axis=directions[direction];
  if(!axis) throw new Error("投影方向を指定してください。");
  const n=axes.indexOf(direction.at(-1)),[x,y]=[0,1,2].filter(i=>i!==n);
  const scene=workspace.design.scene, self=first===second;
  const left=spans(scene,first).map(s=>samples(s,x,y));
  const right=self?left:spans(scene,second).map(s=>samples(s,x,y));
  if(left.length*right.length>1_500_000)throw new Error("交差検索の範囲が広すぎます。経路を分けて検索してください。");
  const matches=[];
  for(const [a,p] of left.entries()){
    for(let b=self?a:0;b<right.length;b++){
      const q=right[b];
      if(!overlap(p.rect,q.rect))continue;
      for(let i=0;i<p.steps;i++){
        for(let j=0;j<q.steps;j++){
          if(self&&a===b&&j<=i+1)continue;
          const A=p.points[i],B=q.points[j],A1=p.points[i+1],B1=q.points[j+1];
          const rx=A1[x]-A[x],ry=A1[y]-A[y],sx=B1[x]-B[x],sy=B1[y]-B[y];
          const div=cross(rx,ry,sx,sy),dx=B[x]-A[x],dy=B[y]-A[y];
          if(Math.abs(div)<1e-10)continue;
          const t=cross(dx,dy,sx,sy)/div,u=cross(dx,dy,rx,ry)/div;
          if(t<0||t>1||u<0||u>1)continue;
          const hit=solve(p.span,q.span,(i+t)/p.steps,(j+u)/q.steps,x,y);
          if(!hit)continue;
          const difference=(hit.a[n]-hit.b[n])*axis[n];
          if(Math.abs(difference)<tolerance)continue;
          const over=describe(difference>0?p.span:q.span,difference>0?hit.t:hit.u);
          const under=describe(difference>0?q.span:p.span,difference>0?hit.u:hit.t);
          const duplicate=matches.some(c=>c.over.instance===over.instance&&c.under.instance===under.instance&&
            Math.hypot(...c.point.map((v,k)=>v-hit.a[k]))<1e-4);
          if(!duplicate)matches.push({over,under,axis,firstOver:difference>0,point:hit.a,depth:Math.abs(difference)});
          if(matches.length>120)throw new Error("交差候補が120箇所を超えています。短い経路に分けて選択してください。");
        }
      }
    }
  }
  return matches;
}

export function flipRegisteredCrossing(workspace,id,compiled){
  requireExplicitRoutes(workspace);
  const original=workspace.design.scene.crossings?.find(c=>c.id===id);
  const evidence=compiled.model.crossings.find(c=>c.id===id);
  if(!original||!evidence)throw new Error("登録した編集可能な交差を選択してください。");
  const above=compiled.model.strands.find(c=>c.id===evidence.over.cord);
  const below=compiled.model.strands.find(c=>c.id===evidence.under.cord);
  if(!above||!below||above.id===below.id)throw new Error("自己交差は、局所の形を指定してから交差を再登録してください。");
  const component=original.axis.findIndex(value=>Math.abs(value)===1);
  if(component<0)throw new Error("軸に沿って登録した交差を選択してください。");
  const t=original.over.t;
  if(t<1e-4||t>1-1e-4)throw new Error("区間の端にある交差は、交差を解除し別の区間で経路を調整してください。");
  const unloaded=removeRelation(workspace,"crossings",id);
  const clear=above.radius+below.radius+Math.max((above.radius+below.radius)*.3,evidence.gap);
  const offset=original.axis.map(x=>-x*(evidence.depth+clear));
  const changed=sculptDesignPoints(unloaded.design,[{...original.over,offset}]);
  if(changed.status!=="applied")throw new Error("選んだ区間で交差を反転すると形状・固定・材料条件を維持できません。変形できる区間を広げてください。");
  const candidate={...unloaded,design:changed.document};
  const direction=(original.axis[component]<0?"-":"")+axes[component];
  const target=findCrossings(candidate,above.id,below.id,direction).filter(hit=>
    !hit.firstOver&&Math.hypot(...hit.point.map((x,i)=>i===component?0:x-evidence.over.point[i]))<tolerance);
  if(target.length!==1)throw new Error("反転後の交差位置を一意に特定できません。元の形を保持しました。");
  const {over,under,axis}=target[0];
  candidate.design.scene.crossings.push({id,axis,over,under});
  return candidate;
}

export function reversePassage(workspace,id){
  requireExplicitRoutes(workspace);
  const next=structuredClone(workspace), passage=next.design.passages?.find(x=>x.id===id);
  if(!passage)throw new Error("登録した通過を選択してください。");
  passage.direction=-passage.direction;
  return next;
}

export function registeredCrossing(workspace,{over,under}){
  const {scene}=workspace.design;
  const same=(a,b)=>(near(a,over)&&near(b,under))||(near(a,under)&&near(b,over));
  if(scene.crossings?.some(c=>same(c.over,c.under)))return "scene";
  for(const placement of scene.instances){
    const part=scene.parts.find(p=>p.id===placement.part);
    if(part?.crossings?.some(c=>same({...c.over,instance:placement.id},{...c.under,instance:placement.id})))return "part";
  }
  return null;
}

export function recordCrossing(workspace, hit){
  requireExplicitRoutes(workspace);
  const registered=registeredCrossing(workspace,hit);
  if(registered)throw new Error(registered==="scene"?"この交差は記録済みです。":"この交差は資産の構造として記録済みです。");
  const next=structuredClone(workspace), scene=next.design.scene;
  const {over,under,axis}=hit;
  scene.crossings??=[];
  let seq=1;
  while(scene.crossings.some(x=>x.id==="cross-"+seq))seq++;
  scene.crossings.push({id:"cross-"+seq,axis,over,under});
  return next;
}

export function recordPassage(workspace,rim,traveler,direction){
  requireExplicitRoutes(workspace);
  const axis=directions[direction];
  const next=structuredClone(workspace), cords=next.design.scene.cords;
  if(!axis||!cords.find(c=>c.id===rim)?.closed||cords.find(c=>c.id===traveler)?.closed!==false)
    throw new Error("閉じた輪と、始端・終端のある水引を指定してください。");
  next.design.passages??=[];
  if(next.design.passages.some(p=>p.rim===rim&&p.traveler===traveler))
    throw new Error("その輪と経路の通過は記録済みです。");
  let i=1;
  while(next.design.passages.some(p=>p.id==="thread-"+i))i++;
  next.design.passages.push({id:"thread-"+i,rim,traveler,axis,direction:1});
  return next;
}

export function removeRelation(workspace,kind,id) {
  requireExplicitRoutes(workspace);
  const next=structuredClone(workspace);
  const holder=kind==="crossings"?next.design.scene:next.design;
  if(!["crossings","passages"].includes(kind)||!holder[kind]?.some(x=>x.id===id))
    throw new Error("編集できる関係を選んでください。");
  holder[kind]=holder[kind].filter(x=>x.id!==id);
  return next;
}
