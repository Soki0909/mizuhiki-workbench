export function nearestHandle(origin,handles){
  let nearest=null, distance=Infinity;
  for(const handle of handles){
    const [x,y]=handle.position;
    const gap=Math.hypot(x-origin[0],y-origin[1]);
    if(gap<handle.radius&&gap<distance){nearest=handle;distance=gap;}
  }
  return nearest;
}

export function dragTransform(kind, from, to, toPlane, anchor){
  const example={offset:[0,0,0],rotation:0};
  if(kind==="scale"){
    const x=from[0]-anchor[0], y=from[1]-anchor[1];
    if(x*x+y*y<144)return null;
    const factor=((to[0]-anchor[0])*x+(to[1]-anchor[1])*y)/(x*x+y*y);
    example.scale=Math.max(.25,Math.min(4,factor));
  }else if(kind==="rotate"){
    if(Math.hypot(from[0]-anchor[0],from[1]-anchor[1])<12)return null;
    const first=Math.atan2(from[1]-anchor[1],from[0]-anchor[0]);
    const last=Math.atan2(to[1]-anchor[1],to[0]-anchor[0]);
    const difference=(first-last)*180/Math.PI;
    example.rotation=((difference+540)%360)-180;
  }else{
    const worldStart=toPlane(...from), worldEnd=toPlane(...to);
    if(!worldStart||!worldEnd)return null;
    example.offset=worldEnd.map((value,i)=>value-worldStart[i]);
  }
  return example;
}

export function twoFingerMotion(before, after){
  const span=points=>Math.hypot(points[1][0]-points[0][0],points[1][1]-points[0][1]);
  const center=([a,b])=>a.map((value,i)=>(value+b[i])/2);
  return {from:center(before),to:center(after),factor:span(after)/Math.max(1,span(before))};
}

export function captureSurface(canvas,{available,start,drag,end,pinch,pan,cancel}){
  const touches=new Map();
  let gesture, navigating=false;
  const xy=event=>{
    const rect=canvas.getBoundingClientRect();
    return [event.clientX-rect.left,event.clientY-rect.top];
  };
  const releaseTouch=event=>{
    touches.delete(event.pointerId);
    if(!touches.size)navigating=false;
  };
  const stop=event=>{
    releaseTouch(event);
    if(gesture?.id!==event.pointerId)return;
    gesture=null;
    cancel();
  };
  canvas.addEventListener("contextmenu",event=>event.preventDefault());
  canvas.addEventListener("pointerdown",event=>{
    if(!available())return;
    const origin=xy(event);
    if((event.button===1||event.button===2)&&pan&&!gesture){
      event.preventDefault();
      gesture={id:event.pointerId,origin,last:origin,moved:false,panning:true,type:event.pointerType};
      canvas.setPointerCapture(event.pointerId);
      return;
    }
    if(event.button!==0)return;
    if(event.pointerType==="touch")touches.set(event.pointerId,origin);
    if(touches.size>1){
      navigating=true;
      gesture=null;
      cancel();
      canvas.setPointerCapture(event.pointerId);
      return;
    }
    if(gesture)return;
    gesture={id:event.pointerId,origin,last:origin,moved:false,type:event.pointerType,
      additive:event.shiftKey||event.ctrlKey||event.metaKey,context:start(origin,event.pointerType,event)};
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointermove",event=>{
    const at=xy(event);
    if(touches.has(event.pointerId)){
      const previous=touches.get(event.pointerId);
      const last=navigating&&touches.size>1?[...touches.values()].slice(0,2):null;
      touches.set(event.pointerId,at);
      if(navigating){
        pinch(last?twoFingerMotion(last,[...touches.values()].slice(0,2)):{from:previous,to:at,factor:1});
        return;
      }
    }
    if(!gesture||gesture.id!==event.pointerId)return;
    if(!gesture.moved&&Math.hypot(at[0]-gesture.origin[0],at[1]-gesture.origin[1])<4)return;
    gesture.moved=true;
    if(gesture.panning)pan(gesture.last,at);
    else drag(gesture,at);
    gesture.last=at;
  });
  canvas.addEventListener("pointerup",event=>{
    releaseTouch(event);
    if(!gesture||gesture.id!==event.pointerId)return;
    const completed=gesture;
    gesture=null;
    if(!completed.panning)end(completed,xy(event));
  });
  canvas.addEventListener("pointercancel",stop);
  canvas.addEventListener("lostpointercapture",stop);
}
