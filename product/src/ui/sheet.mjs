// Non-modal bottom sheet (compact layouts). The canvas stays interactive.
// Detents: closed / half / full. The grip is a real button: press cycles,
// ArrowUp/ArrowDown step, drag snaps to the nearest detent.
export function createSheet(sheet,handle,{onChange}){
  const order=["closed","half","full"];
  let detent="closed";
  const landscape=matchMedia("(max-width:999px) and (max-height:520px) and (orientation:landscape)");
  const compact=matchMedia("(max-width:999px)");
  const fullHeight=()=>sheet.getBoundingClientRect().height;
  const heightFor=name=>name==="closed"?0:name==="full"?fullHeight():Math.min(fullHeight(),Math.max(260,innerHeight*.46));
  function apply(name,{silent=false}={}){
    detent=name;
    sheet.dataset.detent=name;
    if(landscape.matches){
      sheet.style.setProperty("--sheet-visible-x",name==="closed"?"0px":sheet.getBoundingClientRect().width+"px");
      sheet.style.removeProperty("--sheet-visible");
    }else sheet.style.setProperty("--sheet-visible",heightFor(name)+"px");
    if(!silent)onChange(name,visible());
  }
  function visible(){
    if(!compact.matches||detent==="closed")return {bottom:0,right:0};
    if(landscape.matches)return {bottom:0,right:sheet.getBoundingClientRect().width};
    return {bottom:heightFor(detent),right:0};
  }
  handle.addEventListener("keydown",e=>{
    const i=order.indexOf(detent);
    if(e.key==="ArrowUp"&&i<2){e.preventDefault();apply(order[i+1]);}
    if(e.key==="ArrowDown"&&i>0){e.preventDefault();apply(order[i-1]);}
  });
  let drag=null, pressed=false;
  const cycle=()=>apply(detent==="half"?"full":"half");
  // Enter, Space (detail 0) and assistive-technology activation without a pointer press arrive
  // only as a click. A click after a pointer press was already handled on pointerup.
  handle.addEventListener("click",e=>{
    const fromPointer=pressed&&e.detail>0;
    pressed=false;
    if(!fromPointer)cycle();
  });
  handle.addEventListener("pointerdown",e=>{
    pressed=true;
    drag={y:e.clientY,start:heightFor(detent),moved:false};
    handle.setPointerCapture(e.pointerId);
  });
  handle.addEventListener("pointermove",e=>{
    if(!drag)return;
    const dy=e.clientY-drag.y;
    if(!drag.moved&&Math.abs(dy)<4)return;
    drag.moved=true;
    sheet.dataset.dragging="true";
    sheet.style.setProperty("--sheet-visible",Math.max(0,Math.min(fullHeight(),drag.start-dy))+"px");
  });
  const finish=e=>{
    if(!drag)return;
    const was=drag;drag=null;
    sheet.dataset.dragging="false";
    if(!was.moved){cycle();return;}
    const now=was.start-(e.clientY-was.y);
    const nearest=order.map(name=>[name,Math.abs(heightFor(name)-now)]).sort((a,b)=>a[1]-b[1])[0][0];
    apply(nearest);
  };
  handle.addEventListener("pointerup",finish);
  handle.addEventListener("pointercancel",()=>{drag=null;sheet.dataset.dragging="false";apply(detent);});
  for(const q of [landscape,compact])q.addEventListener("change",()=>apply(detent));
  addEventListener("resize",()=>{if(detent!=="closed")apply(detent,{silent:true});});
  apply("closed",{silent:true});
  return {
    get detent(){return detent;},
    get compact(){return compact.matches;},
    open(name="half"){if(detent==="closed"||name==="full")apply(name);},
    close(){if(detent!=="closed")apply("closed");},
    set:apply,
    visible
  };
}
