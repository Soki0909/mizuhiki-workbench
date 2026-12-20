import {rotate,transformPoint} from "../../experiments/scene/format.mjs";

// An authored polyline can be pulled across consecutive spans while its joins
// and spans carrying registered crossings or fixations stay in place.
export function planPull(workspace,cordId,grab,reach,subdivisions){
  const {scene,joins=[]}=workspace.design;
  const cord=scene.cords.find(c=>c.id===cordId);
  if(!cord||joins.some(join=>join.cord===cordId))return null;
  const index=cord.route.findIndex(ref=>ref.instance===grab.instance&&ref.path===grab.path);
  const placement=scene.instances.find(item=>item.id===grab.instance);
  const part=scene.parts.find(item=>item.id===placement?.part);
  const path=part?.paths.find(item=>item.id===grab.path);
  if(index<0||!path||path.segments.length<3||path.segments.some(span=>span.kind!=="line")||
      scene.instances.some(item=>item!==placement&&item.part===part.id))return null;
  const at=path.segments.findIndex(span=>span.id===grab.segment);
  if(at<0||!(reach>0))return null;
  const points=[path.start,...path.segments.map(span=>span.to)];
  const distance=[0];
  for(let i=1;i<points.length;i++)distance.push(distance[i-1]+placement.scale*
    Math.hypot(...points[i].map((v,k)=>v-points[i-1][k])));
  const mid=distance[at]+(distance[at+1]-distance[at])*grab.parameter;
  let left=Math.max(0,mid-reach),right=Math.min(distance.at(-1),mid+reach);
  const crossings=item=>[item.over,item.under];
  const local=(part.crossings??[]).flatMap(crossings);
  const external=[...(scene.crossings??[]).flatMap(crossings),
    ...(scene.attachments??[]).flatMap(item=>[item.a,item.b])].filter(ref=>ref.instance===placement.id);
  const locked=new Set([...local,...external].filter(ref=>ref.path===path.id).map(ref=>ref.segment));
  if(locked.has(grab.segment))return null;
  for(const [i,span] of path.segments.entries()){
    if(!locked.has(span.id))continue;
    if(i<at)left=Math.max(left,distance[i+1]);
    if(i>at)right=Math.min(right,distance[i]);
  }
  const weights=distance.map(v=>{
    if(v<=left||v>=right)return 0;
    const t=v<mid?(v-left)/(mid-left):(right-v)/(right-mid);
    return t*t*(3-2*t);
  });
  const influence=weights[at]*(1-grab.parameter)+weights[at+1]*grab.parameter;
  if(influence<.7)return null;
  // Count the original samples before this placed path in the rendered cord.
  let first=0;
  for(const ref of cord.route.slice(0,index)){
    const owner=scene.instances.find(item=>item.id===ref.instance);
    const source=scene.parts.find(item=>item.id===owner.part).paths.find(item=>item.id===ref.path);
    for(const span of source.segments)first+=span.kind==="line"?1:subdivisions;
  }
  return {cord:cordId,part:part.id,path:path.id,placement,points,first,reverse:cord.route[index].reverse,
    weights:weights.map(value=>value/influence)};
}

export function pullPreview(plan,offset,strand){
  const touched=plan.points.map((point,i)=>transformPoint(point,plan.placement)
    .map((v,k)=>v+offset[k]*plan.weights[i]));
  if(plan.reverse)touched.reverse();
  return [...strand.points.slice(0,plan.first),...touched,...strand.points.slice(plan.first+touched.length)];
}

export function applyPull(workspace,plan,offset){
  const next=structuredClone(workspace);
  const part=next.design.scene.parts.find(item=>item.id===plan.part);
  const path=part.paths.find(item=>item.id===plan.path);
  const q=plan.placement.rotation;
  const delta=rotate(offset,[-q[0],-q[1],-q[2],q[3]]).map(v=>v/plan.placement.scale);
  for(const [i,span] of path.segments.entries()){
    if(plan.weights[i+1])span.to=span.to.map((v,k)=>v+delta[k]*plan.weights[i+1]);
  }
  part.provenance={kind:"authored",...(part.provenance?.source&&{source:part.provenance.source}),note:"連続区間の引き調整"};
  return next;
}
