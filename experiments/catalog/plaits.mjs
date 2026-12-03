import {compileScene} from "../scene/format.mjs";

const palette = ["#a74657","#c38933","#28786c","#575d9a"];

export const plaitRecipes = [
  {id:"plait-three",count:3,word:[1,-2,1,-2,1,-2],
    source:"https://minne.com/items/45717541",
    note:"水引3本の三つ編みの模式形。外側を交互に中央の上へ移す。端の金具・固定は省略。"},
  {id:"plait-four-flat",count:4,word:[3,1,1,-2,3,1,-2,3],
    source:"https://misamisa.me/269",
    note:"平四つ編みの開始と上・下・上の反復をモデル化。糸の工程と水引での使用例を照合した計算形。"}
];

// An integer identifies neighboring positions, starting at 1. A positive
// crossing puts the cord entering from the left above its neighbor.
export function makePlait({id,source,note,count,word}) {
  if (!Number.isInteger(count) || count < 2 || !Array.isArray(word) ||
      !word.length || word.some(step=>!Number.isInteger(step) || !step || Math.abs(step) >= count)) {
    throw new Error("Invalid plait crossing word: "+id);
  }
  const separation = 3.4, advance = 6.2, depth = 1.25;
  const x = position=>(position-(count-1)/2)*separation;
  const paths = Array.from({length:count},(_,i)=>({id:"cord-"+(i+1),start:[x(i),0,0],segments:[]}));
  const order = [...paths];
  const crossings = word.map((step,i)=>{
    const left = Math.abs(step)-1, right = left+1;
    const above = step > 0 ? left : right;
    const below = step > 0 ? right : left;
    const segment = "step-"+(i+1), axis = [0,0,1];
    const y = -i*advance;
    order.forEach((path,position)=>{
      const target = position === left ? right : position === right ? left : position;
      const to = [x(target),y-advance,0];
      if (position === target) {
        path.segments.push({id:segment,kind:"line",to});
        return;
      }
      const z = (position === above ? 1 : -1)*depth*4/3;
      path.segments.push({id:segment,kind:"cubic",controls:[[x(position),y-advance/3,z],
        [x(target),y-advance*2/3,z]],to});
    });
    const ref = position=>({path:order[position].id,segment,t:0.5});
    const hit = {id:segment,axis,over:ref(above),under:ref(below)};
    [order[left],order[right]] = [order[right],order[left]];
    return hit;
  });
  const scene = {format:"mizuhiki-scene",version:1,units:"design",parts:[
    {id,paths,crossings,provenance:{kind:"generated",source,note}}
  ],instances:[{id:"main",part:id,translation:[0,0,0],rotation:[0,0,0,1],scale:1}],
  cords:paths.map(({id:path},i)=>({id:path,color:palette[i%palette.length],radius:0.32,closed:false,route:[{instance:"main",path}]})),
  crossings:[]};
  compileScene(scene);
  return scene;
}
