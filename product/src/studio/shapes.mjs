/** Cords of a standard knot are drawn this much thicker than modelled, so that they touch (see loadShape). */
export const touching=1.125;
// Cord centre lines ready to draw: the packed standard knots, or the strands of a compiled work.
let table;
const files=new Map();
const at=name=>new URL("../../knots/shapes/"+name,import.meta.url);
async function get(url,kind){const r=await fetch(url);if(!r.ok)throw new Error("結びの形を読み込めません。接続を確認して開き直してください。");return r[kind]();}
export async function loadShape(knot,count){
  table??=get(at("index.json"),"json");
  if(!files.has(knot))files.set(knot,get(at(knot+".bin"),"arrayBuffer"));
  let index,data;
  try{[index,data]=await Promise.all([table,files.get(knot)]);}
  catch(error){table=undefined;files.delete(knot);throw error;}
  const {radius,half,lanes,points,step,offset}=index[knot].counts[count];
  const raw=new Int16Array(data,offset*2,lanes*points*3);
  // The model leaves an eighth of a diameter between cords for its contact check. Real cords in a
  // bundle touch, so they are drawn thick enough to close that gap (crossings stay clear of each other).
  return {key:knot+"/"+count,radius:count>1?radius*touching:radius,half,closed:false,
    lanes:Array.from({length:lanes},(_,l)=>Float32Array.from(raw.subarray(l*points*3,(l+1)*points*3),v=>v*step))};
}
/** Fetch the other knots while nothing is happening, so the first change of knot does not wait. */
export function warmShapes(knots){for(const knot of knots)loadShape(knot,1).catch(()=>{/* Tried again when it is chosen. */});}
export const knotFacts=async knot=>{table??=get(at("index.json"),"json");return (await table)[knot];};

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
