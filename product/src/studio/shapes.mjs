import {lanesOf} from "../weave.mjs";
import {tightLanes,snug} from "../tight.mjs";
import {solidLanes,solidScale} from "../solid.mjs";
import {knotTypes,touching} from "../knots.mjs";
// Cord centre lines ready to draw: the packed standard knots, or the strands of a compiled work.
const at=name=>new URL("../../knots/shapes/"+name,import.meta.url);
async function get(url,kind){const r=await fetch(url);if(!r.ok)throw new Error("結びの形を読み込めません。接続を確認して開き直してください。");return r[kind]();}
let packed;
function centred(lanes,radius,closed){
  const all=lanes.flat(), low=[0,1,2].map(k=>Math.min(...all.map(p=>p[k]))), high=[0,1,2].map(k=>Math.max(...all.map(p=>p[k]))), middle=low.map((v,k)=>(v+high[k])/2);
  return {radius,half:high.map((v,k)=>v-middle[k]),closed,lanes:lanes.map(line=>Float32Array.from(line.flatMap(p=>p.map((v,k)=>v-middle[k]))))};
}
/** One knot out of the packed table (see product/knots/pack.mjs), with its lanes centred. */
export function unpack(entry,data,count){
  const {radius,pitch,lift,step,scale,lines}=entry, lanes=lines.flatMap(({closed,points,offset})=>{
    const flat=new Int16Array(data,offset,points*2), heights=new Int8Array(data,offset+points*4+(count-1)*points,points);
    const centre=Array.from({length:points},(_,i)=>[flat[2*i]*step*scale[count-1],flat[2*i+1]*step*scale[count-1]]);
    return lanesOf(centre,Array.from(heights,v=>v*lift),closed,count,pitch);
  });
  // The model leaves an eighth of a diameter between cords for its contact check. Real cords in a
  // bundle touch, so they are drawn thick enough to close that gap (crossings stay clear of each other).
  return centred(lanes,count>1?radius*touching:radius,lines.flatMap(l=>Array(count).fill(l.closed)));
}
export async function loadShape(knot,count){
  packed??=Promise.all([get(at("index.json"),"json"),get(at("knots.bin"),"arrayBuffer")]);
  let table,data;
  try{[table,data]=await packed;}catch(error){packed=undefined;throw error;}
  return {key:knot+"/"+count,...table[knot].solid?await solidShape(knot,count):unpack(table[knot],data,count)};
}
/** A knot folded in space: its cords as they run, in the same units as the flat ones. */
const solids=new Map();
async function solidShape(knot,count){
  if(!solids.has(knot))solids.set(knot,get(new URL("../../knots/solid/"+knot+".bin",import.meta.url),"arrayBuffer"));
  let data;
  try{data=await solids.get(knot);}catch(error){solids.delete(knot);throw error;}
  const radius=.4, size=solidScale(count,radius*2,touching), lanes=solidLanes(data,count);
  return centred(lanes.map(l=>l.points.map(p=>p.map(v=>v*size))),count>1?radius*touching:radius,lanes.map(l=>l.closed));
}

/**
 * Knots with one picture only: those whose loops are part of the finished form (see knots/tighten.mjs),
 * and the solid ones, which are drawn tight to begin with.
 */
export const loose=new Set(knotTypes.filter(({key,solid})=>solid||["chou","katawana","tsuyu","awaji-heart","aioi-wa"].includes(key)).map(({key})=>key));
/**
 * The knot pulled tight, for the one count being shown; null for the few that have no such picture.
 * It uses the same cord thickness as the loose shape. `frame` limits how much closer the view comes once it is tight
 * (see pulling in stage.mjs), so that a very small knot is not blown up out of proportion.
 */
export async function loadTight(knot,count){
  if(loose.has(knot))return null;
  const key=knot+"/"+count+"/tight";
  if(!pulled.has(key)){
    const [open,data]=await Promise.all([loadShape(knot,count),get(new URL("../../knots/tight/"+knot+".bin",import.meta.url),"arrayBuffer")]);
    const lanes=tightLanes(data,count), size=open.radius*2/snug;
    const shape=centred(lanes.map(l=>l.points.map(p=>p.map(v=>v*size))),open.radius,lanes.map(l=>l.closed));
    pulled.set(key,{key,tight:true,...shape,frame:shape.half.map((v,k)=>Math.max(v,open.half[k]*.6))});
  }
  return pulled.get(key);
}
const pulled=new Map();

/** Strands from the editor's compiled model, centred and thinned to what the screen can show. */
/** `bundled`: made from a standard knot, whose cords are drawn touching (see loadShape). */
export function shapeFromStrands(strands,key,bundled=false){
  const swell=bundled&&strands.length>1?touching:1;
  const low=[Infinity,Infinity,Infinity], high=[-Infinity,-Infinity,-Infinity];
  for(const {points,radius} of strands)for(const p of points)for(let k=0;k<3;k++){low[k]=Math.min(low[k],p[k]-radius);high[k]=Math.max(high[k],p[k]+radius);}
  const centre=low.map((v,k)=>(v+high[k])/2);
  return {key,radius:(strands[0]?.radius??.4)*swell,radii:strands.map(s=>s.radius*swell),half:high.map((v,k)=>v-centre[k]),closed:strands.map(s=>Boolean(s.closed)),
    lanes:strands.map(({points})=>{
      const every=Math.max(1,Math.floor(points.length/500));
      return Float32Array.from(points.filter((_,i)=>i%every===0||i===points.length-1).flatMap(p=>p.map((v,k)=>v-centre[k])));
    })};
}
