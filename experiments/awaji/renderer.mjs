import {cross3, distance, dot, sub, tubeMesh, unit} from "./geometry.mjs";

const vertex = `
attribute vec3 position, normal;
uniform vec3 right, up, eye, origin;
uniform vec2 halfSize;
uniform float depthRange;
varying vec3 surfaceNormal;
void main() {
  vec3 p = position - origin;
  gl_Position = vec4(dot(p,right)/halfSize.x,dot(p,up)/halfSize.y,-dot(p,eye)/depthRange,1.0);
  surfaceNormal = vec3(dot(normal,right),dot(normal,up),dot(normal,eye));
}`;

const fragment = `
precision mediump float;
uniform vec3 color;
varying vec3 surfaceNormal;
void main() {
  vec3 n = normalize(surfaceNormal);
  vec3 light = normalize(vec3(-0.4,0.7,0.8));
  float diffuse = max(dot(n,light),0.0);
  float highlight = pow(max(dot(n,normalize(light+vec3(0,0,1))),0.0),32.0);
  gl_FragColor = vec4(color*(0.48+0.52*diffuse)+0.19*highlight,1.0);
}`;

function link(gl) {
  const program = gl.createProgram();
  for (const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader,source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  return program;
}

export function camera(azimuth, elevation) {
  const radians = degrees => ((((degrees+180)%360)+360)%360-180)*Math.PI/180;
  const a = radians(azimuth), e = radians(elevation);
  const right = [Math.cos(a),0,-Math.sin(a)];
  const eye = [Math.sin(a)*Math.cos(e),Math.sin(e),Math.cos(a)*Math.cos(e)];
  return {right,eye,up:unit(cross3(eye,right))};
}

export function modelBounds(model) {
  const min = [Infinity,Infinity,Infinity], max = [-Infinity,-Infinity,-Infinity];
  for (const {points,radius} of model.strands) {
    for (const point of points) {
      for (let i = 0; i < 3; i++) {
        min[i] = Math.min(min[i],point[i]-radius);
        max[i] = Math.max(max[i],point[i]+radius);
      }
    }
  }
  const origin = min.map((value,i)=>(value+max[i])/2);
  let radius = 0;
  for (const strand of model.strands) {
    for (const point of strand.points) {
      radius = Math.max(radius,distance(point,origin)+strand.radius);
    }
  }
  return {origin,radius,halfExtents:max.map((value,i)=>value-origin[i])};
}

export function viewFrame(bounds,width,height,zoom,angles = [0,0]) {
  const aspect = width/height;
  const {right,up} = camera(...angles);
  const half = bounds.halfExtents;
  const projection = axis=>dot(half,axis.map(Math.abs));
  const halfHeight = 1.14*Math.max(half[1],half[0]/aspect,projection(up),projection(right)/aspect)/zoom;
  return {origin:bounds.origin,halfWidth:halfHeight*aspect,halfHeight,depthRange:bounds.radius*1.14};
}

export function projectPoint(point,angles,frame) {
  const {right,up} = camera(...angles);
  const local = sub(point,frame.origin);
  return [0.5+dot(local,right)/(2*frame.halfWidth),0.5+dot(local,up)/(2*frame.halfHeight)];
}

export function createRenderer(canvas) {
  const gl = canvas.getContext("webgl",{antialias:true,preserveDrawingBuffer:true});
  if (!gl) throw new Error("WebGL を利用できません");
  const program = link(gl);
  const attr = name => gl.getAttribLocation(program,name);
  const uniforms = Object.fromEntries(["right","eye","up","origin","halfSize","depthRange","color"]
    .map(name=>[name,gl.getUniformLocation(program,name)]));
  const position = attr("position"), normal = attr("normal");
  const buffers = new Map();
  let bounds;
  gl.useProgram(program);
  gl.enable(gl.DEPTH_TEST);
  gl.clearColor(0.97,0.949,0.914,1);
  gl.enableVertexAttribArray(position);
  gl.enableVertexAttribArray(normal);

  function setGeometry(model) {
    bounds = modelBounds(model);
    for (const {buffer} of buffers.values()) gl.deleteBuffer(buffer);
    buffers.clear();
    for (const {id,points,radius,closed} of model.strands) {
      const vertices = tubeMesh(points,radius,16,{closed});
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
      buffers.set(id,{buffer,count:vertices.length/6});
    }
  }

  function draw(model,azimuth,elevation,zoom) {
    const dpr = window.devicePixelRatio;
    const width = Math.max(1,Math.round(canvas.clientWidth*dpr));
    const height = Math.max(1,Math.round(canvas.clientHeight*dpr));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    gl.viewport(0,0,width,height);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    const frame = viewFrame(bounds,width,height,zoom,[azimuth,elevation]);
    for (const [name,value] of Object.entries(camera(azimuth,elevation))) {
      gl.uniform3fv(uniforms[name],value);
    }
    gl.uniform3fv(uniforms.origin,frame.origin);
    gl.uniform2f(uniforms.halfSize,frame.halfWidth,frame.halfHeight);
    gl.uniform1f(uniforms.depthRange,frame.depthRange);
    for (const {id,color} of model.strands) {
      const {buffer,count} = buffers.get(id);
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      gl.vertexAttribPointer(position,3,gl.FLOAT,false,24,0);
      gl.vertexAttribPointer(normal,3,gl.FLOAT,false,24,12);
      const rgb = [1,3,5].map(offset=>parseInt(color.slice(offset,offset+2),16)/255);
      gl.uniform3fv(uniforms.color,rgb);
      gl.drawArrays(gl.TRIANGLES,0,count);
    }
    return frame;
  }

  return {setGeometry,draw};
}

export function projectDepth(point,azimuth,elevation) {
  return dot(point,camera(azimuth,elevation).eye);
}


