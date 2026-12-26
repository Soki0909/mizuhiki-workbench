// What a cord looks like, shared by the colour screen and the shape editor: the tube, silk and metal
// under a neutral white light, the shadow cords throw on each other, and the soft one on the ground.
// Light is neutral and a surface facing the viewer keeps the chosen colour almost unchanged,
// because this picture is what the maker judges colour by.
import {program,cover} from "./gl.mjs";
import {channels} from "./color.mjs";
import {lookOf,parseCord} from "./thread.mjs";

const whole=[-1,2];
const sides=14, stride=44, glowSize=256;
// The editor moves, turns and scales parts while they are dragged. Left at zero, these uniforms do nothing.
const place=`
layout(location=0) in vec3 position; layout(location=1) in vec3 normal; layout(location=2) in vec3 along; layout(location=3) in vec2 run;
uniform mat3 view; uniform vec2 scale, shift; uniform float reach, swell;
uniform vec3 origin_, pivot, offset; uniform float angle, grow, thick, girth; uniform vec2 laid;
// How much of the cord has been laid down: outside this stretch it has no thickness, and its tips are rounded.
float body(){vec2 e=clamp(vec2(run.y-laid.x,laid.y-run.y)/.006,0.,1.);return sqrt(e.x*e.y);}
vec3 turned(vec3 v){float c=cos(angle),s=sin(angle);return vec3(c*v.x-s*v.y,s*v.x+c*v.y,v.z);}
vec3 placed(){return turned((position-pivot)*(1.+grow)-normal*thick*grow+normal*swell-normal*girth*(1.-body()))+pivot+offset;}`;
const cordVertex=place+`
uniform mat3 light; uniform vec3 centre; uniform float bias, reached;
out vec3 n, t; out vec2 s; out vec3 lit;
void main(){
  vec3 world=placed(),facing=turned(normal),p=view*(world-origin_);
  gl_Position=vec4(p.xy*scale+shift,-p.z/reach*.9,1.);
  n=view*facing;t=view*turned(along);s=run;
  lit=light*(world-centre+facing*bias)/reached*vec3(.5,.5,-.5)+.5;
}`;
const cordFragment=size=>`
in vec3 n, t; in vec2 s; in vec3 lit; out vec4 color;
uniform vec3 before, after, before2, after2, paper; uniform vec2 pulse; uniform ivec2 look; uniform float origin, front, hush, opacity;
uniform highp sampler2DShadow shade;
vec3 lin(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c));}
vec3 srgb(vec3 c){c=clamp(c,0.,1.);return mix(12.92*c,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));}
float hash(float x){return fract(sin(x*127.1)*43758.5453);}
const vec3 key=normalize(vec3(-.48,.62,.74));
/** One kind of cord (see thread.mjs): its colour here, and how much of it is foil, bare paper. wide is a pixel in diameters. */
void material(int kind,vec3 a,vec3 b,float turn,float wide,out vec3 base,out vec2 made){
  base=lin(a);made=vec2(0.);
  if(kind==1||kind==2)made.x=1.;
  else if(kind==3){
    // A thin strip of foil laid in with the silk.
    float w=fract(turn*1.7),edge=max(.06,wide*1.7),line=(smoothstep(0.,edge,w)-smoothstep(.24,.24+edge,w))*smoothstep(1.4,.5,wide*1.7);
    base=mix(base,mix(base,vec3(.9,.92,.95),.72),line);made.x=line;
  }
  else if(kind==4)made.y=1.;
  else if(kind==5){
    // Silk wound with gaps, the foil ground showing between the turns.
    float w=fract(turn*.62),edge=max(.05,wide*.62),line=smoothstep(0.,edge,w)-smoothstep(.56,.56+edge,w);
    base=mix(lin(b),base,line);made.x=1.-line;
  }
  else if(kind==6)base=mix(base,lin(b),step(.5,s.y));
}
/** A plain studio: a bright band above, a soft one to the side, dark floor. */
float studio(vec3 r){return .2+1.1*smoothstep(.05,.62,r.y)*smoothstep(1.05,.7,r.y)+.5*smoothstep(.3,.85,-r.x)+.3*smoothstep(-.2,.5,r.z);}
/** One layer of winding at a given number of threads per diameter: height, slope along the cord, and each thread's own brightness. */
vec3 winding(float run,float density){float w=run*density,a=w*6.28318;return vec3(.5+.5*cos(a),sin(a),hash(floor(w+.5)));}
void main(){
  vec3 N=normalize(n),T=normalize(t),V=vec3(0.,0.,1.);
  float ragged=.022*(hash(floor(s.x*9.))-.5);
  float dyed=1.-smoothstep(front-.03,front,abs(s.y-origin)+ragged);
  vec3 base,was;vec2 made,had;
  float turn=s.x+.42*dot(cross(T,V),N),wide=length(vec2(dFdx(s.x),dFdy(s.x)));
  material(look.x,before,before2,turn,wide,was,had);material(look.y,after,after2,turn,wide,base,made);
  base=mix(was,base,dyed);made=mix(had,made,dyed);float shiny=made.x,bare=made.y;
  float shadow=0.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++)shadow+=texture(shade,vec3(lit.xy+vec2(x,y)*1.1/${size}.,lit.z));
  shadow/=9.;
  float facing=max(0.,N.z);
  // Thread is wound round the paper core at a slant. Real thread is finer than a small screen can show, so the
  // winding is drawn as fine as the pixels allow, passing from one density to half of it without a jump.
  vec2 dx=vec2(dFdx(s.x),dFdy(s.x));
  float level=max(0.,log2(18.*3.4*length(dx))),coarse=floor(level),part=smoothstep(.25,.75,level-coarse);
  float run=s.x+.11*dot(cross(T,V),N);
  vec3 thread=mix(winding(run,18.*exp2(-coarse)),winding(run,9.*exp2(-coarse)),part);
  float fine=smoothstep(3.2,1.4,level)*(1.-bare);
  vec3 M=normalize(N+T*thread.y*.34*fine);
  vec3 H=normalize(key+V),round_=normalize(cross(T,N));
  float wrap=max(0.,(dot(M,key)+.4)/1.4),lightness=wrap*mix(.42,1.,shadow);
  // Fibres run round the cord, so silk shines in a broad soft band rather than a hard white line.
  float across=dot(round_,H),sheen=pow(max(0.,1.-across*across),15.)*wrap*mix(.75,1.3,thread.z);
  // Where cords touch, light is lost between them: a thin line of the cord's own deeper colour.
  float seam=smoothstep(.52,.04,facing);
  vec3 deep=base*(.25+.55*base);
  vec3 silk=mix(base*(.33+.77*lightness),deep*(.5+.5*lightness),seam*.88);
  silk*=1.-fine*.24*(1.-thread.x);
  silk+=(base*.75+.2)*sheen*(1.-.85*bare)*.13*mix(.35,1.,shadow)*(1.-seam);
  // Metal is a foil thread: every turn catches the room a little differently.
  float room=studio(reflect(-V,normalize(M+T*(thread.z-.5)*.22*fine)));
  vec3 foil=mix(base*(.3+.78*room*mix(.45,1.,shadow)),deep*.62,seam*.85)*(1.-fine*.2*(1.-thread.x))
    +vec3(1.,.96,.88)*pow(max(0.,dot(M,H)),42.)*.42*shadow*mix(.5,1.4,thread.z);
  vec3 c=mix(silk,foil,shiny);
  // The chosen cord: its own sheen slides out both ways from the touch while the others step back.
  c+=(base*.6+.22)*exp(-pow((abs(s.y-pulse.x)-pulse.y)*11.,2.))*(.3+.7*facing)*.5;
  // The dye front glistens while it is wet.
  c+=smoothstep(front-.075,front-.012,abs(s.y-origin))*dyed*step(front,1.1)*.1;
  color=vec4(mix(srgb(c),paper,hush)*opacity,opacity);
}`;
const flatVertex=place+`uniform float core, lift; void main(){vec3 p=view*(placed()-origin_);
  // An outline lies flat at the height of the cord's centre line, plus lift.
  if(core>0.)p.z+=lift-(view*turned(normal)).z*(core+swell);
  gl_Position=vec4(p.xy*scale+shift,-p.z/reach*.9,1.);}`;
const flatFragment=`uniform vec3 tint; out vec4 color; void main(){color=vec4(tint,1.);}`;
const blurFragment=`in vec2 uv; out vec4 color; uniform sampler2D source; uniform vec2 step_;
void main(){vec4 c=vec4(0.);float w=0.;for(int i=-8;i<=8;i++){float g=exp(-float(i*i)/26.);c+=texture(source,uv+step_*float(i))*g;w+=g;}color=c/w;}`;
const glowVertex=`uniform vec4 box; out vec2 uv; void main(){uv=vec2(gl_VertexID&1,gl_VertexID>>1);gl_Position=vec4(box.xy+(uv*2.-1.)*box.zw,0.,1.);}`;
const glowFragment=`in vec2 uv; out vec4 color; uniform sampler2D source; uniform float strength, ink;
void main(){vec4 c=texture(source,uv);vec2 e=smoothstep(0.,.1,uv)*smoothstep(1.,.9,uv);float a=c.a*strength*e.x*e.y;
  color=vec4(mix(c.rgb/max(c.a,.001),vec3(.05,.05,.08),ink)*a,a);}`;

export const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export const norm=a=>{const l=Math.hypot(...a)||1;return [a[0]/l,a[1]/l,a[2]/l];};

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
/** The last `caps` indices are the two flat ends. */
export const caps=2*(sides-2)*3;
export function tubeIndices(n){
  const out=new Uint32Array((n-1)*sides*6+sides*6);
  let o=0;
  for(let i=0;i<n-1;i++)for(let k=0;k<sides;k++){const a=i*(sides+1)+k,b=a+sides+1;out.set([a,a+1,b,a+1,b+1,b],o);o+=6;}
  // Flat ends: a fan over the first and last ring.
  for(const ring of [0,n-1])for(let k=1;k<sides-1;k++){const a=ring*(sides+1);out.set([a,a+k,a+k+1],o);o+=3;}
  return out.subarray(0,o);
}

const second=cord=>channels(parseCord(cord).second??cord);
const matrix=(a,b,c)=>[a[0],b[0],c[0],a[1],b[1],c[1],a[2],b[2],c[2]];
const key=norm([-.48,.62,.74]), lr=norm([key[2],0,-key[0]]), lu=cross(key,lr);

/**
 * Draws one group of cords into an area of the canvas.
 * `cords[i]`: {array,count} from `upload`, before/after colours, and optionally move={offset,pivot,angle,scale,radius}.
 */
export function createCordPainter(gl,{shadowSize=1024}={}){
  const target=(width,height,depth)=>{
    const texture=gl.createTexture(), frame=gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.texStorage2D(gl.TEXTURE_2D,1,depth?gl.DEPTH_COMPONENT24:gl.RGBA8,width,height);
    for(const [k,v] of [[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR]])gl.texParameteri(gl.TEXTURE_2D,k,v);
    if(depth){gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL);}
    gl.bindFramebuffer(gl.FRAMEBUFFER,frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,depth?gl.DEPTH_ATTACHMENT:gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);
    if(depth){gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);}
    return {texture,frame};
  };
  const cord=program(gl,cordVertex,cordFragment(shadowSize)), flat=program(gl,flatVertex,flatFragment);
  const blur=program(gl,cover,blurFragment), glow=program(gl,glowVertex,glowFragment);
  const shadowMap=target(shadowSize,shadowSize,true), glowMaps=[0,1,2].map(()=>target(glowSize,glowSize)), empty=gl.createVertexArray();
  gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);

  /** Put a tube on the GPU. Give the previous result to refill it. */
  function upload(line,radius,closed,usage=gl.STATIC_DRAW,into=null){
    const data=tube(line,radius,closed);
    if(!into){
      const index=tubeIndices(line.length/3);
      into={array:gl.createVertexArray(),buffer:gl.createBuffer(),index:gl.createBuffer(),count:index.length};
      gl.bindVertexArray(into.array);gl.bindBuffer(gl.ARRAY_BUFFER,into.buffer);
      [[3,0],[3,12],[3,24],[2,36]].forEach(([size,offset],k)=>{gl.enableVertexAttribArray(k);gl.vertexAttribPointer(k,size,gl.FLOAT,false,stride,offset);});
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,into.index);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,index,gl.STATIC_DRAW);
      gl.bindVertexArray(null);
    }
    into.radius=radius;
    gl.bindBuffer(gl.ARRAY_BUFFER,into.buffer);gl.bufferData(gl.ARRAY_BUFFER,data,usage);
    return into;
  }
  function free({array,buffer,index}){gl.deleteBuffer(buffer);gl.deleteBuffer(index);gl.deleteVertexArray(array);}
  function mesh(u,{array,count,move,radius=0,laid=whole},swell=0,ends=true){
    gl.uniform3fv(u.offset,move?.offset??[0,0,0]);gl.uniform3fv(u.pivot,move?.pivot??[0,0,0]);
    gl.uniform1f(u.angle,move?.angle??0);gl.uniform1f(u.grow,(move?.scale??1)-1);gl.uniform1f(u.thick,move?.radius??0);
    gl.uniform1f(u.swell,swell);gl.uniform1f(u.girth,radius);gl.uniform2fv(u.laid,laid);
    gl.bindVertexArray(array);gl.drawElements(gl.TRIANGLES,ends?count:count-caps,gl.UNSIGNED_INT,0);
  }
  /**
   * `centre` and `reach`: a sphere round the cords. `origin`: the point shown at `at`, in clip space.
   * `scale`: clip units per model unit. `depth`: half the depth that must be kept. `outline`: {cords,core,lift,lines:[[colour,width]]}; needs a stencil buffer.
   */
  function paint(cords,{right,up,eye,centre=[0,0,0],reach,origin=[0,0,0],at=[0,0],scale,depth=reach,bias,night=false,opacity=1,pulse,outline}){
    const view=matrix(right,up,eye);
    // Light axes are tied to the viewer, so the shading stays put while the work turns.
    const mixAxes=(a,b,c)=>[0,1,2].map(i=>right[i]*a+up[i]*b+eye[i]*c);
    const light=matrix(mixAxes(...lr),mixAxes(...lu),mixAxes(...key));

    gl.bindFramebuffer(gl.FRAMEBUFFER,shadowMap.frame);gl.viewport(0,0,shadowSize,shadowSize);
    gl.enable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.clear(gl.DEPTH_BUFFER_BIT);
    flat.use();
    gl.uniform3fv(flat.u.origin_,centre);
    gl.uniformMatrix3fv(flat.u.view,false,light);gl.uniform1f(flat.u.reach,reach*.9);
    gl.uniform2f(flat.u.scale,1/reach,1/reach);gl.uniform2f(flat.u.shift,0,0);
    for(const c of cords)mesh(flat.u,c);

    const span=reach*1.45;
    gl.bindFramebuffer(gl.FRAMEBUFFER,glowMaps[0].frame);gl.viewport(0,0,glowSize,glowSize);
    gl.disable(gl.DEPTH_TEST);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniformMatrix3fv(flat.u.view,false,view);gl.uniform2f(flat.u.scale,1/span,1/span);gl.uniform1f(flat.u.reach,reach);
    for(const c of cords){gl.uniform3fv(flat.u.tint,channels((c.front??2)<.5?c.before:c.after));mesh(flat.u,c);}
    gl.bindVertexArray(empty);blur.use();gl.activeTexture(gl.TEXTURE0);
    // First a narrow blur, kept for the contact shadow; then a wide one on top of it.
    for(const [from,to,step] of [[0,1,[.3/glowSize,0]],[1,2,[0,.3/glowSize]],[2,1,[1.5/glowSize,0]],[1,0,[0,1.5/glowSize]]]){
      gl.bindFramebuffer(gl.FRAMEBUFFER,glowMaps[to].frame);gl.bindTexture(gl.TEXTURE_2D,glowMaps[from].texture);
      gl.uniform1i(blur.u.source,0);gl.uniform2fv(blur.u.step_,step);gl.drawArrays(gl.TRIANGLES,0,3);
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,gl.canvas.width,gl.canvas.height);
    gl.enable(gl.BLEND);glow.use();
    const from=centre.map((v,i)=>v-origin[i]), along=axis=>axis.reduce((sum,v,i)=>sum+v*from[i],0);
    const cx=at[0]+along(right)*scale[0], cy=at[1]+along(up)*scale[1];
    gl.uniform1i(glow.u.source,0);
    // Coloured light bleeding onto the ground, a soft shadow, and a close one where the cords rest on it.
    for(const [map,drop,grow,strength,ink] of [[0,.075,1.05,night?.34:.26,night?.25:.08],[0,.032,1,night?.5:.2,.9],[2,.014,1,night?.45:.26,.86]]){
      gl.bindTexture(gl.TEXTURE_2D,glowMaps[map].texture);
      gl.uniform4f(glow.u.box,cx+drop*.35*span*scale[0],cy-drop*span*scale[1],span*grow*scale[0],span*grow*scale[1]);
      gl.uniform1f(glow.u.strength,strength*opacity);gl.uniform1f(glow.u.ink,ink);
      gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
    }

    gl.enable(gl.DEPTH_TEST);gl.clear(gl.DEPTH_BUFFER_BIT);
    const aim=u=>{gl.uniformMatrix3fv(u.view,false,view);gl.uniform3fv(u.origin_,origin);gl.uniform2fv(u.scale,scale);gl.uniform2fv(u.shift,at);gl.uniform1f(u.reach,depth);};
    cord.use();aim(cord.u);
    const {u}=cord;
    gl.uniformMatrix3fv(u.light,false,light);gl.uniform3fv(u.centre,centre);gl.uniform1f(u.reached,reach);
    gl.uniform1f(u.bias,bias);gl.uniform1f(u.opacity,opacity);gl.uniform3fv(u.paper,night?[.13,.12,.13]:[.93,.91,.89]);
    gl.bindTexture(gl.TEXTURE_2D,shadowMap.texture);gl.uniform1i(u.shade,0);
    if(outline){gl.enable(gl.STENCIL_TEST);gl.clear(gl.STENCIL_BUFFER_BIT);gl.stencilOp(gl.KEEP,gl.KEEP,gl.REPLACE);}
    cords.forEach((c,i)=>{
      gl.uniform3fv(u.before,channels(c.before??c.after));gl.uniform3fv(u.after,channels(c.after));
      gl.uniform3fv(u.before2,second(c.before??c.after));gl.uniform3fv(u.after2,second(c.after));
      gl.uniform2i(u.look,lookOf(c.before??c.after),lookOf(c.after));
      gl.uniform1f(u.origin,c.origin??0);gl.uniform1f(u.front,c.front??2);
      gl.uniform2f(u.pulse,pulse?.origin??0,pulse?.cords.has(i)?pulse.at:-9);gl.uniform1f(u.hush,c.hush??0);
      // Remember where a marked cord is in front: its outline goes round those pixels.
      if(outline)gl.stencilFunc(gl.ALWAYS,outline.cords.includes(c)?1:0,1);
      mesh(u,c);
    });
    if(outline){
      // Slightly inflated tubes, so a selection reads on any colour without altering it. Pressed flat and
      // raised a little they clear the neighbours in a bundle but stay under a cord crossing above.
      flat.use();aim(flat.u);gl.uniform1f(flat.u.core,outline.core);
      gl.stencilFunc(gl.EQUAL,0,1);gl.stencilOp(gl.KEEP,gl.KEEP,gl.KEEP);gl.depthFunc(gl.LEQUAL);
      outline.lines.forEach(([color,swell],k)=>{gl.uniform1f(flat.u.lift,outline.lift*(1+.04*k));gl.uniform3fv(flat.u.tint,channels(color));for(const c of outline.cords)mesh(flat.u,c,swell,false);});
      gl.depthFunc(gl.LESS);gl.disable(gl.STENCIL_TEST);gl.uniform1f(flat.u.core,0);
    }
  }
  return {upload,free,paint};
}
