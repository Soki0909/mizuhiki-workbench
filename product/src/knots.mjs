// 結びの型. Each type is a research trace with recorded over/under order
// (experiments/catalog). The parallel bundle for a chosen count is generated
// by experiments/tokyo/bundle.mjs, which also checks contact and bend limits.
import {buildBundle} from "../../experiments/tokyo/bundle.mjs";
import {palette} from "./domain.mjs";

/** Shown in the add panel. `note` states the scope of the source, not a guarantee. */
export const knotTypes=[
  {key:"awaji",label:"あわじ結び",standard:true,note:"津田水引折型の図の交差順",source:"https://mizuhiki.jp/mizuhikiasobi/img/awajimusubi_1.gif",by:"津田水引折型"},
  {key:"ume",label:"梅結び",standard:true,note:"表側の経路だけ",source:"https://mizuhiki.jp/mizuhikiasobi/img/umemusubi_musubikata.jpg",by:"津田水引折型"},
  {key:"hugging",label:"抱きあわじ結び",standard:true,note:"2束。立体の配置は未確認",bundles:2,source:"https://www.walkerplus.com/article/1006504/",by:"ウォーカープラス"},
  {key:"koma",label:"こま結び",standard:true,note:"2束。包みの表側だけ",bundles:2,source:"https://files.eric.ed.gov/fulltext/ED429023.pdf#page=42",by:"小林一夫（Tora no Maki III 転載）"},
  {key:"eight",label:"8の字結び",standard:true,note:"和紙ラボTOKYOの写真の交差順",source:"https://mizuhiki-washilabo.com/",by:"水引和紙ラボ"},
  {key:"reef",label:"真結び",note:"2束。締めた状態は対象外",bundles:2,source:"https://www.animatedknots.com/square-knot",by:"Animated Knots（ロープの図）"}
];
export const knotLabel=key=>knotTypes.find(type=>type.key===key)?.label??"結び";

/** Generate the scene of `count` parallel strands per bundle for a trace. */
export function knotScene(trace,count,{diameter=.8,gap=diameter*.125,colors:chosen}={}){
  const colors=chosen??palette.map(p=>p[1]);
  // A standard knot (product/knots) records how thick its cords may be for each count.
  // `fill` assumes a gap of an eighth of a diameter; works made earlier use wider gaps and get a larger knot.
  // Scaling the trace instead of the cords keeps the material size the maker works with.
  const fill=trace.fill?.[count];
  const shape=fill?scaledTrace(trace,(diameter+gap)/(1.125*fill)):trace;
  const fit=fill?"fixed":"grow";
  const recipe=Array.isArray(shape.strands)?
    {format:"mizuhiki-bundle",version:2,template:shape.id,fit,
      groups:shape.strands.map((strand,index)=>({id:strand.id,count,diameter,gap,
        // The second bundle starts further along the palette so the two read apart.
        colors:chosen?chosen.slice(index*count,(index+1)*count):colors.slice(index*3).concat(colors.slice(0,index*3))}))}:
    {format:"mizuhiki-bundle",version:1,template:shape.id,count,diameter,gap,fit,colors};
  return buildBundle(shape,recipe).scene;
}
function scaledTrace(trace,k){
  // The sampler works in millimetre-like units, so the points themselves are scaled, not a view of them.
  const points=list=>list.map(p=>p.map(v=>v*k));
  return Array.isArray(trace.strands)?
    {...trace,strands:trace.strands.map(s=>({...s,points:points(s.points)})),crossings:trace.crossings.map(c=>({...c,xy:c.xy.map(v=>v*k)}))}:
    {...trace,points:points(trace.points)};
}

/** Shift a generated scene so its left edge sits at `left` (x) and its centre at `y`, in scene units. */
export function besideScene(scene,left,y){
  const xs=[],ys=[];
  for(const part of scene.parts)for(const path of part.paths){
    for(const p of [path.start,...path.segments.map(s=>s.to)]){xs.push(p[0]);ys.push(p[1]);}
  }
  return [left-Math.min(...xs),y-(Math.min(...ys)+Math.max(...ys))/2];
}
