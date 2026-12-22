// Blender-style navigation gizmo: drag to orbit, press an axis to look along it.
import {camera} from "../../../experiments/awaji/renderer.mjs";

const SVG="http://www.w3.org/2000/svg";
const axes=[
  {key:"x",label:"X",dir:[1,0,0],color:"#b4483a",name:"右側面"},
  {key:"y",label:"Y",dir:[0,1,0],color:"#4a7a3c",name:"上面"},
  {key:"z",label:"Z",dir:[0,0,1],color:"#2f63b0",name:"正面"},
  {key:"-x",label:"",dir:[-1,0,0],color:"#b4483a",name:"左側面"},
  {key:"-y",label:"",dir:[0,-1,0],color:"#4a7a3c",name:"下面"},
  {key:"-z",label:"",dir:[0,0,-1],color:"#2f63b0",name:"裏面"}
];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];

/** Angles [yaw,pitch] that look straight along an axis toward the viewer. */
export function anglesFacing(dir){
  if(dir[1]>0.5)return [0,88];
  if(dir[1]<-0.5)return [0,-88];
  let best=[0,0], score=-Infinity;
  for(const yaw of [0,90,180,270]){
    const s=dot(camera(yaw,0).eye,dir);
    if(s>score){score=s;best=[yaw,0];}
  }
  return best;
}

export function createGizmo(svg,{angles,turn,snap,changed}){
  const R=34;
  const ring=document.createElementNS(SVG,"circle");
  ring.setAttribute("r","48");ring.classList.add("ring");
  svg.append(ring);
  const lines=axes.slice(0,3).map(a=>{
    const l=document.createElementNS(SVG,"line");
    l.setAttribute("stroke",a.color);
    svg.append(l);
    return l;
  });
  const nodes=axes.map(a=>{
    const g=document.createElementNS(SVG,"g");
    g.classList.add("axis");
    g.setAttribute("role","button");
    g.setAttribute("tabindex","0");
    g.setAttribute("aria-label",a.name+"から見る");
    const c=document.createElementNS(SVG,"circle");
    c.setAttribute("r",a.label?"9":"7");
    c.setAttribute("fill",a.label?a.color:"#fbfaf7");
    c.setAttribute("stroke",a.color);
    const t=document.createElementNS(SVG,"text");
    t.textContent=a.label;t.setAttribute("fill","#fff");
    g.append(c,t);
    const activate=()=>snap(anglesFacing(a.dir),a.name);
    g.activate=activate;
    g.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();activate();}});
    // Screen readers and switch access activate role=button with a click and no pointer events.
    g.addEventListener("click",e=>{
      const fromPointer=pressed&&e.detail>0;
      pressed=false;
      if(!fromPointer)activate();
    });
    svg.append(g);
    return {a,g};
  });
  let start=null, moved=false, pressed=false;
  svg.addEventListener("pointerdown",e=>{
    start=[e.clientX,e.clientY];moved=false;pressed=true;
    svg.setPointerCapture(e.pointerId);
  });
  svg.addEventListener("pointermove",e=>{
    if(!start)return;
    const dx=e.clientX-start[0], dy=e.clientY-start[1];
    if(!moved&&Math.hypot(dx,dy)<3)return;
    moved=true;
    turn(dx*1.4,dy*1.4);
    start=[e.clientX,e.clientY];
  });
  const end=()=>{start=null;moved=false;};
  // With capture the pointer's click lands on the svg, not an axis; it only clears the press.
  svg.addEventListener("click",e=>{if(!e.target.closest?.(".axis"))pressed=false;});
  svg.addEventListener("pointerup",e=>{
    // Pointer capture retargets the click to the svg; resolve the axis by position.
    if(start&&!moved){
      document.elementFromPoint(e.clientX,e.clientY)?.closest?.(".axis")?.activate?.();
    }
    end();
  });
  svg.addEventListener("pointercancel",end);
  function update(){
    const {right,up,eye}=camera(...angles());
    const placed=nodes.map(({a,g})=>({g,x:dot(a.dir,right)*R,y:-dot(a.dir,up)*R,z:dot(a.dir,eye),a}));
    placed.slice(0,3).forEach((p,i)=>{lines[i].setAttribute("x2",p.x);lines[i].setAttribute("y2",p.y);lines[i].setAttribute("x1",0);lines[i].setAttribute("y1",0);});
    // Moving a focused node blurs it, so keep the depth order only while no axis has focus.
    const keepOrder=nodes.some(({g})=>g===document.activeElement);
    for(const p of placed.sort((m,n)=>m.z-n.z)){
      p.g.setAttribute("transform",`translate(${p.x.toFixed(2)} ${p.y.toFixed(2)})`);
      p.g.style.opacity=String(.55+.45*(p.z+1)/2);
      if(!keepOrder)svg.append(p.g);
    }
    changed?.();
  }
  update();
  return {update};
}
