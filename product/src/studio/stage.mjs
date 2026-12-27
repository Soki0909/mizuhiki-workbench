// The work on the page: camera, re-tying from one knot to the next, dye running along a cord,
// and tiles that fly between the stage and the bookmarks. Draws only while something moves.
import {createRenderer,pickCord} from "./renderer.mjs";

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const lerp=(a,b,t)=>a+(b-a)*t;
const ease=t=>1-(1-t)**3;
const glide=t=>t<.5?4*t*t*t:1-(-2*t+2)**3/2;
const samples=240, untying=260, tying=1050, respacing=420, framing=460, breath=70, dyeing=620, flight=520, running=950;
const zooms=[1,1.7,2.8];

function resample(line,n=samples){
  const m=line.length/3, out=new Float32Array(n*3);
  for(let i=0;i<n;i++){
    const at=i/(n-1)*(m-1), k=Math.min(m-2,Math.floor(at)), t=at-k;
    for(let j=0;j<3;j++)out[i*3+j]=lerp(line[k*3+j],line[k*3+3+j],t);
  }
  return out;
}
/** Which old cord a new one grows out of: the same place across the bundle. */
export function sourceLane(index,size,bundles,oldSize,oldBundles){
  const b=Math.min(oldBundles-1,Math.floor(index/size)), k=index%size;
  return b*oldSize+Math.round(size===1?(oldSize-1)/2:k/(size-1)*(oldSize-1));
}

/** What the view is fitted to: the shape itself, unless it asks for more room (see loadTight). */
const frameOf=shape=>shape.frame??shape.half;
/**
 * Pulling tight and loosening, as [start,length] of each part. Zooming while the knot shrinks makes the cords look as
 * if they swelled, so the view holds still while they move: tighten, then come closer; step back, then loosen.
 */
export function pulling(old,shape){
  const from=frameOf(old), to=frameOf(shape), length=from.some((v,k)=>k<2&&Math.abs(v/to[k]-1)>.01)?framing:1;
  return shape.tight?{shape:[0,respacing],frame:[respacing+breath,length]}:{shape:[length,respacing],frame:[0,length]};
}

export function createStage({canvas,element,still,onTap,onMove,onFailure,onView=()=>{},onFrame=()=>{}}){
  let renderer=null, request=0, last=0, night=false, turning=false, drag=null, notesMode=false, moving=false;
  const camera={yaw:-16,pitch:14,zoom:1,pan:[0,0]};
  const now=()=>performance.now();
  let goal={yaw:0,pitch:0,start:now(),from:{yaw:-16,pitch:14},time:1500}, spin=[0,0], zoomGoal=1, seen=[];
  const tiles=new Map(), pointers=new Map();
  try{renderer=createRenderer(canvas);}catch(error){onFailure(error);}

  /* ---------- tiles ---------- */
  const settled=color=>({before:color,after:color,front:2,origin:.5,start:0});
  /** The knot a shape shows, whatever the number of cords. */
  const knotOf=({key})=>key.startsWith("work/")?key:key.split("/")[0];
  const makeTile=(key,shape,colors,anchor)=>({key,shape,knot:knotOf(shape),tie:null,size:colors.length,bundles:1,cords:colors.map(settled),anchor,pulse:null,morph:null,opacity:0,fly:null,at:null});
  const tile=()=>tiles.get("now");
  /**
   * A knot is untied by drawing its cords back out the way they went in, and tied by running both ends out from the
   * middle along the real path, over and under. Each cord of a bundle follows a little after the one before.
   */
  function layCords(tile,time){
    const tie=tile.tie, t=still()?1:clamp((time-tie.start)/(tie.next?untying:tie.time),0,1), {cords}=tile;
    if(t===1&&tie.next){
      const {shape,colors,size,bundles,knot}=tie.next;
      Object.assign(tile,{shape,cords:colors.map(settled),size,bundles,knot,tie:{start:time,time:tying},morph:null});
      if(still())tile.tie=null;else return layCords(tile,time);
    }else if(t===1){tile.tie=null;for(const c of cords)delete c.laid;}
    else cords.forEach((c,i)=>{
      const late=.05*(i%tile.size)/Math.max(1,tile.size-1), own=clamp(t*1.05-late,0,1), half=.03+.5*(tie.next?1-own*own:1-(1-own)**2.4);
      c.laid=[.5-half,.5+half];
    });
    moving=true;
  }
  function place(tile){
    const main=tile.key==="now"&&!notesMode, box=tile.anchor().getBoundingClientRect(), [hx,hy]=frameOf(tile.shape);
    const fit=Math.min(box.width*(box.width>560?.84:.9)/(hx*2),box.height*.86/(hy*2),Math.min(box.width,box.height)*.11/(tile.shape.radius*2));
    return {x:box.left+box.width/2+(main?camera.pan[0]:0),y:box.top+box.height/2+(main?camera.pan[1]:0),scale:fit*(main?camera.zoom:1)};
  }
  function advance(tile,time,passed){
    if(tile.tie)layCords(tile,time);
    if(tile.morph){
      const {from,to,start,final,plan}=tile.morph, lanes=tile.shape.lanes, part=([at,length])=>still()?1:clamp((time-start-at)/length,0,1);
      const t=part(plan.shape), e=glide(t), f=part(plan.frame), g=glide(f);
      if(t===1&&f===1){tile.shape=final;tile.morph=null;}
      else{
        const half=from.half.map((v,k)=>lerp(v,to.half[k],e));
        tile.shape.frame=from.frame.map((v,k)=>lerp(v,to.frame[k],g));
        lanes.forEach((line,l)=>{const a=from.lanes[l], b=to.lanes[l];for(let i=0;i<line.length;i++)line[i]=lerp(a[i],b[i],e);});
        tile.shape.half=half;
        tile.shape.version++;
      }
      moving=true;
    }
    const target=place(tile);
    if(tile.fly){
      const t=clamp((time-tile.fly.start)/(still()?1:flight),0,1), e=glide(t);
      tile.at={x:lerp(tile.fly.from.x,target.x,e),y:lerp(tile.fly.from.y,target.y,e),scale:lerp(tile.fly.from.scale,target.scale,e)};
      if(t===1)tile.fly=null;else moving=true;
    }else tile.at=target;
    const aim=tile.leaving?0:1;
    if(tile.opacity!==aim){tile.opacity=still()?aim:clamp(tile.opacity+(aim?1:-1)*passed/220,0,1);moving=true;}
    for(const cord of tile.cords){
      if(cord.front>=2)continue;
      const reach=Math.max(cord.origin,1-cord.origin)+.05, t=clamp((time-cord.start)/(still()?1:cord.quick?170:dyeing),0,1);
      cord.front=t===1?2:(cord.quick?ease(t):glide(t))*reach;
      if(t===1)cord.before=cord.after;else moving=true;
    }
    if(tile.pulse){
      const {start,origin,cords}=tile.pulse, t=(time-start)/running;
      if(t>=1)tile.pulse=null;
      else tile.pulse.at=still()?-9:lerp(0,Math.max(origin,1-origin)+.25,ease(t));
      const away=t>=1||cords.size===tile.cords.length?0:.58*clamp(t/.1,0,1)*clamp((1-t)/.45,0,1);
      tile.cords.forEach((c,i)=>{c.hush=cords.has(i)?0:away;});
      moving=true;
    }
  }

  /* ---------- loop ---------- */
  function step(time){
    request=0;moving=false;
    const passed=clamp(time-last,1,64);
    if(goal){
      const t=clamp((time-goal.start)/(still()?1:goal.time),0,1), e=glide(t);
      camera.yaw=lerp(goal.from.yaw,goal.yaw,e);camera.pitch=lerp(goal.from.pitch,goal.pitch,e);
      if(t===1){goal=null;camera.yaw-=Math.round(camera.yaw/360)*360;}
      moving=true;
    }else if(turning&&!drag){camera.yaw+=passed*.03;moving=true;}
    else if(!drag&&Math.hypot(...spin)>.004){
      camera.yaw+=spin[0]*passed;camera.pitch=clamp(camera.pitch+spin[1]*passed,-88,88);
      const k=Math.exp(-passed/240);spin=[spin[0]*k,spin[1]*k];moving=true;
    }
    if(Math.abs(camera.zoom-zoomGoal)>.002){camera.zoom=still()?zoomGoal:lerp(camera.zoom,zoomGoal,1-Math.exp(-passed/90));moving=true;}
    else camera.zoom=zoomGoal;
    for(const [key,t] of tiles){advance(t,time,passed);if(t.leaving&&t.opacity===0)tiles.delete(key);}
    last=time;
    const visible=[...tiles.values()].filter(t=>{const r=t.at.scale*Math.hypot(...t.shape.half);return t.at.y+r>0&&t.at.y-r<innerHeight;});
    renderer?.draw(visible.map(t=>({shape:t.shape,...t.at,yaw:camera.yaw,pitch:camera.pitch,cords:t.cords,pulse:t.pulse,opacity:t.opacity})),{night});
    canvas.classList.toggle("clipped",!notesMode&&camera.zoom>1.001);
    if(camera.yaw!==seen[0]||camera.pitch!==seen[1]){seen=[camera.yaw,camera.pitch];onView();}
    if(moving){onMove();wake();}
  }
  function wake(){if(!request){if(now()-last>100)last=now()-16;request=requestAnimationFrame(step);}}

  /* ---------- camera ---------- */
  const steer=(yaw,pitch,time=620)=>{spin=[0,0];goal={yaw,pitch,start:now(),from:{yaw:camera.yaw,pitch:camera.pitch},time};wake();};
  function frame(box){
    onFrame(box);
    for(const [side,value] of [["left",box.left],["top",box.top],["right",innerWidth-box.right],["bottom",innerHeight-box.bottom]])document.documentElement.style.setProperty("--stage-"+side,Math.max(0,value)+"px");
  }
  function keepInView(box){
    frame(box);
    const spare=Math.max(0,camera.zoom-1)/2;
    camera.pan=[clamp(camera.pan[0],-box.width*spare,box.width*spare),clamp(camera.pan[1],-box.height*spare,box.height*spare)];
  }
  function zoomAt(factor,point){
    const box=element.getBoundingClientRect(), next=clamp(camera.zoom*factor,1,4), k=next/camera.zoom;
    const dx=point[0]-(box.left+box.width/2), dy=point[1]-(box.top+box.height/2);
    camera.pan=[dx-(dx-camera.pan[0])*k,dy-(dy-camera.pan[1])*k];
    camera.zoom=zoomGoal=next;
    keepInView(box);wake();
  }
  const middle=()=>{const p=[...pointers.values()];return {at:[(p[0].x+p[1].x)/2,(p[0].y+p[1].y)/2],gap:Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y)};};
  element.addEventListener("pointerdown",e=>{
    if(e.pointerType==="mouse"&&e.button!==0)return;
    try{element.setPointerCapture(e.pointerId);}catch{/* The pointer may already be gone. */}
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    goal=null;spin=[0,0];
    if(pointers.size===1)drag={moved:0,time:e.timeStamp,touch:e.pointerType!=="mouse"};
    else if(pointers.size===2)drag={pinch:middle(),moved:99,time:e.timeStamp};
    wake();
  });
  element.addEventListener("pointermove",e=>{
    const p=pointers.get(e.pointerId);
    if(!p||!drag)return;
    const dx=e.clientX-p.x, dy=e.clientY-p.y;
    p.x=e.clientX;p.y=e.clientY;
    if(drag.pinch){
      if(pointers.size!==2)return;
      const next=middle(), was=drag.pinch;
      camera.pan=[camera.pan[0]+next.at[0]-was.at[0],camera.pan[1]+next.at[1]-was.at[1]];
      zoomAt(next.gap/Math.max(1,was.gap),next.at);
      drag.pinch=next;
      return;
    }
    drag.moved+=Math.hypot(dx,dy);
    if(drag.moved<(drag.touch?8:4))return;
    camera.yaw+=dx*.45;camera.pitch=clamp(camera.pitch+dy*.4,-88,88);
    const gap=Math.max(1,e.timeStamp-drag.time);
    spin=[lerp(spin[0],dx*.45/gap,.5),lerp(spin[1],dy*.4/gap,.5)];
    drag.time=e.timeStamp;
    wake();
  });
  const release=e=>{
    if(!pointers.delete(e.pointerId)||!drag)return;
    if(pointers.size){drag={moved:99,time:e.timeStamp};return;}
    const {moved,touch,time}=drag;drag=null;
    // Holding still before letting go means "stop here".
    if(e.timeStamp-time>90||still())spin=[0,0];
    const main=tile();
    if(e.type==="pointerup"&&moved<(touch?8:4)&&main?.at&&!main.morph&&!main.tie?.next){
      onTap(pickCord({shape:main.shape,...main.at,yaw:camera.yaw,pitch:camera.pitch},e.clientX,e.clientY,touch?18:9));
    }
    wake();
  };
  element.addEventListener("pointerup",release);
  element.addEventListener("pointercancel",release);
  element.addEventListener("wheel",e=>{e.preventDefault();goal=null;zoomAt(Math.exp(-e.deltaY*(e.ctrlKey?.01:.0016)),[e.clientX,e.clientY]);},{passive:false});

  canvas.addEventListener("webglcontextlost",e=>e.preventDefault());
  canvas.addEventListener("webglcontextrestored",()=>{renderer?.restore();wake();});
  addEventListener("resize",wake);
  new ResizeObserver(()=>{keepInView(element.getBoundingClientRect());wake();}).observe(element);

  const resetZoom=()=>{camera.pan=[0,0];zoomGoal=1;};
  const api={
    wake,camera,
    get ready(){return Boolean(renderer);},
    get settled(){return !request&&!moving;},
    get turning(){return turning;},
    setNight(value){night=value;wake();},
    /** Show a knot. Another knot is untied and tied; the same one with more or fewer cords makes room for them. */
    show(shape,colors,{size=colors.length,bundles=1}={}){
      const main=tile(), time=now(), knot=knotOf(shape);
      if(!main){
        tiles.set("now",{...makeTile("now",shape,colors,()=>element),size,bundles,tie:{start:time+120,time:1400}});
        wake();return;
      }
      const pull=main.knot===knot&&!main.tie?.next&&Boolean(main.shape.tight)!==Boolean(shape.tight);
      if(!notesMode&&!pull)resetZoom();
      main.pulse=null;for(const c of main.cords)c.hush=0;
      const next={shape,colors,size,bundles,knot};
      // Asked again while still untying: only what comes next changes.
      if(main.tie?.next){main.tie.next=next;wake();return;}
      if(main.knot!==knot){main.tie={start:time,next};wake();return;}
      const old=main.shape, lane=i=>Math.min(old.lanes.length-1,sourceLane(i,size,bundles,main.size,main.bundles));
      // The same path with other numbers of cords has the same points; keeping them all keeps every crossing apart.
      const even=shape.lanes.every((l,i)=>l.length===old.lanes[lane(i)].length), fit=line=>even?line:resample(line);
      const start=shape.lanes.map((_,i)=>fit(old.lanes[lane(i)]));
      main.cords=colors.map((c,i)=>{const was=main.cords[lane(i)].after;return was===c?settled(c):{before:was,after:c,front:0,origin:.5,start:time};});
      main.morph={from:{lanes:start,half:[...old.half],frame:[...frameOf(old)]},to:{lanes:shape.lanes.map(fit),half:shape.half,frame:frameOf(shape)},start:time,final:shape,plan:pull?pulling(old,shape):{shape:[0,respacing],frame:[0,respacing]}};
      main.shape={key:"morph",tight:shape.tight,version:(old.version??0)+1,radius:shape.radius,radii:shape.radii,half:[...old.half],frame:[...frameOf(old)],lanes:start.map(l=>Float32Array.from(l))};
      main.size=size;main.bundles=bundles;
      wake();
    },
    /** Dye cords. `origin` is where along the cord the colour enters. */
    recolor(colors,{origin=.5,quick=false}={}){
      const main=tile(), time=now();
      if(!main)return;
      if(main.tie?.next){main.tie.next.colors=colors;return;}
      colors.forEach((color,i)=>{
        const cord=main.cords[i];
        if(!cord||cord.after===color)return;
        // Overtaken half way: start from whichever colour covers more of the cord.
        if(cord.front>.3)cord.before=cord.after;
        Object.assign(cord,{after:color,front:0,origin,start:time,quick});
      });
      wake();
    },
    /** A light runs along the chosen cords: where one continuous cord goes through the whole knot. */
    trace(indices,origin=.5){const main=tile();if(main&&indices.length){main.pulse={cords:new Set(indices),start:now(),at:-9,origin};wake();}},
    turn(active){
      // Without motion the button turns the work one step instead of spinning it.
      if(still()&&active){steer(camera.yaw+45,camera.pitch);return false;}
      turning=active;goal=null;spin=[0,0];wake();return turning;
    },
    /** Exact front or back, whichever is not showing now. */
    flip(){
      turning=false;
      const base=Math.round(camera.yaw/360)*360, back=Math.abs(camera.yaw-base)>90;
      steer(back?base:base+180,0);
      return !back;
    },
    front(){turning=false;resetZoom();steer(Math.round(camera.yaw/360)*360,0);},
    /** Look from an exact angle, the short way round. */
    look(yaw,pitch){turning=false;steer(yaw+Math.round((camera.yaw-yaw)/360)*360,pitch);},
    orbit(dx,dy){turning=false;goal=null;spin=[0,0];camera.yaw+=dx*.45;camera.pitch=clamp(camera.pitch+dy*.4,-88,88);wake();},
    nudge(yaw,pitch){turning=false;steer((goal?.yaw??camera.yaw)+yaw,clamp((goal?.pitch??camera.pitch)+pitch,-88,88),260);},
    zoom(direction){
      zoomGoal=direction?clamp(zoomGoal*(direction>0?1.3:1/1.3),1,4):zooms.find(z=>z>zoomGoal+.05)??1;
      if(zoomGoal===1)camera.pan=[0,0];
      wake();return zoomGoal;
    },
    /** Notes view: `items` = [{key,shape,colors,anchor}]. The present work flies to its own place. */
    openNotes(anchor,items){
      const main=tile();
      if(main){main.fly={from:main.at??place(main),start:now()};main.anchor=anchor;}
      notesMode=true;
      api.setNotes(items);
    },
    moveNow(anchor){const main=tile();if(main)main.anchor=anchor;},
    setNotes(items){
      const keep=new Set(["now",...items.map(i=>i.key)]);
      for(const [key,t] of tiles)if(!keep.has(key))t.leaving=true;
      for(const {key,shape,colors,anchor} of items){
        const old=tiles.get(key);
        if(old){old.anchor=anchor;old.leaving=false;}
        else tiles.set(key,makeTile(key,shape,colors,anchor));
      }
      wake();
    },
    /** Back to the stage; a chosen note becomes the present work and flies there from where it lay. */
    closeNotes(chosen=null,info={}){
      const picked=chosen&&tiles.get(chosen), from=(picked||tile())?.at;
      notesMode=false;
      for(const [key,t] of tiles)if(key!=="now")t.leaving=true;
      if(picked){
        tiles.delete(chosen);
        tiles.set("now",{...picked,key:"now",leaving:false,opacity:1,...info});
      }
      // Notes that were not chosen go at once: their places on the page are already gone.
      for(const key of [...tiles.keys()])if(key!=="now")tiles.delete(key);
      const present=tile();
      if(present){present.anchor=()=>element;present.fly=from?{from,start:now()}:null;}
      resetZoom();camera.zoom=1;
      wake();
    },
    /** A square picture on its own canvas, so the page is not disturbed. */
    async picture(size,ground){
      const main=tile();
      if(!main)throw new Error("画像にする結びがまだ表示されていません。");
      const sheet=document.createElement("canvas"), layer=document.createElement("canvas");
      const own=createRenderer(layer), last=main.tie?.next, shape=last?.shape??main.morph?.final??main.shape, {half,radius}=shape;
      const scale=Math.min(size*.78/(half[0]*2),size*.78/(half[1]*2),size*.1/(radius*2));
      own.draw([{shape,x:size/2,y:size/2,scale,yaw:camera.yaw,pitch:camera.pitch,cords:last?last.colors.map(settled):main.cords.map(c=>settled(c.after)),opacity:1}],{night,width:size,height:size,ratio:1});
      sheet.width=sheet.height=size;
      const g=sheet.getContext("2d");
      ground(g,size);
      g.drawImage(layer,0,0);
      layer.getContext("webgl2").getExtension("WEBGL_lose_context")?.loseContext();
      return new Promise((resolve,reject)=>sheet.toBlob(blob=>blob?resolve(blob):reject(new Error("画像を作れませんでした。")),"image/png"));
    }
  };
  return api;
}
