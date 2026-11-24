import {buildModel} from "../awaji/model.mjs";
import {interpolate,projectedCrossings} from "../awaji/geometry.mjs";
import {sampledScene} from "./observations.mjs";
import {compileScene} from "../scene/format.mjs";
import {modelBounds} from "../awaji/renderer.mjs";

export function migrateTrace(trace,id,options) {
  const model = buildModel(trace,options);
  return sampledScene({id,source:trace.source,note:trace.panel,strands:model.strands,
    crossings:model.crossings.map((item,i)=>({...item,id:"c"+(i+1)}))});
}

export function makeOverhand({steps=144}={}) {
  const points = Array.from({length:steps+1},(_,i)=>{
    const t = 0.15+(2*Math.PI-0.3)*i/steps;
    const r = 10*(2+Math.cos(3*t));
    return [r*Math.cos(2*t),r*Math.sin(2*t),5*Math.sin(3*t)];
  });
  const heights = points.map(point=>point[2]);
  const crossings = projectedCrossings([points]).map(({i,j},k)=>{
    const first = {strand:"cord",index:i}, second = {strand:"cord",index:j};
    const front = interpolate(heights,i)>interpolate(heights,j);
    return {id:"c"+(k+1),over:front?first:second,under:front?second:first};
  });
  return sampledScene({id:"overhand",strands:[{id:"cord",radius:1.05,color:"#a43f57",points}],crossings,
    provenance:{kind:"generated",source:"https://www.nature.com/articles/s41598-025-03714-0",
      note:"一回結びの交差署名に合わせた開曲線。水引での使用例は https://mizuhikiliner.com/online-seminar1-easy/ No.1"}});
}

export function makeAttachmentTrial(spacing=2) {
  const path = {id:"line",start:[0,-10,0],segments:[{id:"s0",kind:"line",to:[0,10,0]}]};
  const makeInstance = (id,x)=>({id,part:"straight",translation:[x,0,0],rotation:[0,0,0,1],scale:1});
  const site = instance=>({instance,path:"line",segment:"s0",t:0.5});
  const cords = ["first","second"].map((id,i)=>({id,radius:1,color:i?"#b88946":"#863b64",
    closed:false,route:[{instance:id,path:"line"}]}));
  return {format:"mizuhiki-scene",version:1,units:"design",parts:[{
      id:"straight",paths:[path],crossings:[],provenance:{kind:"generated"}
    }],instances:[makeInstance("first",0),makeInstance("second",spacing)],cords,crossings:[],
    attachments:[{id:"fix",kind:"tie",a:site("first"),b:site("second"),gap:[0,0.25]}]};
}

// Adds a catalog asset as a separate placement; each of its physical cords gets a new ID.
export function placeKnot(design,asset,placement) {
  const [part] = asset.parts, [base] = asset.instances;
  if (asset.units!==design.units || asset.parts.length!==1 || asset.instances.length!==1 ||
      base.part!==part.id || asset.crossings.length || asset.attachments?.length ||
      asset.cords.some(cord=>cord.route.some(item=>item.instance!==base.id))) {
    throw new Error("Expected a single-part catalog asset in the same units");
  }
  const same = design.parts.find(item=>item.id===part.id);
  const ordered = (_,value)=>value && typeof value==="object" && !Array.isArray(value) ?
    Object.fromEntries(Object.keys(value).sort().map(key=>[key,value[key]])) : value;
  if (same && JSON.stringify(same,ordered)!==JSON.stringify(part,ordered)) throw new Error("Catalog part ID conflicts: "+part.id);
  const instance = {...base,...placement,part:part.id};
  const cords = asset.cords.map(cord=>({...cord,id:instance.id+"."+cord.id,
    route:cord.route.map(item=>({...item,instance:instance.id}))}));
  return {...design,parts:same?design.parts:[...design.parts,part],
    instances:[...design.instances,instance],cords:[...design.cords,...cords]};
}

export function placeBeside(design,asset,currentModel) {
  const first = modelBounds(currentModel), next = modelBounds(compileScene(asset));
  const occupied = new Set(design.instances.map(instance=>instance.id));
  const cordIds = new Set(design.cords.map(cord=>cord.id));
  const prefix = asset.parts[0].id;
  let n = 1;
  const available = id=>!occupied.has(id) && asset.cords.every(cord=>!cordIds.has(id+"."+cord.id));
  while (!available(prefix+"-"+n)) n++;
  const x = first.origin[0]+first.halfExtents[0]+12-(next.origin[0]-next.halfExtents[0]);
  const placement = asset.instances[0];
  return placeKnot(design,asset,{id:prefix+"-"+n,translation:[placement.translation[0]+x,...placement.translation.slice(1)]});
}
