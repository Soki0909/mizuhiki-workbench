import {sculpt,validateWorkspace} from "./domain.mjs";
import {findCrossings,flipRegisteredCrossing} from "./structure.mjs";
import {knotScene,besideScene} from "./knots.mjs";
import {solidLanes} from "./solid.mjs";
import {knotSizing,knotStrands,placeKnot} from "./strands.mjs";

/** A solid knot keeps its cords in a file of their own, by count. */
async function whole(trace,count){
  if(trace.version!==3)return trace;
  const response=await fetch(new URL("../knots/solid/"+trace.knot+".bin",import.meta.url));
  if(!response.ok)throw new Error("結びの形を読み込めません。接続を確認してやり直してください。");
  return {...trace,lanes:solidLanes(await response.arrayBuffer(),count)};
}
/** Generate a knot with `count` strands per bundle: place it, or replace a placed one. */
async function knot(workspace,{trace,template,count,instance,offset,beside,name}){
  const scene=knotScene(await whole(trace,count),count,knotSizing(workspace,instance));
  if(instance)return {workspace:knotStrands(workspace,instance,scene,template,count),instance};
  // `beside` = [left edge, centre y, z] in work units: place clear of what is already there.
  const unit=workspace.design.scene.units==="mm"?workspace.calibration??1:1;
  const at=beside?[...besideScene(scene,beside[0]/unit,beside[1]/unit).map(v=>v*unit),beside[2]]:offset;
  return placeKnot(workspace,scene,template,count,name,at);
}

const methods={
  inspect:validateWorkspace,
  crossings:findCrossings,
  sculpt,
  knot,
  /** The scene of a standard knot in the colours chosen on the colour screen. */
  standard:async(_,{trace,count,colors})=>knotScene(await whole(trace,count),count,{colors}),
  flip:(workspace,id)=>flipRegisteredCrossing(workspace,id,validateWorkspace(workspace))
};

self.onmessage=async({data})=>{
  const {id,kind,workspace,args=[]}=data;
  try{
    const method=Object.hasOwn(methods,kind)?methods[kind]:null;
    if(!method)throw new Error("検査の操作を認識できません。");
    self.postMessage({id,value:await method(workspace,...args)});
  }catch(error){
    self.postMessage({id,error:error.message});
  }
};
