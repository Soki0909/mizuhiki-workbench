// 結びの型。名前・系統・出典と、型から本数ぶんの平行束を作る入口。
// 線と交差の上下は product/knots/traces、束の生成は weave.mjs。調べた名前の全体は product/docs/knots.md。
import {buildBundle} from "../../experiments/tokyo/bundle.mjs";
import {weaveScene} from "./weave.mjs";
import {palette} from "./domain.mjs";

export const families=[
  {key:"awaji",label:"あわじ"},{key:"ume",label:"梅・花・葉"},{key:"matsu",label:"松"},{key:"kame",label:"亀・袈裟"},
  {key:"kumi",label:"相生・籠目"},{key:"kihon",label:"結び切り・蝶"}
];
const liner=page=>({source:"https://mizuhikiliner.com/"+page+"/",by:"水引ライナー"});
const rope={source:"https://www.animatedknots.com/square-knot",by:"Animated Knots（ロープの図）"};
const joined="端は裏で留めます。留める位置は描いていません。";
/**
 * `note` says what was checked and what was not; it is not a guarantee that the knot holds.
 * `like`: looks the same as that knot from the front, so it is not offered in the lists.
 * `aka`: other names of the same knot. `bundles`: independent bundles of cords.
 */
export const knotTypes=[
  {key:"awaji",family:"awaji",label:"あわじ結び",aka:"あわび結び",...liner("online-seminar1-awaji")},
  {key:"gyaku",family:"awaji",label:"逆あわじ結び",aka:"逆あわび結び",note:"包み紙の筒を通す前の、ゆるめた形です。交差の上下は図に合わせています。",source:"https://files.eric.ed.gov/fulltext/ED429023.pdf#page=42",by:"小林一夫（Tora no Maki III 転載）"},
  {key:"renzoku3",family:"awaji",label:"連続あわじ 三連",aka:"あわじつなぎ",note:"あわじを三つつなぎ、両端を閉じた形です。"+joined,...liner("online-seminar1-awaji")},
  {key:"renzoku5",family:"awaji",label:"連続あわじ 五連",aka:"あわじつなぎ",note:"あわじを五つつなぎ、両端を閉じた形です。"+joined,...liner("online-seminar1-awaji")},
  {key:"hugging",family:"awaji",label:"抱きあわじ結び",bundles:2,...liner("online-seminar1-awaji")},
  {key:"hugging3",family:"awaji",label:"連続抱きあわじ",bundles:2,note:"抱きあわじを三つつないだ形です。",...liner("online-seminar1-awaji")},
  {key:"ume",family:"ume",label:"梅結び",note:"最も一般的な梅結びです。"+joined,...liner("plum-flower-knot1")},
  {key:"ume-self1",family:"ume",label:"自立梅 一",note:"端を組み込み、留めなくても形を保ちやすくした梅です。端は輪の上を通ります。",...liner("plum-flower-knot1")},
  {key:"ume-self2",family:"ume",label:"自立梅 二",note:"端を組み込み、留めなくても形を保ちやすくした梅です。端は輪の下に入ります。",...liner("plum-flower-knot1")},
  {key:"ume-odd",like:"ume",family:"ume",label:"変わり梅",note:"梅結びと線は同じで、交差の上下が一か所だけ違います。"+joined,...liner("plum-flower-knot1")},
  {key:"hiraume",family:"ume",label:"平梅",note:"端を外へ出した梅です。",...liner("plum-flower-knot2")},
  {key:"ume-rare",family:"ume",label:"希有な梅",note:joined,...liner("plum-flower-knot2")},
  {key:"oikake",family:"ume",label:"追いかけ梅",note:joined,...liner("plum-flower-knot3")},
  {key:"nanohana",family:"ume",label:"菜の花結び",note:joined,...liner("online-seminar1-nanohana")},
  {key:"ha",family:"ume",label:"葉結び",aka:"葉っぱ結び",note:"三段の葉です。上下は右側の手順の説明に従い、左側も同じ手順としました。",source:"https://mizuhiki-kaka.com/happa-knot",by:"mizuhiki-kaka.com"},
  {key:"matsu",family:"matsu",label:"松結び",...liner("pine_tree_knot1")},
  {key:"matsu2",family:"matsu",label:"松結び 二束",bundles:2,...liner("pine_tree_knot1")},
  {key:"matsu-old",family:"matsu",label:"変幻自在松",...liner("pine_tree_knot2")},
  {key:"matsu-awaji",family:"matsu",label:"古典松 あわじ",note:"端の巻き飾りは含みません。",...liner("pine_tree_knot2")},
  {key:"matsu-nuki",family:"matsu",label:"古典松 抜き",note:"端の巻き飾りは含みません。",...liner("pine_tree_knot2")},
  {key:"kame",family:"kame",label:"亀の子結び",aka:"亀結び",...liner("turtle-knot")},
  {key:"kame3",family:"kame",label:"連続亀の子 三連",note:joined,...liner("turtle-knot")},
  {key:"kesa",family:"kame",label:"袈裟結び 小",note:joined,...liner("sutra-knot")},
  {key:"kesa6",family:"kame",label:"袈裟結び",note:joined,...liner("sutra-knot")},
  {key:"aioi-open",family:"kumi",label:"相生結び",aka:"相老結び・永遠結び",bundles:2,note:"二束が絡み合い、四つの端が角から出る基本形です。",source:"http://mizuhikiart.jp/2023/03/08/kiso-aioi-musubi/",by:"政華流水引アート"},
  {key:"aioi-large",family:"kumi",label:"相生結び 大",bundles:2,note:"基本形の端を、もう一度ずつ通した形です。",source:"http://mizuhikiart.jp/2023/03/08/kiso-aioi-musubi/",by:"政華流水引アート"},
  {key:"aioi",family:"kumi",label:"相生結び 閉じ",aka:"髪飾り結び",note:joined,...liner("conjugate_knot")},
  {key:"aioi2",family:"kumi",label:"二重相生 閉じ",note:joined,...liner("conjugate_knot")},
  {key:"kagome10",family:"kumi",label:"籠目 十",aka:"かごめ結び",note:"交点が十か所の籠目です。"+joined,...liner("pentagonal-knot")},
  {key:"kagome15",family:"kumi",label:"籠目 十五",aka:"かごめ結び",note:"交点が十五か所の籠目です。"+joined,...liner("pentagonal-knot")},
  {key:"kagome10-nuki",family:"kumi",label:"抜き籠目 十",note:"籠目 十の、外側の五か所を絡めない形です。"+joined,...liner("pentagonal-knot")},
  {key:"kagome15-nuki",family:"kumi",label:"抜き籠目 十五",note:"籠目 十五の、外側の五か所を絡めない形です。"+joined,...liner("pentagonal-knot")},
  {key:"kake",family:"kumi",label:"かけ結び",...liner("geometric-knot")},
  {key:"koma",family:"kihon",label:"こま結び",aka:"真結び・結び切り・本結び",bundles:2,note:"締める前のゆるめた形です。交差の順は本結びの図に合わせました。",...rope},
  {key:"chou",family:"kihon",label:"蝶結び",aka:"もろわな結び・花結び",bundles:2,note:"締める前のゆるめた形です。こま結びの最後を、両方とも輪にして引き出した組み立てで、図からの写しではありません。",...rope},
  {key:"katawana",family:"kihon",label:"片わな結び",bundles:2,note:"締める前のゆるめた形です。こま結びの最後を、片方だけ輪にして引き出した組み立てで、図からの写しではありません。",...rope},
  {key:"hitotsu",family:"kihon",label:"ひとつ結び",aka:"ひとえ結び",...liner("online-seminar1-easy")},
  {key:"eight",family:"kihon",label:"8の字結び",source:"https://mizuhiki-washilabo.com/",by:"水引和紙ラボ"}
];
export const knotLabel=key=>knotTypes.find(type=>type.key===key)?.label??(key==="reef"?"真結び":"結び");

/** Generate the scene of `count` parallel strands per bundle for a trace. */
export function knotScene(trace,count,{diameter=.8,gap=diameter*.125,colors:chosen}={}){
  const colors=chosen??palette.map(p=>p[1]);
  // The second bundle starts further along the palette so the two read apart.
  const colour=(bundle,lane)=>chosen?chosen[bundle*count+lane]:colors[(bundle*3+lane)%colors.length];
  if(trace.version===2)return weaveScene(trace,count,trace.strands.flatMap((_,b)=>Array.from({length:count},(_,i)=>colour(b,i))),{diameter,gap});
  // Research traces, still used by works made from earlier versions of the app.
  const base={format:"mizuhiki-bundle",template:trace.id,fit:"grow"};
  return buildBundle(trace,Array.isArray(trace.strands)?
    {...base,version:2,groups:trace.strands.map(({id},b)=>({id,count,diameter,gap,colors:Array.from({length:count},(_,i)=>colour(b,i))}))}:
    {...base,version:1,count,diameter,gap,colors}).scene;
}

/** Shift a generated scene so its left edge sits at `left` (x) and its centre at `y`, in scene units. */
export function besideScene(scene,left,y){
  const xs=[],ys=[];
  for(const part of scene.parts)for(const path of part.paths){
    for(const p of [path.start,...path.segments.map(s=>s.to)]){xs.push(p[0]);ys.push(p[1]);}
  }
  return [left-Math.min(...xs),y-(Math.min(...ys)+Math.max(...ys))/2];
}
