// 点を編集: Bézier editing of an authored path's centre line, as in a drawing tool. Each point
// (anchor) has an incoming and an outgoing handle; a smooth point keeps its two handles in line,
// a corner point lets them turn independently. The lanes of the bundle follow the centre line, so
// every physical cord keeps its ID and colour while its shape changes.
import {transformPoint,rotate,valueAt} from "../../experiments/scene/format.mjs";
import {strandState,placementParts,centrePath,planeNormal,offsetPath,replaceLanes,laneOf} from "./strands.mjs";

export const maxNodes=64;
const fail=message=>{throw new Error(message);};
const add=(a,b)=>a.map((v,i)=>v+b[i]), sub=(a,b)=>a.map((v,i)=>v-b[i]), mul=(a,k)=>a.map(v=>v*k);
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0), len=a=>Math.hypot(...a);
const unit=a=>{const l=len(a);return l>1e-12?mul(a,1/l):null;};
const lerp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const zero=[0,0,0];
const node=(p,{in:before=zero,out:after=zero,smooth=false}={})=>({p:[...p],in:[...before],out:[...after],smooth});
const flat=v=>len(v)<1e-9;

/** Corners as drawn, with a 角の丸み arc turned into the Bézier handles of its two ends. */
function nodesFromCorners({points,closed,amount=0}){
  const n=points.length, nodes=[];
  const corner=i=>{
    const p=points[i], a=points[(i-1+n)%n], b=points[(i+1)%n];
    const inDir=unit(sub(p,a)), outDir=unit(sub(b,p));
    const turn=inDir&&outDir?Math.acos(Math.max(-1,Math.min(1,dot(inDir,outDir)))):0;
    if(!(amount>0)||turn<1e-3)return [node(p)];
    const t=amount*Math.min(len(sub(p,a)),len(sub(b,p)))/2, radius=t/Math.tan(turn/2);
    // A cubic close to the circular arc: handle length 4/3·tan(θ/4)·r.
    const k=4/3*Math.tan(turn/4)*radius;
    return [node(sub(p,mul(inDir,t)),{out:mul(inDir,k),smooth:true}),node(add(p,mul(outDir,t)),{in:mul(outDir,-k),smooth:true})];
  };
  for(let i=0;i<n;i++)nodes.push(...(!closed&&(i===0||i===n-1)?[node(points[i])]:corner(i)));
  // Two arcs that meet at a side's midpoint share one point.
  const merged=[];
  for(const item of nodes){
    const last=merged.at(-1);
    if(last&&len(sub(item.p,last.p))<1e-9){last.out=item.out;last.smooth=last.smooth||item.smooth;}
    else merged.push(item);
  }
  if(closed&&merged.length>1&&len(sub(merged[0].p,merged.at(-1).p))<1e-9){
    const tail=merged.pop();merged[0].in=tail.in;
  }
  return merged;
}

/** Ramer–Douglas–Peucker: the few points that keep a dense polyline within `tolerance`. */
function simplify(points,tolerance){
  const keep=new Set([0,points.length-1]);
  const split=(from,to)=>{
    const axis=sub(points[to],points[from]), length=len(axis);
    let far=-1, worst=tolerance;
    for(let i=from+1;i<to;i++){
      const v=sub(points[i],points[from]);
      const d=length>1e-12?len(sub(v,mul(axis,dot(v,axis)/(length*length)))):len(v);
      if(d>worst){worst=d;far=i;}
    }
    if(far<0)return;
    keep.add(far);split(from,far);split(far,to);
  };
  split(0,points.length-1);
  return points.filter((_,i)=>keep.has(i));
}

/** Smooth handles (Catmull–Rom) at gentle turns, corners at sharp ones. */
function fitNodes(points,closed){
  const n=points.length, nodes=points.map(p=>node(p));
  nodes.forEach((item,i)=>{
    if(!closed&&(i===0||i===n-1))return;
    const prev=points[(i-1+n)%n], after=points[(i+1)%n];
    const a=unit(sub(item.p,prev)), b=unit(sub(after,item.p));
    if(!a||!b||dot(a,b)<Math.cos(Math.PI*40/180))return;
    const direction=unit(sub(after,prev));
    item.in=mul(direction,-len(sub(item.p,prev))/3);
    item.out=mul(direction,len(sub(after,item.p))/3);
    item.smooth=true;
  });
  return nodes;
}

/** The points of a centre line made of lines and cubics. */
function nodesFromPath(centre,closed){
  let anchors=[centre.start,...centre.segments.map(s=>s.to)];
  if(centre.segments.length>12&&centre.segments.every(s=>s.kind==="line")){
    // A dense polyline (after 引く): offer its few main points, with smooth handles where it bends gently.
    const size=Math.max(...anchors.map(p=>len(sub(p,anchors[0]))));
    let fewer=simplify(anchors,size*.015);
    if(closed)fewer=fewer.slice(0,-1);
    return fitNodes(fewer,closed);
  }
  if(closed)anchors.pop();
  const nodes=anchors.map(p=>node(p));
  centre.segments.forEach((s,i)=>{
    if(s.kind!=="cubic")return;
    const j=(i+1)%nodes.length;
    nodes[i].out=sub(s.controls[0],nodes[i].p);
    nodes[j].in=sub(s.controls[1],nodes[j].p);
  });
  for(const item of nodes){
    const a=unit(item.in), b=unit(item.out);
    item.smooth=Boolean(a&&b&&dot(a,b)<-.999);
  }
  return nodes;
}

/**
 * What 点を編集 may do for a placement: its points, or a reason it cannot.
 * @returns {{nodes:object[],closed:boolean,reason?:string}|null}
 */
export function curveState(workspace,instance){
  const state=strandState(workspace,instance);
  if(!state||state.kind!=="path")return null;
  const {scene,part}=placementParts(workspace,instance);
  const closed=Boolean(scene.cords.find(c=>c.route[0]?.instance===instance)?.closed);
  const {curve,corners}=part.provenance??{};
  const nodes=curve?curve.nodes.map(item=>node(item.p,item)):corners?nodesFromCorners(corners):nodesFromPath(centrePath(part.paths),closed);
  const reason=state.reason??(
    (part.crossings??[]).length||(scene.attachments??[]).some(a=>[a.a,a.b].some(r=>r.instance===instance))?
      "交差や固定を登録した部品は、点を編集できません。固定は「外す」で解除できます。":
    nodes.length>maxNodes?"点が多すぎるため、この部品は点を編集できません。":undefined);
  return {nodes,closed,...(reason&&{reason})};
}

/** The centre line through the points: a cubic where a handle is out, a line where both are in. */
export function centreFromNodes(nodes,closed){
  const count=closed?nodes.length:nodes.length-1;
  if(nodes.length<(closed?3:2))fail(closed?"輪には点が3つ以上必要です。":"経路には点が2つ以上必要です。");
  const segments=[];
  for(let i=0;i<count;i++){
    const a=nodes[i], b=nodes[(i+1)%nodes.length];
    if(len(sub(b.p,a.p))<1e-6)fail("点が重なっています。少し離してください。");
    segments.push(flat(a.out)&&flat(b.in)?{id:"c"+i,kind:"line",to:[...b.p]}:
      {id:"c"+i,kind:"cubic",controls:[add(a.p,a.out),add(b.p,b.in)],to:[...b.p]});
  }
  return {start:[...nodes[0].p],segments};
}

/**
 * The centre line as short lines, finer where it turns (about 7.5° a step), so the parallel lanes
 * keep their pitch along curves and the path can still be pulled anywhere.
 */
export function sampleCentre(nodes,closed){
  const centre=centreFromNodes(nodes,closed), points=[centre.start];
  let start=centre.start;
  for(const segment of centre.segments){
    if(segment.kind==="line")points.push(segment.to);
    else{
      let turn=0, previous=null;
      for(let k=0;k<=16;k++){
        const a=valueAt(start,segment,Math.max(0,k/16-.01)), b=valueAt(start,segment,Math.min(1,k/16+.01));
        const direction=unit(sub(b,a));
        if(direction&&previous)turn+=Math.acos(Math.max(-1,Math.min(1,dot(direction,previous))));
        if(direction)previous=direction;
      }
      const steps=Math.max(4,Math.min(32,Math.ceil(turn/(Math.PI/24))));
      for(let k=1;k<=steps;k++)points.push(valueAt(start,segment,k/steps));
    }
    start=segment.to;
  }
  const line=points.filter((p,i)=>i===0||len(sub(p,points[i-1]))>1e-9);
  return {start:line[0],segments:line.slice(1).map((to,i)=>({id:"c"+i,kind:"line",to}))};
}

/** The lanes of a placement laid along `nodes`, in the part's own units, keeping each lane's side. */
function laneShapes(workspace,instance,nodes,closed){
  const {scene,part,placement}=placementParts(workspace,instance);
  const cords=scene.cords.filter(c=>c.route[0]?.instance===instance);
  const radius=Math.max(...cords.map(c=>c.radius));
  const lanes=[...part.paths].sort((a,b)=>(laneOf(a.id)?.lane??0)-(laneOf(b.id)?.lane??0));
  const centre=sampleCentre(nodes,closed);
  // Keep the side each lane lies on, even when the curve's own winding turns over.
  const before=planeNormal(centrePath(part.paths));
  let normal=planeNormal(centre);
  if(dot(normal,before)<0)normal=mul(normal,-1);
  const pitch=radius*2*1.3/placement.scale, count=lanes.length;
  const paths=lanes.map((path,k)=>offsetPath(centre,(k-(count-1)/2)*pitch,normal,closed,path.id));
  return {paths,lanes,radius,cords,placement,part};
}

/** Give a placement the shape of `nodes`; all its lanes follow, keeping cords, colours and pitch. */
export function setCurve(workspace,instance,nodes){
  const state=curveState(workspace,instance);
  if(!state)fail("点を編集できるのは、描いた経路や輪の部品です。");
  if(state.reason)fail(state.reason);
  if(nodes.length>maxNodes)fail("点は"+maxNodes+"個までです。");
  const next=structuredClone(workspace);
  const {paths,lanes,radius,part}=laneShapes(next,instance,nodes,state.closed);
  const {note,corners,curve,...kept}=part.provenance??{kind:"authored"};
  return replaceLanes(next,instance,paths,part.crossings??[],
    {...kept,kind:kept.kind??"authored",curve:{closed:state.closed,nodes:nodes.map(item=>node(item.p,item))},note:"点を編集した経路"},
    new Map(lanes.map(p=>[p.id,p.id])),{radius,closed:state.closed});
}

/** While a point is dragged: each cord of the placement as a world polyline, before it is committed. */
export function previewLanes(workspace,instance,nodes,closed){
  const {paths,cords,placement}=laneShapes(workspace,instance,nodes,closed);
  return paths.map(path=>{
    const cord=cords.find(c=>c.route[0].path===path.id);
    return {cord:cord?.id,color:cord?.color??"#555",radius:cord?.radius??.4,
      points:[path.start,...path.segments.map(s=>s.to)].map(p=>transformPoint(p,placement))};
  });
}

/* ---------------- edits of the point list (pure) ---------------- */
const copyNodes=nodes=>nodes.map(item=>node(item.p,item));

export function moveNode(nodes,i,delta){
  const next=copyNodes(nodes);
  next[i].p=add(next[i].p,delta);
  return next;
}

/** Set one handle; a smooth point turns its other handle to stay in line, keeping that one's length. */
export function setHandle(nodes,i,side,vector){
  const next=copyNodes(nodes), item=next[i], other=side==="in"?"out":"in";
  item[side]=[...vector];
  const direction=unit(vector);
  if(item.smooth&&direction&&!flat(item[other]))item[other]=mul(direction,-len(item[other]));
  return next;
}

/** なめらか: handles in line along the neighbours; 角: both handles in. */
export function setSmooth(nodes,closed,i,smooth){
  const next=copyNodes(nodes), n=next.length, item=next[i];
  item.smooth=smooth;
  if(!smooth){item.in=[...zero];item.out=[...zero];return next;}
  const prev=i>0||closed?next[(i-1+n)%n]:null, after=i<n-1||closed?next[(i+1)%n]:null;
  const direction=unit(sub((after??item).p,(prev??item).p));
  if(!direction)return next;
  if(prev)item.in=mul(direction,-len(sub(item.p,prev.p))/3);
  if(after)item.out=mul(direction,len(sub(after.p,item.p))/3);
  return next;
}

/** Add a point on segment `segment` at `t`, keeping the shape (de Casteljau). */
export function insertNode(nodes,closed,segment,t){
  const next=copyNodes(nodes), j=(segment+1)%next.length, a=next[segment], b=next[j];
  if(flat(a.out)&&flat(b.in)){
    next.splice(segment+1,0,node(lerp(a.p,b.p,t)));
    return next;
  }
  const A=a.p, B=add(a.p,a.out), C=add(b.p,b.in), D=b.p;
  const ab=lerp(A,B,t), bc=lerp(B,C,t), cd=lerp(C,D,t), abc=lerp(ab,bc,t), bcd=lerp(bc,cd,t), p=lerp(abc,bcd,t);
  a.out=sub(ab,A);b.in=sub(cd,D);
  next.splice(segment+1,0,node(p,{in:sub(abc,p),out:sub(bcd,p),smooth:true}));
  return next;
}

export function removeNode(nodes,closed,i){
  if(nodes.length<=(closed?3:2))fail(closed?"輪には点が3つ以上必要です。":"経路には点が2つ以上必要です。");
  const next=copyNodes(nodes);
  next.splice(i,1);
  return next;
}

/* ---------------- placement ↔ world ---------------- */
/** A world displacement in the part's own units. */
export function toLocal(placement,vector){
  const [x,y,z,w]=placement.rotation;
  return mul(rotate(vector,[-x,-y,-z,w]),1/placement.scale);
}

/** World positions to draw: anchors, the handles that matter, and the centre line sampled. */
export function curveGuide(placement,nodes,closed){
  const world=point=>transformPoint(point,placement), n=nodes.length;
  const centre=centreFromNodes(nodes,closed);
  const line=[world(centre.start)];
  let start=centre.start;
  for(const segment of centre.segments){
    const steps=segment.kind==="line"?1:24;
    for(let k=1;k<=steps;k++)line.push(world(valueAt(start,segment,k/steps)));
    start=segment.to;
  }
  return {
    line,
    anchors:nodes.map(item=>world(item.p)),
    handles:nodes.map((item,i)=>({
      in:(closed||i>0)&&!flat(item.in)?world(add(item.p,item.in)):null,
      out:(closed||i<n-1)&&!flat(item.out)?world(add(item.p,item.out)):null
    }))
  };
}

/** The segment and parameter of the centre line nearest a screen point. */
export function nearestOnCurve(placement,nodes,closed,screen,at){
  const centre=centreFromNodes(nodes,closed);
  let best=null, start=centre.start;
  centre.segments.forEach((segment,index)=>{
    for(let k=1;k<32;k++){
      const t=k/32, [x,y]=screen(transformPoint(valueAt(start,segment,t),placement));
      const d=Math.hypot(x-at[0],y-at[1]);
      if(!best||d<best.d)best={segment:index,t,d};
    }
    start=segment.to;
  });
  return best;
}

