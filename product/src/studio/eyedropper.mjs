// 写真のスポイト：一本指で狙い、離すと色を取る。二本指で拡大と移動。写真はこの端末の中だけで扱う。

const aim=4, magnify=5, lensSize=112, largest=16e6;
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));

/** The view with the whole picture in the frame. `x`,`y`: where the picture's corner sits; `scale`: screen px per picture px. */
export function fitView(picture,frame){
  const scale=Math.min(frame.width/picture.width,frame.height/picture.height);
  return {scale,x:(frame.width-picture.width*scale)/2,y:(frame.height-picture.height*scale)/2};
}
/** Scale by `by` keeping the picture under `from`, which moves to `to`. The picture never leaves the frame. */
export function zoomView(view,by,from,to,picture,frame){
  const fit=fitView(picture,frame).scale, scale=clamp(view.scale*by,fit,Math.max(8,fit*8)), k=scale/view.scale;
  const place=(at,length,room)=>length<=room?(room-length)/2:clamp(at,room-length,0);
  return {scale,x:place(to.x-(from.x-view.x)*k,picture.width*scale,frame.width),y:place(to.y-(from.y-view.y)*k,picture.height*scale,frame.height)};
}
/** How many picture px the sample is wide: the same small square on the screen, so zooming in narrows it to one. */
export const sampleSide=scale=>Math.max(1,Math.round(aim/scale));
/** The middle of the sample by lightness, which passes over the gleam and the grooves between threads. */
export function sampleColor(data){
  const dots=[];
  for(let i=0;i<data.length;i+=4)if(data[i+3])dots.push([data[i],data[i+1],data[i+2]]);
  if(!dots.length)return null;
  dots.sort((a,b)=>a[0]+a[1]+a[2]-b[0]-b[1]-b[2]);
  const part=dots.slice(Math.floor(dots.length*.3),Math.ceil(dots.length*.8));
  return "#"+[0,1,2].map(k=>Math.round(part.reduce((s,d)=>s+d[k],0)/part.length).toString(16).padStart(2,"0")).join("");
}

/** `canvas`: the picture; `lens`: the magnifier; `mark`: a ring on the spot taken. `take(color)`: a colour was chosen. */
export function createEyedropper({canvas,lens,mark,zoomIn,zoomOut,whole,take}){
  const patch=document.createElement("canvas").getContext("2d",{willReadFrequently:true}), fingers=new Map();
  let image=null, view=null, spot=null, taken=null, aiming=false, pinched=false, due=0;
  const frame=()=>({width:canvas.clientWidth,height:canvas.clientHeight});
  const at=e=>{const r=canvas.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top};};
  const toScreen=p=>({x:view.x+p.x*view.scale,y:view.y+p.y*view.scale});
  const inside=p=>p.x>=0&&p.y>=0&&p.x<image.width&&p.y<image.height;
  const corner=p=>{const side=sampleSide(view.scale);return {side,x:clamp(Math.floor(p.x)-(side>>1),0,Math.max(0,image.width-side)),y:clamp(Math.floor(p.y)-(side>>1),0,Math.max(0,image.height-side))};};

  function colorAt(p){
    const {side,x,y}=corner(p);
    patch.canvas.width=patch.canvas.height=side;
    patch.drawImage(image,x,y,side,side,0,0,side,side);
    return sampleColor(patch.getImageData(0,0,side,side).data);
  }
  function paint(target,width,height,scale,x,y){
    const dpr=Math.min(3,devicePixelRatio||1), w=Math.round(width*dpr), h=Math.round(height*dpr), g=target.getContext("2d");
    if(target.width!==w||target.height!==h){target.width=w;target.height=h;}
    g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,w,h);
    g.setTransform(dpr*scale,0,0,dpr*scale,dpr*x,dpr*y);
    g.imageSmoothingEnabled=scale<3;g.imageSmoothingQuality="medium";
    g.drawImage(image,0,0);
    return g;
  }
  function draw(){
    due=0;
    if(!image||!canvas.clientWidth)return;
    const {width,height}=frame();
    paint(canvas,width,height,view.scale,view.x,view.y);
    const fit=fitView(image,{width,height}).scale;
    zoomOut.disabled=whole.disabled=view.scale<=fit*1.001;zoomIn.disabled=view.scale>=Math.max(8,fit*8)*.999;
    const ring=taken&&toScreen(taken);
    mark.hidden=!ring||aiming||ring.x<0||ring.y<0||ring.x>width||ring.y>height;
    if(ring){mark.style.left=ring.x+"px";mark.style.top=ring.y+"px";}
    lens.hidden=!aiming||!spot;
    if(lens.hidden)return;
    const p=toScreen(spot), scale=view.scale*magnify, half=lensSize/2, {side,x,y}=corner(spot);
    const g=paint(lens,lensSize,lensSize,scale,half-spot.x*scale,half-spot.y*scale);
    // The square that is sampled, in two tones so it shows on any colour.
    for(const [color,line] of [["#000",3],["#fff",1.5]]){g.strokeStyle=color;g.lineWidth=line/scale;g.strokeRect(x,y,side,side);}
    lens.style.setProperty("--c",colorAt(spot)??"transparent");
    // Above the finger; beside it where there is no room above.
    const above=p.y-lensSize-28>=-24;
    lens.style.left=clamp(above?p.x-half:p.x+(p.x<width/2?44:-44-lensSize),0,Math.max(0,width-lensSize))+"px";
    lens.style.top=(above?p.y-lensSize-28:Math.max(0,p.y-half))+"px";
  }
  const redraw=()=>{due||=requestAnimationFrame(draw);};
  function aimAt(point){
    const p={x:(point.x-view.x)/view.scale,y:(point.y-view.y)/view.scale};
    aiming=inside(p);if(aiming)spot=p;
    redraw();
  }
  function choose(){
    const color=aiming&&spot?colorAt(spot):null;
    if(color){taken=spot;mark.style.setProperty("--c",color);take(color);}
  }
  function zoom(by,from,to=from){view=zoomView(view,by,from,to,image,frame());redraw();}
  // The buttons close in on the spot taken, so one finger is enough to reach any place.
  function step(by){
    const {width,height}=frame(), middle={x:width/2,y:height/2}, p=taken&&toScreen(taken);
    zoom(by,p&&by>1?p:middle,middle);
  }

  canvas.onpointerdown=e=>{
    if(!image||e.button>0)return;
    canvas.setPointerCapture(e.pointerId);fingers.set(e.pointerId,at(e));
    if(fingers.size>1){pinched=true;aiming=false;redraw();}
    else aimAt(at(e));
  };
  canvas.onpointermove=e=>{
    if(!image)return;
    if(!fingers.has(e.pointerId)){if(e.pointerType==="mouse")aimAt(at(e));return;}
    if(!pinched){fingers.set(e.pointerId,at(e));aimAt(at(e));return;}
    const before=[...fingers.values()].slice(0,2);fingers.set(e.pointerId,at(e));
    const after=[...fingers.values()].slice(0,2);
    if(after.length<2)return;
    const middle=([a,b])=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2}), span=([a,b])=>Math.max(1,Math.hypot(a.x-b.x,a.y-b.y));
    zoom(span(after)/span(before),middle(before),middle(after));
  };
  // A pinch takes no colour, also when its last finger leaves.
  const lift=chosen=>e=>{
    if(!fingers.delete(e.pointerId))return;
    if(chosen&&!pinched)choose();
    if(!fingers.size)pinched=false;
    if(e.pointerType!=="mouse"||!chosen)aiming=false;
    redraw();
  };
  canvas.onpointerup=lift(true);canvas.onpointercancel=lift(false);
  canvas.onpointerleave=e=>{if(!fingers.size&&e.pointerType==="mouse"){aiming=false;redraw();}};
  canvas.addEventListener("wheel",e=>{
    if(!image)return;
    e.preventDefault();zoom(Math.exp(-clamp(e.deltaY*(e.deltaMode?30:1),-120,120)*(e.ctrlKey?.01:.003)),at(e));
    if(aiming)aimAt(at(e));
  },{passive:false});
  canvas.onkeydown=e=>{
    if(!image||e.ctrlKey||e.metaKey||e.altKey)return;
    const way={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
    if(way){
      const by=Math.max(1,aim/view.scale)*(e.shiftKey?8:1), from=spot??{x:image.width/2,y:image.height/2};
      spot={x:clamp(from.x+way[0]*by,0,image.width-1),y:clamp(from.y+way[1]*by,0,image.height-1)};aiming=true;
      const {width,height}=frame(), p=toScreen(spot);
      zoom(1,p,{x:clamp(p.x,16,width-16),y:clamp(p.y,16,height-16)});
    }else if(e.key==="Enter"||e.key===" "){if(!aiming){spot??={x:image.width/2,y:image.height/2};aiming=true;redraw();}else choose();}
    else if(e.key==="+"||e.key===";"||e.key==="="||e.key==="-"){
      const {width,height}=frame(), p=aiming?toScreen(spot):{x:width/2,y:height/2};zoom(e.key==="-"?.5:2,p);
    }else return;
    e.preventDefault();
  };
  canvas.onblur=()=>{aiming=false;redraw();};
  zoomIn.onclick=()=>step(2);zoomOut.onclick=()=>step(.5);
  whole.onclick=()=>{view=fitView(image,frame());redraw();};
  function shapeFrame(){canvas.style.aspectRatio=image.width+"/"+image.height;}
  let size="";
  new ResizeObserver(()=>{
    const now=frame(), key=now.width+"x"+now.height;
    if(!image||!now.width||key===size)return;
    size=key;view=fitView(image,now);redraw();
  }).observe(canvas);

  return {
    /** Opens the picture as it was taken: shrinking it would blur a cord into its neighbours. */
    async open(file){
      let next=await createImageBitmap(file);
      const over=Math.sqrt(next.width*next.height/largest);
      if(over>1){const full=next;try{next=await createImageBitmap(full,{resizeWidth:Math.floor(full.width/over),resizeHeight:Math.floor(full.height/over),resizeQuality:"medium"});}finally{full.close();}}
      this.close();image=next;shapeFrame();
    },
    /** Shows the whole picture; call once the frame can be seen. */
    show(){size="";const now=frame();size=now.width+"x"+now.height;view=fitView(image,now);draw();},
    close(){image?.close();image=null;spot=taken=null;aiming=pinched=false;fingers.clear();lens.hidden=mark.hidden=true;}
  };
}
