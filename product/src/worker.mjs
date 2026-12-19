import {sculpt,validateWorkspace} from "./domain.mjs";
import {findCrossings,flipRegisteredCrossing} from "./structure.mjs";

const methods={
  inspect:validateWorkspace,
  crossings:findCrossings,
  sculpt,
  flip:(workspace,id)=>flipRegisteredCrossing(workspace,id,validateWorkspace(workspace))
};

self.onmessage=({data})=>{
  const {id,kind,workspace,args=[]}=data;
  try{
    const method=Object.hasOwn(methods,kind)?methods[kind]:null;
    if(!method)throw new Error("検査の操作を認識できません。");
    self.postMessage({id,value:method(workspace,...args)});
  }catch(error){
    self.postMessage({id,error:error.message});
  }
};
