// Draws knots as silk-wound cord. Light is neutral white and a surface facing the viewer keeps
// the chosen colour almost unchanged, because this picture is what the maker judges colour by.
// The page is one canvas; every knot on it is a "tile" given as a centre and a scale in CSS pixels.
import {program,cover} from "./gl.mjs";
import {channels} from "./color.mjs";
import {isMetal} from "./swatches.mjs";

const sides=14, stride=44, shadowSize=1024, glowSize=256;
const place=`
layout(location=0) in vec3 position; layout(location=1) in vec3 normal; layout(location=2) in vec3 along; layout(location=3) in vec2 run;
uniform mat3 view; uniform vec2 scale, shift; uniform float reach, swell;`;
const cordVertex=place+`
uniform mat3 light; uniform float bias;
out vec3 n, t; out vec2 s; out vec3 lit;
void main(){
  vec3 p=view*(position+normal*swell);
  gl_Position=vec4(p.xy*scale+shift,-p.z/reach*.9,1.);
  n=view*normal;t=view*along;s=run;
  lit=light*(position+normal*bias)/reach*vec3(.5,.5,-.5)+.5;
}`;
const cordFragment=`
in vec3 n, t; in vec2 s; in vec3 lit; out vec4 color;
uniform vec3 before, after; uniform vec2 metal; uniform float origin, front, pulse, opacity;
uniform highp sampler2DShadow shade;
vec3 lin(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c));}
vec3 srgb(vec3 c){c=clamp(c,0.,1.);return mix(12.92*c,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));}
float hash(float x){return fract(sin(x*127.1)*43758.5453);}
const vec3 key=normalize(vec3(-.48,.62,.74));
/** A plain studio: a bright band above, a soft one to the side, dark floor. */
float studio(vec3 r){return .16+1.25*smoothstep(.15,.62,r.y)*smoothstep(1.02,.72,r.y)+.55*smoothstep(.35,.8,-r.x)+.28*smoothstep(-.2,.5,r.z);}
void main(){
  vec3 N=normalize(n),T=normalize(t),V=vec3(0.,0.,1.);
  float ragged=.022*(hash(floor(s.x*9.))-.5);
  float dyed=1.-smoothstep(front-.03,front,abs(s.y-origin)+ragged);
  vec3 base=lin(mix(before,after,dyed));float shiny=mix(metal.x,metal.y,dyed);
  float shadow=0.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++)shadow+=texture(shade,vec3(lit.xy+vec2(x,y)*1.3/${shadowSize}.,lit.z));
  shadow/=9.;
  float facing=max(0.,N.z),diffuse=max(0.,dot(N,key));
  // Silk is wound round the paper core: threads run across the cord and catch light along it.
  vec3 thread=normalize(cross(T,N)),H=normalize(key+V);
  float wind=s.x*11.+atan(dot(N,vec3(0.,1.,0.)),N.z+1e-4)*.35,fine=clamp(1.15-fwidth(wind)*1.5,0.,1.);
  float strand=.5+.5*cos(wind*6.28318);
  float relief=1.-fine*.15*(1.-strand);
  float across=dot(thread,H),sheen=pow(max(0.,1.-across*across),46.)*max(0.,dot(N,key))*(.8+.2*hash(floor(wind)));
  float valley=mix(.62,1.,smoothstep(0.,.62,facing));
  vec3 silk=base*(.50+.09*N.y+.62*diffuse*mix(.28,1.,shadow))*valley*relief
    +base*.16*pow(1.-facing,2.5)+(vec3(.55)+base*.45)*sheen*.20*shadow;
  float room=studio(reflect(-V,normalize(N+T*(strand-.5)*.16*fine)));
  vec3 foil=base*(.24+.86*room*mix(.42,1.,shadow))*mix(.7,1.,facing)*relief+vec3(1.,.97,.9)*pow(max(0.,dot(N,H)),70.)*.5*shadow;
  vec3 c=mix(silk,foil,shiny);
  float run=exp(-pow((s.y-pulse)*13.,2.));
  c=mix(c,c+vec3(.9)*(.35+.65*facing),run*.62);
  // The dye front glistens while it is wet.
  float wet=smoothstep(front-.075,front-.012,abs(s.y-origin))*dyed*step(front,1.1);
  c+=wet*.16;
  color=vec4(srgb(c)*opacity,opacity);
}`;
const flatVertex=place+`void main(){vec3 p=view*(position+normal*swell);gl_Position=vec4(p.xy*scale+shift,-p.z/reach*.9,1.);}`;
const flatFragment=`uniform vec3 tint; out vec4 color; void main(){color=vec4(tint,1.);}`;
const blurFragment=`in vec2 uv; out vec4 color; uniform sampler2D source; uniform vec2 step_;
void main(){vec4 c=vec4(0.);float w=0.;for(int i=-8;i<=8;i++){float g=exp(-float(i*i)/26.);c+=texture(source,uv+step_*float(i))*g;w+=g;}color=c/w;}`;
const glowVertex=`uniform vec4 box; out vec2 uv; void main(){uv=vec2(gl_VertexID&1,gl_VertexID>>1);gl_Position=vec4(box.xy+(uv*2.-1.)*box.zw,0.,1.);}`;
const glowFragment=`in vec2 uv; out vec4 color; uniform sampler2D source; uniform float strength, ink;
void main(){vec4 c=texture(source,uv);vec2 e=smoothstep(0.,.1,uv)*smoothstep(1.,.9,uv);float a=c.a*strength*e.x*e.y;
  color=vec4(mix(c.rgb/max(c.a,.001),vec3(.05,.05,.08),ink)*a,a);}`;

export function axes(yaw,pitch){
  const a=yaw*Math.PI/180, e=pitch*Math.PI/180;
  const right=[Math.cos(a),0,-Math.sin(a)], eye=[Math.sin(a)*Math.cos(e),Math.sin(e),Math.cos(a)*Math.cos(e)];
  const up=[eye[1]*right[2]-eye[2]*right[1],eye[2]*right[0]-eye[0]*right[2],eye[0]*right[1]-eye[1]*right[0]];
  return {right,up,eye};
}
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=a=>{const l=Math.hypot(...a)||1;return [a[0]/l,a[1]/l,a[2]/l];};

/** Tube around a centre line, with a frame carried along so the winding does not twist. */
export function tube(line,radius,closed=false){
  const n=line.length/3, data=new Float32Array(n*(sides+1)*stride/4);
  const at=i=>[line[i*3],line[i*3+1],line[i*3+2]];
  let lateral=null, length=0, o=0;
  const total=new Float32Array(n);
  for(let i=1;i<n;i++)total[i]=total[i-1]+Math.hypot(line[i*3]-line[i*3-3],line[i*3+1]-line[i*3-2],line[i*3+2]-line[i*3-1]);
  for(let i=0;i<n;i++){
    const a=at(closed&&i===0?n-2:Math.max(0,i-1)), b=at(closed&&i===n-1?1:Math.min(n-1,i+1));
    const tangent=norm([b[0]-a[0],b[1]-a[1],b[2]-a[2]]);
    if(!lateral)lateral=norm(cross(Math.abs(tangent[2])<.9?[0,0,1]:[1,0,0],tangent));
    const d=lateral[0]*tangent[0]+lateral[1]*tangent[1]+lateral[2]*tangent[2];
    lateral=norm([lateral[0]-d*tangent[0],lateral[1]-d*tangent[1],lateral[2]-d*tangent[2]]);
    const side=cross(tangent,lateral);
    length=total[i];
    for(let k=0;k<=sides;k++){
      const w=k/sides*Math.PI*2, c=Math.cos(w), s=Math.sin(w);
      for(let j=0;j<3;j++){const v=lateral[j]*c+side[j]*s;data[o+j]=line[i*3+j]+v*radius;data[o+3+j]=v;data[o+6+j]=tangent[j];}
      data[o+9]=length/(radius*2);data[o+10]=length/(total[n-1]||1);
      o+=stride/4;
    }
  }
  return data;
}
function tubeIndices(n){
  const out=new Uint32Array((n-1)*sides*6+sides*6);
  let o=0;
  for(let i=0;i<n-1;i++)for(let k=0;k<sides;k++){const a=i*(sides+1)+k,b=a+sides+1;out.set([a,a+1,b,a+1,b+1,b],o);o+=6;}
  // Flat ends: a fan over the first and last ring.
  for(const ring of [0,n-1])for(let k=1;k<sides-1;k++){const a=ring*(sides+1);out.set([a,a+k,a+k+1],o);o+=3;}
  return out.subarray(0,o);
}

export function createRenderer(canvas){
  const gl=canvas.getContext("webgl2",{antialias:true,alpha:true,premultipliedAlpha:true});
  if(!gl)throw new Error("この環境では立体表示に必要なWebGL2を使えません。配色は下の束で確かめられます。");
  let cord, flat, blur, glow, shadowMap, glowMaps, cache=new Map(), indices=new Map(), empty;
  function target(width,height,depth){
    const texture=gl.createTexture(), frame=gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.texStorage2D(gl.TEXTURE_2D,1,depth?gl.DEPTH_COMPONENT24:gl.RGBA8,width,height);
    for(const [k,v] of [[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR]])gl.texParameteri(gl.TEXTURE_2D,k,v);
    if(depth){gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL);}
    gl.bindFramebuffer(gl.FRAMEBUFFER,frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,depth?gl.DEPTH_ATTACHMENT:gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);
    if(depth){gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);}
    return {texture,frame};
  }
  function init(){
    cord=program(gl,cordVertex,cordFragment);flat=program(gl,flatVertex,flatFragment);
    blur=program(gl,cover,blurFragment);glow=program(gl,glowVertex,glowFragment);
    shadowMap=target(shadowSize,shadowSize,true);glowMaps=[target(glowSize,glowSize),target(glowSize,glowSize)];
    cache=new Map();indices=new Map();empty=gl.createVertexArray();
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  }
  init();
  function indexFor(n){
    if(!indices.has(n)){
      const data=tubeIndices(n), buffer=gl.createBuffer();
      gl.bindVertexArray(null);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,buffer);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,data,gl.STATIC_DRAW);
      indices.set(n,{buffer,count:data.length});
    }
    return indices.get(n);
  }
  function free(entry){for(const lane of entry.lanes){gl.deleteBuffer(lane.buffer);gl.deleteVertexArray(lane.array);}}
  /** GPU copy of a shape. A shape whose `version` changes (one being re-tied) is uploaded again. */
  function mesh(shape){
    let entry=cache.get(shape.key);
    if(entry&&(entry.lanes.length!==shape.lanes.length||entry.points!==shape.lanes[0]?.length)){free(entry);cache.delete(shape.key);entry=null;}
    if(entry&&entry.version===shape.version){cache.delete(shape.key);cache.set(shape.key,entry);return entry;}
    const fresh=!entry;
    entry??={lanes:[],points:shape.lanes[0]?.length};
    shape.lanes.forEach((line,i)=>{
      const data=tube(line,shape.radii?.[i]??shape.radius,shape.closed?.[i]);
      if(fresh){
        const buffer=gl.createBuffer(), array=gl.createVertexArray(), index=indexFor(line.length/3);
        gl.bindVertexArray(array);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
        [[3,0],[3,12],[3,24],[2,36]].forEach(([size,offset],k)=>{gl.enableVertexAttribArray(k);gl.vertexAttribPointer(k,size,gl.FLOAT,false,stride,offset);});
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,index.buffer);
        gl.bindVertexArray(null);
        entry.lanes.push({buffer,array,count:index.count});
      }
      gl.bindBuffer(gl.ARRAY_BUFFER,entry.lanes[i].buffer);
      gl.bufferData(gl.ARRAY_BUFFER,data,shape.version===undefined?gl.STATIC_DRAW:gl.DYNAMIC_DRAW);
    });
    entry.version=shape.version;
    cache.set(shape.key,entry);
    if(cache.size>18){const [key,old]=cache.entries().next().value;free(old);cache.delete(key);}
    return entry;
  }
  const matrix=(a,b,c)=>[a[0],b[0],c[0],a[1],b[1],c[1],a[2],b[2],c[2]];
  function lanes(entry){for(const lane of entry.lanes){gl.bindVertexArray(lane.array);gl.drawElements(gl.TRIANGLES,lane.count,gl.UNSIGNED_INT,0);}}

  function drawTile(tile,width,height,night){
    const {shape,x,y,scale,yaw,pitch,cords,pulse,opacity=1}=tile;
    if(!shape.lanes.length)return;
    const entry=mesh(shape), {right,up,eye}=axes(yaw,pitch), view=matrix(right,up,eye);
    const reach=Math.hypot(...shape.half)+shape.radius*2;
    // Light axes are tied to the viewer, so the shading stays put while the work turns.
    const mixAxes=(a,b,c)=>[0,1,2].map(i=>right[i]*a+up[i]*b+eye[i]*c), key=norm([-.48,.62,.74]);
    const lr=norm([key[2],0,-key[0]]), lu=cross(key,lr);
    const light=matrix(mixAxes(...lr),mixAxes(...lu),mixAxes(...key));

    gl.bindFramebuffer(gl.FRAMEBUFFER,shadowMap.frame);gl.viewport(0,0,shadowSize,shadowSize);
    gl.enable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.clear(gl.DEPTH_BUFFER_BIT);
    flat.use();
    gl.uniformMatrix3fv(flat.u.view,false,light);gl.uniform1f(flat.u.reach,reach*.9);gl.uniform1f(flat.u.swell,0);
    gl.uniform2f(flat.u.scale,1/reach,1/reach);gl.uniform2f(flat.u.shift,0,0);
    lanes(entry);

    const span=reach*1.45;
    gl.bindFramebuffer(gl.FRAMEBUFFER,glowMaps[0].frame);gl.viewport(0,0,glowSize,glowSize);
    gl.disable(gl.DEPTH_TEST);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniformMatrix3fv(flat.u.view,false,view);gl.uniform2f(flat.u.scale,1/span,1/span);gl.uniform1f(flat.u.reach,reach);
    entry.lanes.forEach((lane,i)=>{
      gl.uniform3fv(flat.u.tint,channels(cords[i].front<.5?cords[i].before:cords[i].after));
      gl.bindVertexArray(lane.array);gl.drawElements(gl.TRIANGLES,lane.count,gl.UNSIGNED_INT,0);
    });
    gl.bindVertexArray(empty);blur.use();gl.activeTexture(gl.TEXTURE0);
    for(const [from,to,step] of [[0,1,[1.5/glowSize,0]],[1,0,[0,1.5/glowSize]]]){
      gl.bindFramebuffer(gl.FRAMEBUFFER,glowMaps[to].frame);gl.bindTexture(gl.TEXTURE_2D,glowMaps[from].texture);
      gl.uniform1i(blur.u.source,0);gl.uniform2fv(blur.u.step_,step);gl.drawArrays(gl.TRIANGLES,0,3);
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,canvas.width,canvas.height);
    gl.enable(gl.BLEND);glow.use();
    const sx=2/width, sy=2/height, cx=x*sx-1, cy=1-y*sy, box=span*scale;
    gl.bindTexture(gl.TEXTURE_2D,glowMaps[0].texture);gl.uniform1i(glow.u.source,0);
    // Coloured light bleeding onto the ground, then a tighter soft shadow under it.
    for(const [drop,grow,strength,ink] of [[.075,1.05,night?.34:.30,night?.25:.08],[.032,1,night?.5:.24,.9]]){
      gl.uniform4f(glow.u.box,cx+drop*.35*box*sx,cy-drop*box*sy,box*grow*sx,box*grow*sy);
      gl.uniform1f(glow.u.strength,strength*opacity);gl.uniform1f(glow.u.ink,ink);
      gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
    }

    gl.enable(gl.DEPTH_TEST);gl.clear(gl.DEPTH_BUFFER_BIT);cord.use();
    const {u}=cord;
    gl.uniformMatrix3fv(u.view,false,view);gl.uniformMatrix3fv(u.light,false,light);
    gl.uniform2f(u.scale,scale*sx,scale*sy);gl.uniform2f(u.shift,cx,cy);gl.uniform1f(u.reach,reach);
    gl.uniform1f(u.swell,0);gl.uniform1f(u.bias,shape.radius*.12);gl.uniform1f(u.opacity,opacity);
    gl.bindTexture(gl.TEXTURE_2D,shadowMap.texture);gl.uniform1i(u.shade,0);
    entry.lanes.forEach((lane,i)=>{
      const c=cords[i];
      gl.uniform3fv(u.before,channels(c.before));gl.uniform3fv(u.after,channels(c.after));
      gl.uniform2f(u.metal,isMetal(c.before)?1:0,isMetal(c.after)?1:0);
      gl.uniform1f(u.origin,c.origin);gl.uniform1f(u.front,c.front);
      gl.uniform1f(u.pulse,pulse?.cords.has(i)?pulse.at:-9);
      gl.bindVertexArray(lane.array);gl.drawElements(gl.TRIANGLES,lane.count,gl.UNSIGNED_INT,0);
    });
  }
  function draw(tiles,{night=false,width=canvas.clientWidth,height=canvas.clientHeight,ratio=Math.min(devicePixelRatio,2)}={}){
    if(!width||!height||gl.isContextLost())return;
    const w=Math.round(width*ratio),h=Math.round(height*ratio);
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    for(const tile of tiles)drawTile(tile,width,height,night);
  }
  return {draw,restore:init};
}

/** The cord nearest to a point on the page, frontmost first, and how far along it that point is. */
export function pickCord({shape,x,y,scale,yaw,pitch},px,py,tolerance){
  const {right,up,eye}=axes(yaw,pitch);
  let best=null;
  shape.lanes.forEach((line,cord)=>{
    const n=line.length/3;
    let near=null, ax=0, ay=0, az=0;
    for(let i=0;i<n;i++){
      const [p,q,r]=[line[i*3],line[i*3+1],line[i*3+2]];
      const bx=x+scale*(p*right[0]+q*right[1]+r*right[2]), by=y-scale*(p*up[0]+q*up[1]+r*up[2]), bz=p*eye[0]+q*eye[1]+r*eye[2];
      if(i){
        const dx=bx-ax, dy=by-ay, t=Math.max(0,Math.min(1,((px-ax)*dx+(py-ay)*dy)/(dx*dx+dy*dy||1)));
        const d=Math.hypot(ax+dx*t-px,ay+dy*t-py), depth=az+(bz-az)*t;
        // Within the cord's own thickness the frontmost pass wins; outside it, the nearest.
        const rank=Math.max(0,d-(shape.radii?.[cord]??shape.radius)*scale);
        if(!near||rank<near.rank-.25||(rank<near.rank+.25&&depth>near.depth))near={cord,rank,depth,at:(i-1+t)/(n-1)};
      }
      ax=bx;ay=by;az=bz;
    }
    if(near&&near.rank<=tolerance&&(!best||near.rank<best.rank-.25||(near.rank<best.rank+.25&&near.depth>best.depth)))best=near;
  });
  return best;
}
