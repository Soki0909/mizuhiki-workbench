// 結びの型。名前・系統・出典と、型から本数ぶんの平行束を作る入口。
// 線と交差の上下は product/knots/traces、束の生成は weave.mjs。調べた名前の全体は product/docs/knots.md。
import {buildBundle} from "../../experiments/tokyo/bundle.mjs";
import {sampledScene} from "../../experiments/catalog/observations.mjs";
import {compileScene} from "../../experiments/scene/format.mjs";
import {weaveScene} from "./weave.mjs";
import {solidScale,lighten} from "./solid.mjs";
import {palette} from "./domain.mjs";

export const families=[
  {key:"awaji",label:"あわじ"},{key:"ume",label:"梅・花・葉"},{key:"matsu",label:"松"},{key:"kame",label:"亀・袈裟"},
  {key:"kumi",label:"相生・籠目"},{key:"rittai",label:"立体"},{key:"kazari",label:"叶・総角"},{key:"kihon",label:"結び切り・蝶"}
];
const liner=page=>({source:"https://mizuhikiliner.com/"+page+"/",by:"水引ライナー"});
const rope={source:"https://www.animatedknots.com/square-knot",by:"Animated Knots（ロープの図）"};
const joined="端は裏で留めます。留める位置は描いていません。";
/**
 * `note` says what was checked and what was not; it is not a guarantee that the knot holds.
 * `like`: looks the same as that knot from the front, so it is not offered in the lists.
 * `aka`: other names of the same knot. `bundles`: independent bundles of cords.
 * `solid`: folded or wrapped in space rather than laid flat, so it has no order of crossings: every cord is kept as it runs
 * (see solid.mjs). It is already drawn as tight as it goes.
 */
export const knotTypes=[
  {key:"awaji",family:"awaji",label:"あわじ結び",aka:"あわび結び",...liner("online-seminar1-awaji")},
  {key:"gyaku",family:"awaji",label:"逆あわじ結び",aka:"逆あわび結び",note:"包み紙の筒を通す前の、ゆるめた形です。交差の上下は図に合わせています。",source:"https://files.eric.ed.gov/fulltext/ED429023.pdf#page=42",by:"小林一夫（Tora no Maki III 転載）"},
  {key:"renzoku3",family:"awaji",label:"連続あわじ 三連",aka:"あわじつなぎ",note:"あわじを三つつなぎ、両端を閉じた形です。"+joined,...liner("online-seminar1-awaji")},
  {key:"renzoku5",family:"awaji",label:"連続あわじ 五連",aka:"あわじつなぎ",note:"あわじを五つつなぎ、両端を閉じた形です。"+joined,...liner("online-seminar1-awaji")},
  {key:"awaji-tate",family:"awaji",label:"あわじ 縦連続",aka:"縦つなぎ",note:"あわじを縦に三段つないだ形です。段ごとに、上になる側が左右で入れ替わります。",source:"http://mizuhikiart.jp/2022/06/29/kiso-awajitate/",by:"政華流水引アート"},
  {key:"awaji-heart",family:"awaji",label:"あわじのハート",aka:"",note:"あわじの両端を外から回し、下で一度交差させた形です。",source:"https://mizuhiki-kaka.com/mizuhiki-process-awaji-heart/",by:"水引工房花果"},
  {key:"hana-awaji",family:"awaji",label:"花淡路結び",note:"あわじの左右に輪を一つずつ足した形です。",source:"http://mizuhikiart.jp/2025/01/05/kiso-hana-and-hana_awaji/",by:"政華流水引アート"},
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
  {key:"hana",family:"ume",label:"華結び",note:"五つの輪から、両端を下へ出した形です。",source:"http://mizuhikiart.jp/2025/01/05/kiso-hana-and-hana_awaji/",by:"政華流水引アート"},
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
  {key:"wreath",family:"kumi",label:"リース",aka:"輪飾り・ターバン組み",note:"一束で三周し、外に七つの山ができる輪です。実物の写真から組み方を読みました。輪の太さは目安です。"+joined,source:"https://en.wikipedia.org/wiki/Turk%27s_head_knot",by:"Wikipedia（組みの構造）"},
  {key:"kake",family:"kumi",label:"かけ結び",...liner("geometric-knot")},
  {key:"tama",family:"rittai",solid:true,label:"玉結び",aka:"あわじ玉・水引玉",note:"菜の花結びを球に丸めた形です。実物で同じ道を何周もたどるところを、本数で表しています。中は空で、芯は入れていません。"+joined,source:"https://daruma808.com/mizuhiki-tamamusubi/",by:"daruma808.com"},
  {key:"wa",family:"rittai",solid:true,label:"三つ編みの輪",aka:"ナプキンリング",note:"三つ編みを、一束でひと続きの輪にした形です。端の始末は実物と違います。"+joined,source:"https://handcafe.jp/note/new-year-napkin-ring-mizuhiki/",by:"ハンドカフェ"},
  {key:"yotsu-maru",family:"rittai",solid:true,label:"丸四つ畳み",aka:"四つ組み",bundles:2,note:"十字に置いた二束を、同じ回りで七段重ねた形です。段ごとに少しずつねじれます。",source:"http://mizuhikiart.jp/2023/09/19/kiso-yotu_gumi/",by:"政華流水引アート"},
  {key:"yotsu-kaku",family:"rittai",solid:true,label:"角四つ畳み",bundles:2,note:"十字に置いた二束を、一段ごとに回りを逆にして七段重ねた形です。",source:"https://ameblo.jp/knot-open/entry-12817594992.html",by:"knot-open（紐の手順）"},
  {key:"ishidatami",family:"rittai",solid:true,label:"石畳結び",aka:"四つ畳みの一段・小さな熨斗",bundles:2,note:"二束を十字に折り重ねた一段だけの形です。端は四方へ出ます。",source:"https://daruma808.com/mizuhiki-little-noshi-2/",by:"daruma808.com"},
  {key:"yotsuami-maru",family:"rittai",solid:true,label:"丸四つ編み",bundles:2,note:"二つ折りにした二束を、丸い棒に編んだ形です。",source:"https://misamisa.me/324",by:"misamisa.me（紐の手順）"},
  {key:"yotsuami-hira",family:"rittai",solid:true,label:"平四つ編み",bundles:2,note:"二つ折りにした二束を、平らに編んだ形です。左の端を下・上・下と通すことを繰り返します。",source:"https://www.youtube.com/watch?v=KxE_43lkBuk",by:"YouTube の手順動画"},
  {key:"hira",family:"rittai",solid:true,label:"平結び",bundles:2,note:"芯の束に、もう一束を左右交互に六段結んだ形です。",source:"https://mizuhikiliner.com/shippo_pattern/",by:"水引ライナー"},
  {key:"nejiri",family:"rittai",solid:true,label:"ねじり結び",aka:"らせん結び",bundles:2,note:"平結びを、いつも同じ側から七段結んだ形です。ねじれの強さは目安です。",source:"https://mizuhikiliner.com/shippo_pattern/",by:"水引ライナー"},
  {key:"hana-ori",family:"rittai",solid:true,label:"折りたたむ花 立ち",note:"中心を五角に組み、花びらを一枚ずつ立てた形です。"+joined,source:"https://mizuhikiliner.com/flower-knot1/",by:"水引ライナー"},
  {key:"hana-ori-hira",family:"rittai",solid:true,label:"折りたたむ花 平",note:"中心を五角に組み、花びらを平らに開いた形です。"+joined,source:"https://mizuhikiliner.com/flower-knot1/",by:"水引ライナー"},
  {key:"oinonami",family:"rittai",solid:true,label:"老いの波",aka:"くるくる・らせん",note:"棒に巻いて抜いた、らせんの飾りです。結びではありません。巻く太さと長さは目安です。",source:"https://mizuhikiliner.com/flower-knot2/",by:"水引ライナー"},
  {key:"kanou1",family:"kazari",solid:true,label:"叶結び 一つ輪",aka:"かのう結び",note:"表に「口」、裏に「十」の形が出ます。",source:"https://mizuhikiliner.com/square-cross-knot/",by:"水引ライナー"},
  {key:"kanou2",family:"kazari",solid:true,label:"叶結び 二つ輪",aka:"二重叶結び・リボン叶",note:"表に「口」、裏に「十」の形が出て、輪が左右に付きます。",source:"https://polalop.com/2026/08/09/double-cross-knot/",by:"polalop.com（紐の手順）"},
  {key:"kanou3",family:"kazari",solid:true,label:"叶結び 三つ輪",aka:"竹結び・石菖結び・シトラスリボン",note:"表に「口」、裏に「十」の形が出て、輪が三つ付きます。",source:"https://polalop.com/2023/06/01/chinese-flower-knot-3-petal/",by:"polalop.com（紐の手順）"},
  {key:"agemaki",family:"kazari",solid:true,label:"総角結び",aka:"揚巻結び・あげまき（入型）",note:"左右の輪を、向かいの結び目から引き出した形です。",source:"https://polalop.com/2025/01/28/japanese-agemaki-knot-iri-gata/",by:"polalop.com（紐の手順）"},
  {key:"agemaki-hito",family:"kazari",solid:true,label:"総角結び 人型",aka:"人型の揚巻",note:"総角（入型）を鏡に映した形です。",source:"https://polalop.com/2024/05/27/japanese-agemaki-knot/",by:"polalop.com（紐の手順）"},
  {key:"kichou",family:"kazari",solid:true,label:"几帳結び",aka:"",note:"折り返しを隣の折り返しへ順に通し、最後の一つで最初を抱えた形です。",source:"https://polalop.com/2022/10/11/chinese-flower-knot/",by:"polalop.com（紐の手順）"},
  {key:"kiku",family:"kazari",solid:true,label:"菊結び",aka:"吉祥結び",note:"三つの輪と端の組を、同じ回りで二段折り重ねた形です。間に小さな輪が四つ出ます。",source:"https://polalop.com/2025/09/06/japanese-kiku-musubi/",by:"polalop.com（紐の手順）"},
  {key:"biwa",family:"kazari",solid:true,label:"琵琶結び",aka:"ピパノット・しずく",note:"八の字を三回、前の輪の内側へ重ねて首に巻き下ろした形です。実物の写真から重なりを読みました。端は裏に隠れます。",source:"https://cuckoo4design.com/easy-macrame-pipa-knot-wall-hanging/",by:"Cuckoo4Design（紐の手順・英語）"},
  {key:"tsuyu",family:"kazari",label:"つゆ結び",aka:"露結び・スネークノット",note:"一つだけ結んだ形です。続けて結ぶと蛇腹の紐になります。",source:"https://polalop.com/2023/01/23/tibetan-snake-knot/",by:"polalop.com（紐の手順）"},
  {key:"koma",family:"kihon",label:"こま結び",aka:"真結び・結び切り・本結び",bundles:2,note:"締める前のゆるめた形です。交差の順は本結びの図に合わせました。",...rope},
  {key:"chou",family:"kihon",label:"蝶結び",aka:"もろわな結び・花結び",bundles:2,note:"締める前のゆるめた形です。こま結びの最後を、両方とも輪にして引き出した組み立てで、図からの写しではありません。",...rope},
  {key:"katawana",family:"kihon",label:"片わな結び",bundles:2,note:"締める前のゆるめた形です。こま結びの最後を、片方だけ輪にして引き出した組み立てで、図からの写しではありません。",...rope},
  {key:"hitotsu",family:"kihon",label:"ひとつ結び",aka:"ひとえ結び",...liner("online-seminar1-easy")},
  {key:"eight",family:"kihon",label:"8の字結び",source:"https://mizuhiki-washilabo.com/",by:"水引和紙ラボ"}
];
export const knotLabel=key=>knotTypes.find(type=>type.key===key)?.label??(key==="reef"?"真結び":"結び");

/** How much thicker than modelled the cords of a bundle are drawn, so that they touch (see studio/shapes.mjs). */
export const touching=1.16;
/** Scene of a solid knot from its cords (solidLanes). They cross in every direction, so no crossing is registered. */
function solidScene(trace,count,colors,{diameter}){
  const size=solidScale(count,diameter,touching), many=trace.strands.length>1, {lanes}=lighten(trace.lanes);
  const scene=sampledScene({id:"bundle-"+trace.id,crossings:[],strands:lanes.map(({points},i)=>({id:(many?trace.strands[Math.floor(i/count)].id+".":"")+"M"+(i%count+1),
    radius:diameter/2,color:colors[i],points:points.map(p=>p.map(v=>v*size))})),
    provenance:{kind:"generated",source:trace.source,note:[trace.id+" の通り道から計算した紐の束。",trace.scope].filter(Boolean).join(" ")}});
  scene.cords.forEach((cord,i)=>{if(lanes[i].closed)cord.closed=true;});
  compileScene(scene);
  return scene;
}

/** Generate the scene of `count` parallel strands per bundle for a trace. */
export function knotScene(trace,count,{diameter=.8,gap=diameter*.125,colors:chosen}={}){
  const colors=chosen??palette.map(p=>p[1]);
  // The second bundle starts further along the palette so the two read apart.
  const colour=(bundle,lane)=>chosen?chosen[bundle*count+lane]:colors[(bundle*3+lane)%colors.length];
  if(trace.version>=2){
    const each=trace.strands.flatMap((_,b)=>Array.from({length:count},(_,i)=>colour(b,i)));
    return trace.version===3?solidScene(trace,count,each,{diameter}):weaveScene(trace,count,each,{diameter,gap});
  }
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
