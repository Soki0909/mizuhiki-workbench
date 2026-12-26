// 本数（parallel strands of one part). A part's lanes are kept symmetric around
// its centre line, as in experiments/tokyo/bundle.mjs, so changing the count
// keeps the existing physical cords (IDs, colours) nearest the centre and adds
// or removes lanes at both edges. Registered structure is never rewritten.
import {freshId,forgetCords,movable,palette,hasDerivedBundles,derivedBundleNotice,addTemplate} from "./domain.mjs";

export const maxStrands=7;
const copy=structuredClone;
const fail=message=>{throw new Error(message);};
const add=(a,b)=>a.map((v,i)=>v+b[i]), sub=(a,b)=>a.map((v,i)=>v-b[i]), mul=(a,k)=>a.map(v=>v*k);
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0), len=a=>Math.hypot(...a);
const unit=a=>{const l=len(a);return l>1e-12?mul(a,1/l):null;};
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];

/** Lane key of a path id: "M3" → {group:"",lane:2}, "a.M1" → {group:"a",lane:0}, "L2" → {group:"",lane:1}. */
export function laneOf(id){
  const match=/^(?:(.+)\.)?[ML](\d+)$/.exec(id);
  return match?{group:match[1]??"",lane:Number(match[2])-1}:null;
}

/**
 * 束: the parallel lanes of one placement that run side by side (same lane group).
 * A cord that crosses parts, or a path that is not a lane, is a bundle of one.
 */
export function bundleOf(workspace,cordId){
  const {cords}=workspace.design.scene;
  const cord=cords.find(c=>c.id===cordId);
  const lane=cord?.route.length===1?laneOf(cord.route[0].path):null;
  if(!lane)return [cordId];
  const {instance}=cord.route[0];
  return cords.filter(c=>c.route.length===1&&c.route[0].instance===instance&&laneOf(c.route[0].path)?.group===lane.group).map(c=>c.id);
}

/** Cords lying side by side in a standard knot. The screen draws these touching; the model keeps its gap. */
export function knotBundles(workspace){
  const {scene}=workspace.design, templates=new Set(scene.parts.filter(p=>p.provenance?.template).map(p=>p.id));
  const knots=new Set(scene.instances.filter(i=>templates.has(i.part)).map(i=>i.id));
  return new Set(scene.cords.filter(c=>c.route.length===1&&knots.has(c.route[0].instance)&&bundleOf(workspace,c.id).length>1).map(c=>c.id));
}

export function placementParts(workspace,instance){
  const {scene}=workspace.design;
  const placement=scene.instances.find(i=>i.id===instance);
  const part=placement&&scene.parts.find(p=>p.id===placement.part);
  return {scene,placement,part};
}

/**
 * What the 本数 control may do for a placement.
 * @returns {{count:number,groups:number,kind:"knot"|"path",template?:string,reason?:string}|null}
 */
export function strandState(workspace,instance){
  const {scene,placement,part}=placementParts(workspace,instance);
  if(!part)return null;
  const template=part.provenance?.template;
  const groups=template?new Set(part.paths.map(p=>laneOf(p.id)?.group??p.id)).size:1;
  const state={count:Math.max(1,Math.round(part.paths.length/groups)),groups,kind:template?"knot":"path",...(template&&{template})};
  const cords=scene.cords.filter(c=>c.route.some(r=>r.instance===instance));
  const ids=new Set(cords.map(c=>c.id));
  const reason=
    hasDerivedBundles(workspace)?derivedBundleNotice:
    scene.instances.filter(i=>i.part===part.id).length>1?"同じ形を共有する部品は本数を変えられません。":
    !movable(workspace,instance)||cords.length!==part.paths.length||
      !part.paths.every(p=>cords.some(c=>c.route.length===1&&c.route[0].path===p.id))?"別の部品へ続く水引を含むため、本数を変えられません。":
    (scene.crossings??[]).some(c=>ids.has(c.over?.cord)||ids.has(c.under?.cord))||
      (scene.attachments??[]).some(a=>a.a.instance===instance||a.b.instance===instance)||
      (workspace.design.passages??[]).some(p=>ids.has(p.rim)||ids.has(p.traveler))||
      (workspace.design.localBundles??[]).some(r=>r.members.some(m=>ids.has(m.cord)))||
      (workspace.design.joins??[]).some(j=>ids.has(j.cord))?
      "交差・通過・固定・区間の束を登録した部品は本数を変えられません。登録を解除してから変えてください。":
    !template&&part.crossings?.length?"結び目の交差を内部に持つ部品です。本数を変えるには、結びの型から置き直してください。":
    !template&&!sameShape(part.paths)?"形の異なる経路が混ざっているため、本数を変えられません。":
    !template&&new Set(cords.map(c=>c.closed)).size>1?"閉じた輪と開いた経路が混ざっているため、本数を変えられません。":
    undefined;
  return reason?{...state,reason}:state;
}

function sameShape(paths){
  const [first]=paths;
  return paths.every(p=>p.segments.length===first.segments.length&&
    p.segments.every((s,i)=>s.kind===first.segments[i].kind&&["line","cubic"].includes(s.kind)));
}

/** Lane-by-lane mean of parallel paths: the shared centre line. */
export function centrePath(paths){
  const mean=pick=>mul(paths.map(pick).reduce(add),1/paths.length);
  const [first]=paths;
  return {start:mean(p=>p.start),segments:first.segments.map((s,i)=>({id:s.id,kind:s.kind,to:mean(p=>p.segments[i].to),
    ...(s.kind==="cubic"&&{controls:[0,1].map(k=>mean(p=>p.segments[i].controls[k]))})}))};
}

/** Newell normal of the anchors and controls; a straight line falls back to the view plane (Z). */
export function planeNormal(path){
  const points=[path.start,...path.segments.flatMap(s=>[...(s.controls??[]),s.to])];
  const n=[0,0,0];
  points.forEach((p,i)=>{const q=points[(i+1)%points.length];
    n[0]+=(p[1]-q[1])*(p[2]+q[2]);n[1]+=(p[2]-q[2])*(p[0]+q[0]);n[2]+=(p[0]-q[0])*(p[1]+q[1]);});
  const scale=Math.max(1e-9,...points.map(p=>len(sub(p,points[0]))));
  return len(n)>1e-6*scale*scale?unit(n):[0,0,1];
}

export function offsetPath(centre,offset,normal,closed,id){
  const anchors=[centre.start,...centre.segments.map(s=>s.to)];
  const incoming=i=>{const s=centre.segments[i-1];return unit(sub(anchors[i],s.kind==="cubic"?s.controls[1]:anchors[i-1]));};
  const outgoing=i=>{const s=centre.segments[i];return unit(sub(s.kind==="cubic"?s.controls[0]:anchors[i+1],anchors[i]));};
  const last=anchors.length-1;
  const shift=anchors.map((_,i)=>{
    const before=i>0?incoming(i):closed?incoming(last):null;
    const after=i<last?outgoing(i):closed?outgoing(0):null;
    const sides=[before,after].filter(Boolean).map(t=>unit(cross(normal,t))).filter(Boolean);
    if(!sides.length)return [0,0,0];
    const bisector=unit(sides.reduce(add))??sides[0];
    // Mitre so parallel lanes keep their spacing at corners, capped at sharp turns.
    const stretch=Math.min(3,1/Math.max(1/3,dot(bisector,sides[0])));
    return mul(bisector,offset*stretch);
  });
  const moved=anchors.map((p,i)=>add(p,shift[i]));
  return {id,start:moved[0],segments:centre.segments.map((s,i)=>{
    const segment={id:s.id,kind:s.kind,to:moved[i+1]};
    if(s.kind==="cubic"){
      const chord=len(sub(anchors[i+1],anchors[i])), k=chord>1e-9?len(sub(moved[i+1],moved[i]))/chord:1;
      segment.controls=[add(moved[i],mul(sub(s.controls[0],anchors[i]),k)),add(moved[i+1],mul(sub(s.controls[1],anchors[i+1]),k))];
    }
    return segment;
  })};
}

/**
 * Put new lanes into a placement. `map` gives, for each old path id, the new path id
 * whose cord it becomes (or none, removing that cord). Cords keep ID, colour and radius.
 */
export function replaceLanes(next,instance,paths,crossings,provenance,map,{radius,closed}){
  const {scene}=next.design;
  const placement=scene.instances.find(i=>i.id===instance);
  const part=scene.parts.find(p=>p.id===placement.part);
  const old=new Map(scene.cords.filter(c=>c.route[0]?.instance===instance).map(c=>[c.route[0].path,c]));
  const removed=new Set([...old].filter(([path])=>!map.has(path)).map(([,c])=>c.id));
  const reused=new Map([...map].map(([from,to])=>[to,old.get(from)]));
  const at=scene.cords.findIndex(c=>c.route[0]?.instance===instance);
  scene.cords=scene.cords.filter(c=>c.route[0]?.instance!==instance);
  const used=new Set([...reused.values()].map(c=>c.color));
  let spare=0;
  const nextColour=()=>{
    // New lanes take palette colours not yet in this part before repeating.
    const free=palette.map(p=>p[1]).filter(c=>!used.has(c));
    const colour=free[0]??palette[spare++%palette.length][1];
    used.add(colour);
    return colour;
  };
  const created=[];
  const lanes=paths.map(path=>{
    const kept=reused.get(path.id);
    if(kept)return {...kept,route:[{...kept.route[0],path:path.id}]};
    // Fresh IDs must avoid every cord still in the work, including the reused and removed ones.
    const id=freshId({...scene,cords:[...scene.cords,...old.values(),...created]},"cord");
    const cord={id,radius,color:nextColour(),closed,route:[{instance,path:path.id}]};
    created.push(cord);
    return cord;
  });
  scene.cords.splice(at<0?scene.cords.length:at,0,...lanes);
  part.paths=paths;
  part.crossings=crossings;
  part.provenance=provenance;
  if(removed.size)forgetCords(next,removed);
  if(scene.cords.length>42)fail("水引が42本を超えます。本数を減らすか、別の部品を減らしてください。");
  const segments=scene.parts.reduce((n,p)=>n+p.paths.reduce((sum,q)=>sum+q.segments.length,0),0);
  if(segments>8000)fail("本数が多く、この版で扱える経路の上限を超えます。本数を減らしてください。");
  return next;
}

/**
 * Centred lane mapping with a fixed tie-break, so that +1 then −1 returns the same cords:
 * from an odd count the extra lane goes at the end, from an even count at the start.
 */
export function laneShift(oldCount,newCount){
  return Math.floor((newCount-oldCount+(oldCount%2===0?1:0))/2);
}
function laneMap(oldPaths,newPaths,oldCount,newCount){
  const shift=laneShift(oldCount,newCount);
  const target=new Map(newPaths.map(p=>{const l=laneOf(p.id);return [l.group+"/"+l.lane,p.id];}));
  const map=new Map();
  for(const path of oldPaths){
    const l=laneOf(path.id)??{group:"",lane:Math.floor(oldCount/2)};
    const to=target.get(l.group+"/"+(l.lane+shift));
    if(to)map.set(path.id,to);
  }
  return map;
}

function checkCount(count){
  if(!Number.isInteger(count)||count<1||count>maxStrands)fail("本数は1〜"+maxStrands+"本で指定してください。");
}

/** Change the number of parallel lanes of an authored part (lines, loops, leaves). */
export function offsetStrands(workspace,instance,count){
  checkCount(count);
  const state=strandState(workspace,instance);
  if(!state)fail("部品が見つかりません。");
  if(state.reason)fail(state.reason);
  if(state.kind!=="path")fail("結びの型は型から作り直します。");
  if(state.count===count)return workspace;
  const next=copy(workspace);
  const {scene,part}=placementParts(next,instance);
  const cords=scene.cords.filter(c=>c.route[0]?.instance===instance);
  const radius=Math.max(...cords.map(c=>c.radius)), closed=cords[0].closed;
  // Cord radii are in work units, paths in the part's own units (scaled by the placement).
  // Laid side by side with a small gap, as in the research bundles (gap ≈ 0.3 × diameter).
  const pitch=radius*2*1.3/placementParts(next,instance).placement.scale;
  const centre=centrePath(part.paths), normal=planeNormal(centre);
  const paths=Array.from({length:count},(_,k)=>offsetPath(centre,(k-(count-1)/2)*pitch,normal,closed,"L"+(k+1)));
  const map=laneMap(part.paths,paths,state.count,count);
  return replaceLanes(next,instance,paths,part.crossings??[],
    {...(part.provenance??{kind:"authored"}),kind:part.provenance?.kind??"authored"},map,{radius,closed});
}

/**
 * 角の丸み: replace each corner of a polyline by a circular arc. `amount` (0–1) is the share of
 * the shorter neighbouring side the arc may take, so every corner stays within its sides, as with
 * the corner radius of a shape in a drawing tool. The arc is kept as short lines so the path can
 * still be pulled anywhere.
 */
export function roundPolyline(points,amount,closed=false){
  const n=points.length;
  if(!(amount>0)||n<3)return closed?[...points,points[0]]:points.map(p=>[...p]);
  const out=[];
  const corner=i=>{
    const p=points[i], a=points[(i-1+n)%n], b=points[(i+1)%n];
    const inDir=unit(sub(p,a)), outDir=unit(sub(b,p));
    if(!inDir||!outDir)return [p];
    const turn=Math.acos(Math.max(-1,Math.min(1,dot(inDir,outDir))));
    if(turn<1e-3)return [p];
    // Tangent length along each side, capped at half of the shorter side.
    const t=amount*Math.min(len(sub(p,a)),len(sub(b,p)))/2;
    const from=sub(p,mul(inDir,t)), to=add(p,mul(outDir,t));
    const axis=unit(cross(inDir,outDir));
    if(!axis)return [p];
    // A circular arc tangent to both sides, in equal angular steps (at most 7.5° each).
    const centre=add(from,mul(cross(axis,inDir),t/Math.tan(turn/2)));
    const r=sub(from,centre), side=cross(axis,r);
    const steps=Math.max(2,Math.ceil(turn/(Math.PI/24)));
    return Array.from({length:steps+1},(_,k)=>{
      if(k===steps)return to;
      const a=turn*k/steps;
      return add(centre,add(mul(r,Math.cos(a)),mul(side,Math.sin(a))));
    });
  };
  if(closed){
    for(let i=0;i<n;i++)out.push(...corner(i));
    out.push(out[0]);
  }else{
    out.push(points[0]);
    for(let i=1;i<n-1;i++)out.push(...corner(i));
    out.push(points[n-1]);
  }
  // Drop repeats (an arc may meet the next one exactly at a side's midpoint).
  return out.filter((p,i)=>i===0||len(sub(p,out[i-1]))>1e-9);
}

/** What the 角の丸み control may do for a placement: its current amount, or a reason it cannot. */
export function cornerState(workspace,instance){
  const state=strandState(workspace,instance);
  if(!state||state.kind!=="path")return null;
  const {part}=placementParts(workspace,instance);
  // A path edited point by point is reshaped there (点を編集), not by the corner amount.
  if(part.provenance?.curve||part.paths.some(p=>p.segments.some(s=>s.kind!=="line")))return null;
  const corners=part.provenance?.corners;
  const closed=workspace.design.scene.cords.find(c=>c.route[0]?.instance===instance)?.closed;
  // A corner needs a point with a side on each hand: three points, open or closed.
  if((corners?.points.length??part.paths[0].segments.length+(closed?0:1))<3)return null;
  const reason=state.reason??((part.crossings??[]).length||(workspace.design.scene.attachments??[]).some(a=>[a.a,a.b].some(r=>r.instance===instance))?
    "交差や固定を登録した部品は、角の形を変えられません。":undefined);
  return {amount:corners?.amount??0,...(reason&&{reason})};
}

/** Set the 角の丸み of a drawn path (all its lanes), from the corners it was drawn with. */
export function roundCorners(workspace,instance,amount){
  if(!Number.isFinite(amount)||amount<0||amount>1)fail("角の丸みは0〜100%で指定してください。");
  const state=cornerState(workspace,instance);
  if(!state)fail("角を丸められるのは、描いた経路や線の部品です。");
  if(state.reason)fail(state.reason);
  const next=copy(workspace);
  const {scene,part,placement}=placementParts(next,instance);
  const cords=scene.cords.filter(c=>c.route[0]?.instance===instance);
  const closed=cords[0].closed, radius=Math.max(...cords.map(c=>c.radius));
  const centre=centrePath(part.paths);
  const anchors=[centre.start,...centre.segments.map(s=>s.to)];
  // The corners as drawn are kept, so the amount can be changed again (or set back to 0).
  const corners=part.provenance?.corners??{points:closed?anchors.slice(0,-1):anchors,closed};
  const line=roundPolyline(corners.points,amount,closed);
  const rounded={start:line[0],segments:line.slice(1).map((to,i)=>({id:"s"+i,kind:"line",to}))};
  const lanes=[...part.paths].sort((a,b)=>(laneOf(a.id)?.lane??0)-(laneOf(b.id)?.lane??0));
  const pitch=radius*2*1.3/placement.scale, normal=planeNormal(rounded), count=lanes.length;
  const paths=lanes.map((path,k)=>offsetPath(rounded,(k-(count-1)/2)*pitch,normal,closed,path.id));
  const {note,...kept}=part.provenance??{kind:"authored"};
  return replaceLanes(next,instance,paths,part.crossings??[],
    {...kept,kind:kept.kind??"authored",...(amount>0?{corners:{...corners,amount}}:{}),note:"角の丸み "+Math.round(amount*100)+"%"},
    new Map(lanes.map(p=>[p.id,p.id])),{radius,closed});
}

/** Diameter and gap for regenerating a knot so that the cords keep their material size. */
export function knotSizing(workspace,instance){
  const {scene}=workspace.design;
  const cords=instance?scene.cords.filter(c=>c.route[0]?.instance===instance):[];
  // In the knot's own units: the placement scale holds both resizing and the mm calibration.
  const scale=instance?scene.instances.find(i=>i.id===instance)?.scale??1:1;
  const radius=cords.length?Math.max(...cords.map(c=>c.radius))/scale:.4;
  const diameter=Math.min(6,Math.max(.2,radius*2));
  return {diameter,gap:diameter*.125};
}

function knotProvenance(seedPart,template,count){
  return {...(seedPart.provenance??{kind:"generated"}),template,count};
}

/** Place a knot generated by buildBundle (see knots.mjs) as a new independent part. */
export function placeKnot(workspace,seedScene,template,count,name,offset){
  checkCount(count);
  const added=addTemplate(workspace,{scene:seedScene},name,offset);
  const part=added.workspace.design.scene.parts.find(p=>p.id===added.workspace.design.scene.instances.find(i=>i.id===added.instance).part);
  part.provenance=knotProvenance(part,template,count);
  return added;
}

/** Replace a placed knot's lanes with a regenerated one, keeping placement and surviving cords. */
export function knotStrands(workspace,instance,seedScene,template,count){
  checkCount(count);
  const state=strandState(workspace,instance);
  if(!state)fail("部品が見つかりません。");
  if(state.reason)fail(state.reason);
  if(state.template!==template)fail("この部品は別の型から作られています。");
  const next=copy(workspace);
  const {placement,part}=placementParts(next,instance);
  const seedPart=seedScene.parts[0];
  // Paths stay in the seed's units, as addTemplate keeps them; the placement scale applies on top.
  const paths=copy(seedPart.paths);
  const seedCord=seedScene.cords[0];
  const map=laneMap(part.paths,paths,state.count,count);
  return replaceLanes(next,instance,paths,copy(seedPart.crossings??[]),knotProvenance(seedPart,template,count),map,
    {radius:seedCord.radius*placement.scale,closed:seedCord.closed});
}
