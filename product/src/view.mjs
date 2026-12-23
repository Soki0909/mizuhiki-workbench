import {tubeMesh, dot, add, mul} from "../../experiments/awaji/geometry.mjs";
import {camera, modelBounds, projectPoint, viewFrame} from "../../experiments/awaji/renderer.mjs";
import {closestOnSegment,pickStrands} from "./picking.mjs";
import {transformPoint,valueAt} from "../../experiments/scene/format.mjs";

const vertex=`
attribute vec3 position, normal;
uniform vec3 right, up, eye, origin;
uniform vec3 offset, pivot;
uniform vec2 rotation;
uniform float scale, radius, inflate;
uniform vec2 halfSize;
uniform float depthRange;
varying vec3 n;
void main() {
  mat2 rotate = mat2(rotation.x,rotation.y,-rotation.y,rotation.x);
  vec3 p = (position - pivot) * scale + normal * (radius * (1.0 - scale) + inflate);
  p.xy = rotate * p.xy;
  p += pivot + offset - origin;
  gl_Position = vec4(dot(p,right)/halfSize.x,dot(p,up)/halfSize.y,-dot(p,eye)/depthRange,1.0);
  vec3 rotatedNormal=vec3(rotate * normal.xy, normal.z);
  n = vec3(dot(rotatedNormal,right),dot(rotatedNormal,up),dot(rotatedNormal,eye));
}`;
const fragment=`
precision mediump float;
uniform vec3 color;
uniform float solid;
varying vec3 n;
void main() {
  if (solid > 0.5) { gl_FragColor = vec4(color,1.0); return; }
  vec3 norm = normalize(n);
  vec3 key = normalize(vec3(-0.45,0.72,0.75));
  vec3 fill = normalize(vec3(0.6,-0.25,0.7));
  float diffuse = max(dot(norm,key),0.0);
  float soft = max(dot(norm,fill),0.0);
  float sky = 0.5 + 0.5 * norm.y;
  float edge = 0.80 + 0.20 * clamp(norm.z,0.0,1.0);
  float glint = pow(max(dot(norm,normalize(key+vec3(0,0,1))),0.0),32.0);
  vec3 lit = color * (0.42 + 0.12*sky + 0.40*diffuse + 0.10*soft) * edge + 0.11*glint;
  gl_FragColor = vec4(lit,1.0);
}`;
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

const outlineColor=[0x1f/255,0x5f/255,0xbf/255];
export function createView(canvas) {
  const gl=canvas.getContext("webgl",{alpha:true,antialias:true});
  if(!gl) throw new Error("この環境では3D表示に必要なWebGLを利用できません。");
  const program=gl.createProgram();
  for(const [kind,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
    const shader=gl.createShader(kind);
    gl.shaderSource(shader,source);
    gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  gl.enable(gl.DEPTH_TEST);
  const attrs=["position","normal"].map(name=>gl.getAttribLocation(program,name));
  attrs.forEach(index=>gl.enableVertexAttribArray(index));
  const u=Object.fromEntries(["right","up","eye","origin","halfSize","depthRange","color","offset","pivot","rotation","scale","radius","inflate","solid"].map(name=>[name,gl.getUniformLocation(program,name)]));
  let frame, modelRef, angles, boundsRef, geometryBounds;
  const buffers=new Map();
  function setGeometry(model,bounds){
    if(model===modelRef && bounds===boundsRef) return;
    boundsRef=bounds;
    if(model===modelRef)return;
    modelRef=model;
    geometryBounds=combinedBounds(model);
    const ids=new Set(model.strands.map(s=>s.id));
    for(const [id,item] of buffers) if(!ids.has(id)){gl.deleteBuffer(item.buffer);buffers.delete(id);}
    for(const {id,points,radius,closed} of model.strands){
      const current=buffers.get(id);
      if(current?.points===points&&current.radius===radius)continue;
      if(current) gl.deleteBuffer(current.buffer);
      const vertices=tubeMesh(points,radius,12,{closed});
      const buffer=gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
      buffers.set(id,{buffer,count:vertices.length/6,points,radius});
    }
  }
  function draw(view,{selected=[],observe=false,preview,hide}={}){
    if(!modelRef||!canvas.clientWidth||!canvas.clientHeight) return;
    const ratio=Math.min(devicePixelRatio,2);
    const width=Math.round(canvas.clientWidth*ratio),height=Math.round(canvas.clientHeight*ratio);
    if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
    gl.viewport(0,0,width,height);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    angles=view.angles;
    frame=cameraFrame(view,boundsRef,width,height);
    const axes=camera(...angles);
    for(const [name,value] of Object.entries(axes)) gl.uniform3fv(u[name],value);
    gl.uniform3fv(u.origin,frame.origin);
    gl.uniform2f(u.halfSize,frame.halfWidth,frame.halfHeight);
    gl.uniform1f(u.depthRange,depthRangeFor(geometryBounds,frame.origin,axes.eye,preview));
    const unitsPerPixel=frame.halfWidth*2/canvas.clientWidth;
    const drawCord=(cord,{color,inflate=0,flat=false})=>{
      const {buffer,count}=buffers.get(cord.id);
      gl.uniform3fv(u.color,color);
      gl.uniform1f(u.inflate,inflate);
      gl.uniform1f(u.solid,flat?1:0);
      const transform=preview?.ids.has(cord.id)?preview:null;
      const angle=(transform?.rotation??0)*Math.PI/180;
      gl.uniform3fv(u.offset,transform?.offset??[0,0,0]);
      gl.uniform3fv(u.pivot,transform?.pivot??[0,0,0]);
      gl.uniform1f(u.scale,transform?.scale??1);
      gl.uniform1f(u.radius,cord.radius);
      gl.uniform2f(u.rotation,Math.cos(angle),Math.sin(angle));
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      attrs.forEach((i,n)=>gl.vertexAttribPointer(i,3,gl.FLOAT,false,24,n*12));
      gl.drawArrays(gl.TRIANGLES,0,count);
    };
    const hidden=cord=>hide?.has(cord.id)||preview?.pull?.plans.some(plan=>plan.cord===cord.id);
    if(!observe&&selected.length){
      // Inverted-hull outline: back faces of slightly inflated tubes, so the
      // selection reads on any cord colour without altering the colour itself.
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.FRONT);
      for(const cord of modelRef.strands)if(selected.includes(cord.id)&&!hidden(cord)){
        drawCord(cord,{color:outlineColor,inflate:unitsPerPixel*3.4,flat:true});
        drawCord(cord,{color:[1,1,1],inflate:unitsPerPixel*1.5,flat:true});
      }
      gl.disable(gl.CULL_FACE);
    }
    for(const cord of modelRef.strands){
      if(hidden(cord))continue;
      drawCord(cord,{color:[1,3,5].map(i=>parseInt(cord.color.slice(i,i+2),16)/255)});
    }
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
