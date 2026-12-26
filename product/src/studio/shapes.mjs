import {lanesOf} from "../weave.mjs";
/** Cords of a standard knot are drawn this much thicker than modelled, so that they touch (see loadShape). */
export const touching=1.125;
// Cord centre lines ready to draw: the packed standard knots, or the strands of a compiled work.
const at=name=>new URL("../../knots/shapes/"+name,import.meta.url);
async function get(url,kind){const r=await fetch(url);if(!r.ok)throw new Error("結びの形を読み込めません。接続を確認して開き直してください。");return r[kind]();}
let packed;
/** One knot out of the packed table (see product/knots/pack.mjs), with its lanes centred. */
export function unpack(entry,data,count){
  const {radius,pitch,lift,step,scale,lines}=entry, lanes=lines.flatMap(({closed,points,offset})=>{
    const flat=new Int16Array(data,offset,points*2), heights=new Int8Array(data,offset+points*4+(count-1)*points,points);
    const centre=Array.from({length:points},(_,i)=>[flat[2*i]*step*scale[count-1],flat[2*i+1]*step*scale[count-1]]);
    return lanesOf(centre,Array.from(heights,v=>v*lift),closed,count,pitch);
  });
  const all=lanes.flat(), low=[0,1,2].map(k=>Math.min(...all.map(p=>p[k]))), high=[0,1,2].map(k=>Math.max(...all.map(p=>p[k]))), middle=low.map((v,k)=>(v+high[k])/2);
  // The model leaves an eighth of a diameter between cords for its contact check. Real cords in a
  // bundle touch, so they are drawn thick enough to close that gap (crossings stay clear of each other).
  return {radius:count>1?radius*touching:radius,half:high.map((v,k)=>v-middle[k]),closed:lines.flatMap(l=>Array(count).fill(l.closed)),
    lanes:lanes.map(line=>Float32Array.from(line.flatMap(p=>p.map((v,k)=>v-middle[k]))))};
}
export async function loadShape(knot,count){
  packed??=Promise.all([get(at("index.json"),"json"),get(at("knots.bin"),"arrayBuffer")]);
  let table,data;
  try{[table,data]=await packed;}catch(error){packed=undefined;throw error;}
  return {key:knot+"/"+count,...unpack(table[knot],data,count)};
}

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
