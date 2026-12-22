// 結びの型. Each type is a research trace with recorded over/under order
// (experiments/catalog). The parallel bundle for a chosen count is generated
// by experiments/tokyo/bundle.mjs, which also checks contact and bend limits
// and enlarges the knot when the strands no longer fit.
import {buildBundle} from "../../experiments/tokyo/bundle.mjs";
import {palette} from "./domain.mjs";

/** Shown in the add panel. `note` states the scope of the source, not a guarantee. */
export const knotTypes=[
  {key:"awaji",label:"あわじ結び",note:"津田水引折型の図の交差順",source:"https://mizuhiki.jp/mizuhikiasobi/img/awajimusubi_1.gif",by:"津田水引折型"},
  {key:"hugging",label:"抱きあわじ結び",note:"2束。立体の配置は未確認",bundles:2,source:"https://www.walkerplus.com/article/1006504/",by:"ウォーカープラス"},
  {key:"eight",label:"8の字結び",note:"本数が多いと大きくなる",source:"https://mizuhiki-washilabo.com/",by:"水引和紙ラボ"},
  {key:"reef",label:"真結び",note:"2束。締めた状態は対象外",bundles:2,source:"https://www.animatedknots.com/square-knot",by:"Animated Knots（ロープの図）"}
];
export const knotLabel=key=>knotTypes.find(type=>type.key===key)?.label??"結び";

/** Generate the scene of `count` parallel strands per bundle for a trace. */
export function knotScene(trace,count,{diameter=.8,gap=.25}={}){
  const colors=palette.map(p=>p[1]);
  const recipe=Array.isArray(trace.strands)?
    {format:"mizuhiki-bundle",version:2,template:trace.id,fit:"grow",
      groups:trace.strands.map((strand,index)=>({id:strand.id,count,diameter,gap,
        // The second bundle starts further along the palette so the two read apart.
        colors:colors.slice(index*3).concat(colors.slice(0,index*3))}))}:
    {format:"mizuhiki-bundle",version:1,template:trace.id,count,diameter,gap,fit:"grow",colors};
  return buildBundle(trace,recipe).scene;
}

/** Shift a generated scene so its left edge sits at `left` (x) and its centre at `y`, in scene units. */
export function besideScene(scene,left,y){
  const xs=[],ys=[];
  for(const part of scene.parts)for(const path of part.paths){
    for(const p of [path.start,...path.segments.map(s=>s.to)]){xs.push(p[0]);ys.push(p[1]);}
  }
  return [left-Math.min(...xs),y-(Math.min(...ys)+Math.max(...ys))/2];
}
