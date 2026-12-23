import {rotate,transformPoint,valueAt} from "../../experiments/scene/format.mjs";

function lockedSpans(scene,part,instance,path){
  const crossingRefs=item=>[item.over,item.under];
  const local=(part.crossings??[]).flatMap(crossingRefs);
  const placed=[...(scene.crossings??[]).flatMap(crossingRefs),
    ...(scene.attachments??[]).flatMap(item=>[item.a,item.b])].filter(ref=>ref.instance===instance);
  return new Set([...local,...placed].filter(ref=>ref.path===path).map(ref=>ref.segment));
}

export function freeEnds(workspace,cordId){
  const {scene,joins=[]}=workspace.design;
  const cord=scene.cords.find(item=>item.id===cordId);
  if(!cord||cord.closed||joins.some(join=>join.cord===cordId))return [];
  return [cord.route[0],cord.route.at(-1)].flatMap((ref,end)=>{
    const placement=scene.instances.find(item=>item.id===ref.instance);
    const part=scene.parts.find(item=>item.id===placement?.part);
    const path=part?.paths.find(item=>item.id===ref.path);
    if(!path||
      scene.instances.some(item=>item!==placement&&item.part===part.id))return [];
    const last=Boolean(end)!==Boolean(ref.reverse), index=last?path.segments.length-1:0;
    const segment=path.segments[index];
    if(lockedSpans(scene,part,ref.instance,path.id).has(segment.id))return [];
    return [{cord:cordId,endpoint:last?"end":"start",instance:ref.instance,path:path.id,segment:segment.id,
      position:(index+.5)/path.segments.length,parameter:last?1:0,
      world:transformPoint(last?segment.to:path.start,placement)}];
  });
}

export function loopGrips(workspace,cordId){
  const {scene}=workspace.design;
  const cord=scene.cords.find(item=>item.id===cordId);
  if(!cord?.closed||cord.route.length!==1)return [];
  const ref=cord.route[0];
  const placement=scene.instances.find(item=>item.id===ref.instance);
  const part=scene.parts.find(item=>item.id===placement.part);
  const path=part.paths.find(item=>item.id===ref.path);
  if(path.segments.length!==4||path.segments.some(span=>span.kind!=="cubic")||
    scene.instances.some(item=>item!==placement&&item.part===part.id))return [];
  const locked=lockedSpans(scene,part,placement.id,path.id);
  // The three interior joins of the four arcs leave the closing seam untouched.
  return path.segments.slice(0,-1).flatMap((span,index)=>{
    if(locked.has(span.id)||locked.has(path.segments[index+1].id))return [];
    return [{cord:cordId,loop:true,instance:placement.id,path:path.id,segment:span.id,
      world:transformPoint(span.to,placement)}];
  });
}

function sampleCount(segments,subdivisions){
  return segments.reduce((count,span)=>count+(span.kind==="line"?1:subdivisions),0);
}

// An authored polyline can be pulled across consecutive spans while its joins
// and spans carrying registered crossings or fixations stay in place.
export function planPull(workspace,cordId,grab,reach,subdivisions,shape="standard"){
  const {scene,joins=[]}=workspace.design;
  const cord=scene.cords.find(c=>c.id===cordId);
  if(!cord||joins.some(join=>join.cord===cordId))return null;
  const index=cord.route.findIndex(ref=>ref.instance===grab.instance&&ref.path===grab.path);
  const placement=scene.instances.find(item=>item.id===grab.instance);
  const part=scene.parts.find(item=>item.id===placement?.part);
  const path=part?.paths.find(item=>item.id===grab.path);
  if(index<0||!path||
      scene.instances.some(item=>item!==placement&&item.part===part.id))return null;
  if(grab.endpoint&&!freeEnds(workspace,cordId).some(end=>end.endpoint===grab.endpoint&&
    end.instance===grab.instance&&end.path===grab.path&&end.segment===grab.segment&&end.parameter===grab.parameter))return null;
  const at=path.segments.findIndex(span=>span.id===grab.segment);
  if(at<0||!(reach>0))return null;
  const curved=path.segments.some(span=>span.kind!=="line");
  if(!grab.endpoint&&!grab.loop&&(curved||path.segments.length<3))return null;
  // Count the original samples before this placed path in the rendered cord.
  let first=0;
  for(const ref of cord.route.slice(0,index)){
    const owner=scene.instances.find(item=>item.id===ref.instance);
    const source=scene.parts.find(item=>item.id===owner.part).paths.find(item=>item.id===ref.path);
    first+=sampleCount(source.segments,subdivisions);
  }
  const base={cord:cordId,part:part.id,path:path.id,placement,first,reverse:cord.route[index].reverse};
  if(grab.loop){
    if(!loopGrips(workspace,cordId).some(grip=>grip.instance===grab.instance&&grip.path===grab.path&&grip.segment===grab.segment))return null;
    const curves=[
      {at,start:path.segments[at-1]?.to??path.start,span:path.segments[at],end:true,steps:subdivisions},
      {at:at+1,start:path.segments[at].to,span:path.segments[at+1],end:false,steps:subdivisions}
    ];
    return {...base,first:(base.reverse?path.segments.length-at-2:at)*subdivisions,curves};
  }
  if(curved){
    const span=path.segments[at];
    const preceding=base.reverse?path.segments.slice(at+1):path.segments.slice(0,at);
    return {...base,first:first+sampleCount(preceding,subdivisions),
      curves:[{at,start:path.segments[at-1]?.to??path.start,span,end:grab.endpoint==="end",
        steps:span.kind==="line"?1:subdivisions}]};
  }
  const points=[path.start,...path.segments.map(span=>span.to)];
  const distance=[0];
  for(let i=1;i<points.length;i++)distance.push(distance[i-1]+placement.scale*
    Math.hypot(...points[i].map((v,k)=>v-points[i-1][k])));
  const mid=distance[at]+(distance[at+1]-distance[at])*grab.parameter;
  let left=Math.max(0,mid-reach),right=Math.min(distance.at(-1),mid+reach);
  const locked=lockedSpans(scene,part,placement.id,path.id);
  if(locked.has(grab.segment))return null;
  for(const [i,span] of path.segments.entries()){
    if(!locked.has(span.id))continue;
    if(i<at)left=Math.max(left,distance[i+1]);
    if(i>at)right=Math.min(right,distance[i]);
  }
  const ease=bendEase(shape,Boolean(grab.endpoint));
  const weights=distance.map(v=>{
    if(grab.endpoint&&v===mid)return 1;
    if(v<=left||v>=right)return 0;
    return ease(v<mid?(v-left)/(mid-left):(right-v)/(right-mid));
  });
  const influence=weights[at]*(1-grab.parameter)+weights[at+1]*grab.parameter;
  if(influence<.7)return null;
  return {...base,points,weights:weights.map(value=>value/influence)};
}

// Match only nearby portions of the same placement and similar route progress.
// This keeps a companion strand on the intended arm when a knot overlaps itself.
function companionGrab(workspace,cordId,grab,reach){
  const {scene}=workspace.design;
  const cord=scene.cords.find(item=>item.id===cordId);
  const ref=cord?.route.find(item=>item.instance===grab.instance);
  const placement=scene.instances.find(item=>item.id===ref?.instance);
  const part=scene.parts.find(item=>item.id===placement?.part);
  const path=part?.paths.find(item=>item.id===ref?.path);
  if(!path||path.segments.some(span=>span.kind!=="line"))return null;
  const count=path.segments.length;
  let nearest=reach*.3, matched=null;
  for(const [i,span] of path.segments.entries()){
    if(Math.abs((i+.5)/count-grab.position)>.07+1/count)continue;
    const from=transformPoint(path.segments[i-1]?.to??path.start,placement);
    const to=transformPoint(span.to,placement);
    const vector=to.map((v,k)=>v-from[k]);
    const delta=grab.world.map((v,k)=>v-from[k]);
    const projection=vector.reduce((sum,v,k)=>sum+v*delta[k],0)/vector.reduce((sum,v)=>sum+v*v,0);
    const parameter=Math.max(.002,Math.min(.998,projection));
    const gap=Math.hypot(...vector.map((v,k)=>delta[k]-v*parameter));
    if(gap<nearest){
      nearest=gap;
      matched={...grab,path:path.id,segment:span.id,parameter};
    }
  }
  return matched;
}

// The same handle on a parallel lane: the same end, or the same rim join of the loop.
function matchingGrip(workspace,cordId,grab){
  if(grab.endpoint)return freeEnds(workspace,cordId).find(end=>end.endpoint===grab.endpoint)??null;
  return loopGrips(workspace,cordId).find(grip=>grip.segment===grab.segment)??null;
}

/**
 * 曲がり: how far along the cord a pull spreads, as a multiple of how far it was pulled.
 * A short spread bends sharply where the moved part meets the rest; a long one bends gently.
 */
export const bendShapes=[
  {key:"sharp",label:"鋭く",spread:.6},
  {key:"standard",label:"標準",spread:1.4},
  {key:"smooth",label:"なめらか",spread:2.6}
];
/**
 * The profile of a pull from where the cord stays (t=0) to where it is held (t=1). Every profile
 * leaves the fixed side along its tangent. 鋭く bends close to that side and carries the rest
 * rigidly; なめらか on a free end bends evenly all the way (a parabola) and lets the end turn.
 */
export function bendEase(shape,end){
  const smoothstep=t=>t*t*(3-2*t);
  if(shape==="smooth"&&end)return t=>t*t;
  if(shape==="sharp")return t=>smoothstep(Math.min(1,t/.5));
  return smoothstep;
}
export function bendReach(shape,distance,minimum){
  const spread=(bendShapes.find(item=>item.key===shape)??bendShapes[1]).spread;
  return Math.max(minimum,spread*distance);
}

export function planPulls(workspace,ids,held,grab,reach,subdivisions,shape="standard"){
  const plans=[];
  for(const cord of [held,...ids.filter(id=>id!==held)]){
    const target=cord===held?grab:grab.endpoint||grab.loop?matchingGrip(workspace,cord,grab):companionGrab(workspace,cord,grab,reach);
    const plan=target&&planPull(workspace,cord,target,reach,subdivisions,shape);
    if(!plan)return null;
    plans.push(plan);
  }
  return plans;
}

function localOffset(placement,offset){
  const [x,y,z,w]=placement.rotation;
  return rotate(offset,[-x,-y,-z,w]).map(v=>v/placement.scale);
}

function moveSpanEnd({start,span,end},delta){
  const move=point=>point.map((v,k)=>v+delta[k]);
  const edited={...span,to:end?move(span.to):span.to};
  if(span.kind==="cubic"){
    // Move the adjacent control with the tip to keep its tangent.
    edited.controls=end?[span.controls[0],move(span.controls[1])]:[move(span.controls[0]),span.controls[1]];
  }
  return {start:end?start:move(start),span:edited};
}

export function pullPreview(plan,offset,strand){
  let touched;
  if(plan.curves){
    const delta=localOffset(plan.placement,offset);
    touched=[];
    for(const curve of plan.curves){
      const {start,span}=moveSpanEnd(curve,delta), {steps}=curve;
      if(!touched.length)touched.push(transformPoint(start,plan.placement));
      for(let step=1;step<=steps;step++)touched.push(transformPoint(valueAt(start,span,step/steps),plan.placement));
    }
  }else{
    touched=plan.points.map((point,i)=>transformPoint(point,plan.placement)
      .map((v,k)=>v+offset[k]*plan.weights[i]));
  }
  if(plan.reverse)touched.reverse();
  return [...strand.points.slice(0,plan.first),...touched,...strand.points.slice(plan.first+touched.length)];
}

export function applyPulls(workspace,plans,offset){
  const next=structuredClone(workspace);
  for(const plan of plans){
    const part=next.design.scene.parts.find(item=>item.id===plan.part);
    const path=part.paths.find(item=>item.id===plan.path);
    const delta=localOffset(plan.placement,offset);
    if(plan.curves){
      for(const curve of plan.curves){
        const {start,span}=moveSpanEnd(curve,delta);
        if(curve.at===0&&!curve.end)path.start=start;
        path.segments[curve.at]=structuredClone(span);
      }
    }else{
      if(plan.weights[0])path.start=path.start.map((v,k)=>v+delta[k]*plan.weights[0]);
      for(const [i,span] of path.segments.entries()){
        if(plan.weights[i+1])span.to=span.to.map((v,k)=>v+delta[k]*plan.weights[i+1]);
      }
    }
    // A pulled knot keeps its type, so its count can still be changed (rebuilt from the type).
    const {source,template,count}=part.provenance??{};
    part.provenance={kind:"authored",...(source&&{source}),...(template&&{template,count}),note:"連続区間の引き調整"};
  }
  return next;
}
