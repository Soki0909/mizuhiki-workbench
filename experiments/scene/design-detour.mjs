import {add, dot, mul, sub, unit} from "../awaji/geometry.mjs";
import {guardDesignEdit} from "./design-edit.mjs";

const vector = value => Array.isArray(value) && value.length === 3 && value.every(Number.isFinite);

// Try short, bounded doglegs on the chosen axis. Every leg is checked by the
// same edit guard; this search does not make other placements movable.
export function detourTranslation(document,{instance,target,axis,maxOffset}) {
  const index = document.scene.instances.findIndex(item=>item.id === instance);
  if (index < 0 || !vector(target) || !vector(axis) || Math.hypot(...axis) <= 1e-8 ||
    !Number.isFinite(maxOffset) || maxOffset <= 0) throw new Error("Invalid detour translation");
  const start = document.scene.instances[index].translation;
  const destination = position => {
    const result = structuredClone(document);
    result.scene.instances[index].translation = position;
    return result;
  };
  const goal = destination(target);
  const direct = guardDesignEdit(document,goal);
  if (direct.motionMode === "sampled") return {status:"unsupported-motion",direct,attempts:[]};
  if (direct.fraction === 1) return {status:"direct",direct,path:[start,target],document:goal,attempts:[]};
  const direction = unit(axis);
  const displacement = sub(target,start);
  if (Math.abs(dot(unit(displacement),direction)) > 1-1e-8) throw new Error("Detour axis is collinear with the edit");
  const attempts = [];
  for (const ratio of [0.25,0.5,1]) {
    for (const sign of [1,-1]) {
      const offset = ratio*sign*maxOffset;
      const side = mul(direction,offset);
      const path = [start,add(start,side),add(target,side),target];
      let blocked = null;
      for (let i = 1; i < path.length; i++) {
        const leg = guardDesignEdit(destination(path[i-1]),destination(path[i]));
        if (leg.fraction !== 1 || leg.motionMode === "sampled") {
          blocked = {leg:i,...leg.blocked};
          break;
        }
      }
      attempts.push({offset,blocked});
      if (!blocked) return {status:"detour",direct,path,document:goal,attempts};
    }
  }
  return {status:"unresolved",direct,attempts};
}
