// The background is a sheet of washi. Dye in the colours of the work soaks into it along the fibres
// and lies in thin suminagashi bands, deeper towards the top as in a woodblock print's bokashi.
// At night the sheet becomes lacquer with a drift of gold dust behind the work.
// It moves only while something is happening and settles within five seconds, so it neither
// distracts from judging a colour nor runs the battery down.
import {program,cover} from "./gl.mjs";
import {tints} from "./color.mjs";

// Fibres of the sheet, drawn once per size: r = long kozo fibres, g = cloudiness and tooth.
const sheetFragment=`
in vec2 uv; out vec4 color; uniform vec2 size; uniform float unit;
vec3 hash(vec2 p){return fract(sin(vec3(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3)),dot(p,vec2(419.2,371.9))))*43758.5453);}
float value(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);
  return mix(mix(hash(i).x,hash(i+vec2(1,0)).x,f.x),mix(hash(i+vec2(0,1)).x,hash(i+vec2(1,1)).x,f.x),f.y);}
float fibres(vec2 q,float seed,float thick){
  vec2 cell=floor(q);float best=0.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++)for(int k=0;k<2;k++){
    vec2 c=cell+vec2(x,y);vec3 h=hash(c+seed+float(k)*17.3),g=hash(c*1.7+seed+float(k)*5.1);
    float a=h.z*6.2832,l=.3+.6*g.x;
    vec2 d=q-c-h.xy;d=mat2(cos(a),-sin(a),sin(a),cos(a))*d;
    d.y+=(g.y-.5)*1.3*d.x*d.x+.05*sin(d.x*9.+g.z*6.);
    float along=smoothstep(l,l*.55,abs(d.x));
    best=max(best,along*smoothstep(thick,thick*.25,abs(d.y))*(.35+.65*g.z));
  }
  return best;
}
void main(){
  vec2 q=uv*size/unit;
  float f=max(fibres(q/120.,3.,.010),max(.75*fibres(q/62.,41.,.013),.5*fibres(q/34.,97.,.018)));
  vec2 w=mat2(.8,.6,-.6,.8)*q;
  float tooth=value(q*.71)*.35+value(w*.33)*.35+value(w/23.)*.3;
  color=vec4(f,tooth,value(q/70.+9.),1.);
}`;
const fragment=`
in vec2 uv; out vec4 color;
uniform vec2 size; uniform float time, spread, night, plain, unit;
uniform vec3 before[5], after[5]; uniform vec2 drop; uniform vec4 clear; uniform sampler2D sheet;
vec2 hash(vec2 p){p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3)));return fract(sin(p)*43758.5453)*2.-1.;}
float noise(vec2 p){
  vec2 i=floor(p),f=p-i,u=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(dot(hash(i),f),dot(hash(i+vec2(1,0)),f-vec2(1,0)),u.x),
    mix(dot(hash(i+vec2(0,1)),f-vec2(0,1)),dot(hash(i+vec2(1,1)),f-vec2(1,1)),u.x),u.y);
}
vec3 pick(vec3 set[5],float s){
  s=fract(s)*5.;int i=int(s);float t=smoothstep(.12,.88,s-float(i));
  return mix(set[i],set[(i+1)%5],t);
}
vec3 rgb(vec3 c){
  float l=c.x+.3963377774*c.y+.2158037573*c.z,m=c.x-.1055613458*c.y-.0638541728*c.z,s=c.x-.0894841775*c.y-1.291485548*c.z;
  l=l*l*l;m=m*m*m;s=s*s*s;
  vec3 v=clamp(vec3(4.0767416621*l-3.3077115913*m+.2309699292*s,-1.2684380046*l+2.6097574011*m-.3413193965*s,-.0041960863*l-.7034186147*m+1.707614701*s),0.,1.);
  return mix(12.92*v,1.055*pow(v,vec3(1./2.4))-.055,step(.0031308,v));
}
/** Gold dust: small cut squares of leaf, gathered into a drift. */
float dust(vec2 q,float density,out float tone){
  // Every other row is shifted by its own amount, so the cells never line up into a grid.
  q.x+=fract(sin(floor(q.y)*57.31)*917.7)*31.;
  vec2 cell=floor(q),h=hash(cell)*.5+.5,g=hash(cell+71.)*.5+.5;
  float a=g.x*3.1416,r=mix(.06,.2,g.y*g.y*g.y);
  vec2 d=q-cell-.2-h*.6;d=abs(mat2(cos(a),-sin(a),sin(a),cos(a))*d);
  tone=.35+.65*fract(h.x*7.3+g.y*3.1);
  return step(fract(h.y*13.7+g.x),density)*smoothstep(r,r*.6,max(d.x,d.y));
}
void main(){
  vec2 p=(uv-.5)*size/max(size.x,size.y);
  vec4 paper=texture(sheet,uv);
  float fibre=paper.r*(1.-night),tooth=(paper.g-.5)*(1.-night);
  vec2 r=mat2(.95,.30,-.30,.95)*p;
  float t=time*.05;
  float a=noise(r*1.35+vec2(t,3.)),b=noise(r*1.35+vec2(7.,-t));
  float flow=r.y*.8+.46*a+.22*noise(r*2.4+vec2(b,a)*1.1-t*.7);
  // Suminagashi: each band has a hard, slightly trembling edge where pigment gathers, then fades to clear water.
  float lane=flow*19.+1.5*noise(vec2(flow*7.,2.)+r*.6)+.10*noise(r*21.),x=fract(lane),id=floor(lane);
  float seen=(1.-plain)*smoothstep(-.02,.34,noise(r*1.6+vec2(-t*.6,11.))+.10);
  float width=clamp(fwidth(lane)*1.6,.015,.5),line=smoothstep(0.,width,x)*exp(-x*4.6);
  float jitter=fract(sin(id*91.7)*4375.5)-.5;
  float s=flow*.86+.16*b+t*.25+jitter*.07*seen;
  // Dye runs ahead along the fibres and is held back where the sheet is dense.
  float d=distance(p,drop)+.13*noise(r*3.4+t)+.10*noise(r*13.)*.6-fibre*.055+tooth*.05;
  float dyed=smoothstep(spread,spread-.2,d);
  vec3 lab=mix(pick(before,s),pick(after,s),dyed);
  float shade=0.,chroma=1.;
  shade-=seen*line*mix(.085,-.07,night)*(.75+.7*jitter);chroma+=seen*line*1.1;
  float bokashi=(1.-plain)*smoothstep(.66,1.,uv.y+.05*a);
  shade-=bokashi*mix(.022,.03,night);chroma+=bokashi*.3;
  float edge=dyed*(1.-dyed)*4.;
  shade-=edge*mix(.018,-.03,night);chroma+=edge*.35;
  shade+=fibre*mix(.032,.020,plain)*(paper.b>.45?-1.:1.)+tooth*.018;
  shade+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)*.006;
  // The band that keeps text readable (see grounds in color.mjs).
  lab.x+=clamp(shade,-.07,.045);lab.yz*=clamp(chroma,1.,1.7);
  if(night>.5){
    // Lacquer: one broad soft reflection, and gold only where no text lies.
    lab.x+=.022*exp(-pow((r.y-.16+.05*a)*5.,2.));
    vec2 inside=smoothstep(clear.xy,clear.xy+.07,uv)*(1.-smoothstep(clear.zw-.07,clear.zw,uv));
    float drift=smoothstep(.02,.42,noise(r*2.6+vec2(4.,9.))*.7+.46-abs((uv.y-clear.y)/max(.01,clear.w-clear.y)-.24)*1.5)*inside.x*inside.y;
    vec2 q=gl_FragCoord.xy/unit;float tone,k=dust(mat2(.8,.6,-.6,.8)*q/13.,drift*.42,tone),tone2,k2=dust(mat2(.6,-.8,.8,.6)*q/5.+37.,drift*drift*.5,tone2);
    lab=mix(lab,vec3(.42+.40*tone,.012,.055+.06*tone),k);lab=mix(lab,vec3(.40+.30*tone2,.01,.08),k2*.8);
  }
  color=vec4(rgb(lab),1.);
}`;
const longSide=1600, frame=1000/30, settle=4200;

export function createAtmosphere(canvas,{still}){
  const gl=canvas.getContext("webgl2",{antialias:false,alpha:false,powerPreference:"low-power"});
  if(!gl)return {dye(){},stir(){},redraw(){},leave(){},canvas};
  // An opaque canvas is black until it is drawn; keep it out of sight so the page colour shows instead.
  const show=drawn=>{canvas.style.visibility=drawn?"":"hidden";};
  show(false);
  let shader=null, before=null, after=null, drop=[0,0], spread=9, dyedAt=0, moving=0, clock=40+Math.random()*60, last=0, request=0, ground="mist";
  let sheet=null, sheetTexture=null, clear=[0,0,1,1];
  const init=()=>{shader=program(gl,cover,fragment);sheet=program(gl,cover,sheetFragment);sheetTexture=null;gl.bindVertexArray(gl.createVertexArray());};
  const unit=()=>canvas.width/Math.max(1,canvas.clientWidth);
  function makeSheet(){
    if(sheetTexture)gl.deleteTexture(sheetTexture);
    sheetTexture=gl.createTexture();
    const frame=gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D,sheetTexture);
    gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,canvas.width,canvas.height);
    for(const [k,v] of [[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_MIN_FILTER,gl.LINEAR]])gl.texParameteri(gl.TEXTURE_2D,k,v);
    gl.bindFramebuffer(gl.FRAMEBUFFER,frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,sheetTexture,0);
    sheet.use();gl.viewport(0,0,canvas.width,canvas.height);
    gl.uniform2f(sheet.u.size,canvas.width,canvas.height);gl.uniform1f(sheet.u.unit,unit());
    gl.drawArrays(gl.TRIANGLES,0,3);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.deleteFramebuffer(frame);
  }
  init();
  function draw(){
    if(!after||!shader)return;
    if(!sheetTexture)makeSheet();
    shader.use();
    const {u}=shader;
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.uniform2f(u.size,canvas.width,canvas.height);
    gl.uniform1f(u.time,clock);gl.uniform1f(u.spread,spread);
    gl.uniform1f(u.night,ground==="night"?1:0);gl.uniform1f(u.plain,ground==="plain"?1:0);gl.uniform1f(u.unit,unit());gl.uniform4fv(u.clear,clear);
    gl.uniform3fv(u.before,before.flat());gl.uniform3fv(u.after,after.flat());
    gl.uniform2fv(u.drop,drop);
    gl.drawArrays(gl.TRIANGLES,0,3);
    show(true);
  }
  function tick(now){
    request=0;
    const quiet=still();
    if(now-last<frame&&!quiet){request=requestAnimationFrame(tick);return;}
    const passed=Math.min(80,now-last);last=now;
    const energy=Math.max(0,1-(now-moving)/settle);
    if(!quiet)clock+=passed/1000*energy*energy*1.6;
    spread=quiet?9:-.2+Math.pow((now-dyedAt)/1300,.8)*1.5;
    draw();
    if(!quiet&&!document.hidden&&(energy>0||spread<1.9))request=requestAnimationFrame(tick);
  }
  const wake=()=>{if(!request){last=performance.now()-frame;request=requestAnimationFrame(tick);}};
  function resize(){
    const k=Math.min(1,longSide/Math.max(canvas.clientWidth,canvas.clientHeight,1));
    const w=Math.max(1,Math.round(canvas.clientWidth*k)), h=Math.max(1,Math.round(canvas.clientHeight*k));
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;sheetTexture=null;draw();} // Resizing clears it to black: draw before this frame is shown.
    wake();
  }
  new ResizeObserver(resize).observe(canvas);
  canvas.addEventListener("webglcontextlost",e=>{e.preventDefault();shader=null;show(false);});
  canvas.addEventListener("webglcontextrestored",()=>{init();wake();});
  return {
    canvas,
    /** Dye the background with new colours, spreading from a point on the page. */
    dye(colors,next,at){
      const target=tints(colors,next);
      const now=performance.now();
      if(after&&JSON.stringify(target)===JSON.stringify(after)&&next===ground)return;
      // A new drop while the last is spreading: start from whatever covers more of the page.
      if(after&&spread>.45)before=after;
      after=target;before??=target;ground=next;
      const w=canvas.clientWidth||1,h=canvas.clientHeight||1,long=Math.max(w,h);
      drop=at?[(at[0]-w/2)/long,(h/2-at[1])/long]:[0,.05];
      dyedAt=moving=now;spread=0;
      wake();
    },
    /** The part of the page without text: gold dust is laid only there. */
    leave(box){
      const w=canvas.clientWidth||1,h=canvas.clientHeight||1;
      clear=[box.left/w,1-box.bottom/h,box.right/w,1-box.top/h];wake();
    },
    stir(){moving=performance.now();wake();},
    redraw:draw
  };
}
