import {dot, add, mul} from "../../experiments/awaji/geometry.mjs";
import {camera, modelBounds, projectPoint, viewFrame} from "../../experiments/awaji/renderer.mjs";
import {createCordPainter} from "./studio/cord.mjs";
import {touching} from "./studio/shapes.mjs";
import {closestOnSegment,pickStrands} from "./picking.mjs";
import {transformPoint,valueAt} from "../../experiments/scene/format.mjs";

const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
export function createCamera(){return {angles:[0,14],zoom:1,pan:[0,0]};}
export function turn(view, dx,dy) {
  view.angles=[(view.angles[0]+dx*.65)%360,clamp(view.angles[1]+dy*.55,-88,88)];
}
export function zoomBy(view,factor){view.zoom=clamp(view.zoom*factor,.55,3.5);}
export function cameraFrame(view,bounds,width,height){
  const frame=viewFrame(bounds,width,height,view.zoom,view.angles);
  const {right,up}=camera(...view.angles);
  frame.origin=add(add(frame.origin,mul(right,view.pan[0])),mul(up,view.pan[1]));
  return frame;
}
export function moveViewport(view,bounds,width,height,{from,to,factor}){
  if(!width||!height)return;
  const before=viewFrame(bounds,width,height,view.zoom,view.angles);
  zoomBy(view,factor);
  const after=viewFrame(bounds,width,height,view.zoom,view.angles);
  const x=p=>2*p[0]/width-1;
  const y=p=>1-2*p[1]/height;
  view.pan[0]+=x(from)*before.halfWidth-x(to)*after.halfWidth;
  view.pan[1]+=y(from)*before.halfHeight-y(to)*after.halfHeight;
}
export function keepVisibleOffset(points,width,height,margin){
  if(!points.length)return [0,0];
  return [width,height].map((size,axis)=>{
    let low=Infinity, high=-Infinity;
    for(const point of points){
      low=Math.min(low,point[axis]);
      high=Math.max(high,point[axis]);
    }
    if(high-low>size-2*margin)return 0;
    return clamp(0,margin-low,size-margin-high);
  });
}
export function groupCrossingPoints(points,selected,hitSize){
  const groups=[];
  const indices=points.map((_,i)=>i).filter(i=>i!==selected);
  if(selected>=0)indices.unshift(selected);
  for(const index of indices){
    const point=points[index];
    if(!point)continue;
    const group=groups.find(([anchor])=>points[anchor].every((value,axis)=>Math.abs(value-point[axis])<hitSize));
    if(group)group.push(index);
    else groups.push([index]);
  }
  return groups;
}
export function combinedBounds(first,second) {
  const strands=[...first.strands,...(second?.strands??[])];
  return strands.length?modelBounds({strands}):{origin:[0,0,0],radius:70,halfExtents:[60,40,2]};
}

export function pickCurve(paths,screen,[x,y],tolerance){
  let best;
  for(const {placement,path} of paths){
    let start=path.start;
    for(const [index,segment] of path.segments.entries()){
      const steps=segment.kind==="line"?1:16;
      const world=t=>transformPoint(valueAt(start,segment,t),placement);
      let a=screen(world(0));
      for(let step=1;step<=steps;step++){
        const b=screen(world(step/steps));
        const {t,distance}=closestOnSegment(a,b,x,y);
        if(distance<tolerance&&(!best||distance<best.distance)){
          const parameter=clamp((step-1+t)/steps,.002,.998);
          best={instance:placement.id,path:path.id,segment:segment.id,position:(index+.5)/path.segments.length,parameter,
            world:world(parameter),distance};
        }
        a=b;
      }
      start=segment.to;
    }
  }
  return best;
}

export function depthRangeFor(bounds,origin,eye,preview){
  const relative=point=>dot(point.map((v,i)=>v-origin[i]),eye);
  const extent=axes=>axes.reduce((sum,axis,i)=>sum+Math.abs(axis)*bounds.halfExtents[i],0);
  let depth=Math.abs(relative(bounds.origin))+extent(eye);
  if(preview){
    // Bound both the original and transformed geometry when only some routes move.
    const angle=preview.rotation*Math.PI/180, cos=Math.cos(angle), sin=Math.sin(angle);
    const scale=preview.scale??1;
    const [x,y,z]=bounds.origin.map((v,i)=>(v-preview.pivot[i])*scale);
    const center=[cos*x-sin*y,sin*x+cos*y,z].map((v,i)=>v+preview.pivot[i]+preview.offset[i]);
    const localEye=[cos*eye[0]+sin*eye[1],-sin*eye[0]+cos*eye[1],eye[2]];
    depth=Math.max(depth,Math.abs(relative(center))+extent(localEye)*Math.max(1,scale));
  }
  return Math.max(depth*1.14,.001);
}

/** Two lines round a selected cord, dark and light, so one of them shows on any ground and any colour. */
const outlineColors={day:["#14161c","#ffffff"],night:["#ffffff","#14161c"]};
export function createView(canvas) {
  const gl=canvas.getContext("webgl2",{alpha:true,antialias:true,premultipliedAlpha:true,stencil:true});
  if(!gl) throw new Error("この環境では3D表示に必要なWebGL2を利用できません。");
  const painter=createCordPainter(gl,{shadowSize:2048});
  let frame, modelRef, angles, boundsRef, geometryBounds;
  const meshes=new Map();
  /** `bundled`: ids of cords drawn touching their neighbours. */
  function setGeometry(model,bounds,bundled=new Set()){
    boundsRef=bounds;
    if(model===modelRef)return;
    modelRef=model;
    geometryBounds=combinedBounds(model);
    const ids=new Set(model.strands.map(s=>s.id));
    for(const [id,item] of meshes) if(!ids.has(id)){painter.free(item);meshes.delete(id);}
    for(const {id,points,radius:own,closed} of model.strands){
      const radius=bundled.has(id)?own*touching:own;
      const current=meshes.get(id);
      if(current?.points===points&&current.radius===radius)continue;
      if(current)painter.free(current);
      meshes.set(id,{...painter.upload(Float32Array.from(points.flat()),radius,closed),points,radius});
    }
  }
  function draw(view,{selected=[],observe=false,preview,hide,night=false}={}){
    if(!modelRef||!canvas.clientWidth||!canvas.clientHeight||gl.isContextLost()) return;
    const ratio=Math.min(devicePixelRatio,2);
    const width=Math.round(canvas.clientWidth*ratio),height=Math.round(canvas.clientHeight*ratio);
    if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
    angles=view.angles;
    frame=cameraFrame(view,boundsRef,width,height);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,width,height);
    gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    const move=preview&&{offset:preview.offset,pivot:preview.pivot,angle:(preview.rotation??0)*Math.PI/180,scale:preview.scale??1};
    const shown=modelRef.strands.filter(cord=>!hide?.has(cord.id)&&!preview?.pull?.plans.some(plan=>plan.cord===cord.id));
    if(!shown.length)return;
    const cords=shown.map(cord=>({id:cord.id,...meshes.get(cord.id),after:cord.color,
      move:move&&preview.ids.has(cord.id)?{...move,radius:meshes.get(cord.id).radius}:undefined}));
    const {origin:centre,halfExtents}=geometryBounds, size=Math.hypot(...halfExtents);
    // While parts are dragged, the shadows must cover both where they were and where they are.
    const reach=(move?size*Math.max(1,move.scale)+Math.hypot(...move.offset)+
      (move.angle||move.scale!==1?2*Math.hypot(...centre.map((n,i)=>n-move.pivot[i])):0):size)*1.04+.001;
    const {right,up,eye}=camera(...angles), pixel=frame.halfWidth*2/canvas.clientWidth;
    const marked=observe?[]:cords.filter(cord=>selected.includes(cord.id));
    const [outer,inner]=outlineColors[night?"night":"day"];
    painter.paint(cords,{right,up,eye,centre,reach,origin:frame.origin,scale:[1/frame.halfWidth,1/frame.halfHeight],
      depth:depthRangeFor(geometryBounds,frame.origin,eye,preview),bias:Math.max(cords[0].radius*.12,reach/2048*2.5),night,
outline:marked.length?{cords:marked,core:marked[0].radius,lift:marked[0].radius*1.3,lines:[[outer,pixel*3.4],[inner,pixel*1.6]]}:undefined});
  }
  function screen(point){
    if(!frame)return [0,0];
    const [x,y]=projectPoint(point,angles,frame);
    return [x*canvas.clientWidth,(1-y)*canvas.clientHeight];
  }
  function pick(x,y,threshold=15,preferred){
    if(!frame)return [];
    const eye=camera(...angles).eye;
    return pickStrands(modelRef.strands,screen,point=>dot(point,eye),x,y,threshold,preferred);
  }
  function onViewPlane(x,y) {
    if(!frame) return null;
    const {right,up}=camera(...angles);
    return add(add(frame.origin,mul(right,(2*x/canvas.clientWidth-1)*frame.halfWidth)),
      mul(up,(1-2*y/canvas.clientHeight)*frame.halfHeight));
  }
  return {setGeometry,draw,pick,screen,onViewPlane};
}
