// 色見本。横に色相、縦に淡→深。隣り合う色がなめらかに続くので、なぞって探せる。
// 名前は日本の伝統色名の一般的な呼び方で、値は画面用の目安。市販の水引の色名とは対応しない。
import {blend} from "./color.mjs";
const rows=[
  ["淡い",[["鴇色","ときいろ","#f4b3c2"],["宍色","ししいろ","#efb5a0"],["洗柿","あらいがき","#f2c9ac"],["鳥の子","とりのこ","#fbe9c2"],["若芽色","わかめいろ","#e0ebaf"],["白緑","びゃくろく","#cfe6cb"],["秘色","ひそく","#bfe0d6"],["水色","みずいろ","#bce2e8"],["空色","そらいろ","#a9d6ec"],["藤色","ふじいろ","#bfc1e3"],["薄紫","うすむらさき","#cbbfe0"],["撫子","なでしこ","#eebbcb"]]],
  ["明るい",[["薄紅","うすべに","#f0818f"],["珊瑚","さんご","#f08a72"],["杏色","あんずいろ","#f7b06a"],["玉子色","たまごいろ","#fcd575"],["若草","わかくさ","#c3d825"],["若竹","わかたけ","#68be8d"],["青磁","せいじ","#79bfae"],["白群","びゃくぐん","#74c5cf"],["勿忘草","わすれなぐさ","#7dbbe6"],["紅碧","べにみどり","#8491c3"],["藤紫","ふじむらさき","#a58fc9"],["石竹","せきちく","#e58fb4"]]],
  ["濃い",[["紅","べに","#d7123f"],["朱","しゅ","#e4502a"],["橙","だいだい","#ee7800"],["山吹","やまぶき","#f8b500"],["萌黄","もえぎ","#8fb832"],["常磐","ときわ","#12824c"],["青緑","あおみどり","#009a8e"],["浅葱","あさぎ","#0099ab"],["露草","つゆくさ","#2b8fd6"],["瑠璃","るり","#1e50a2"],["菫","すみれ","#6a4fa3"],["牡丹","ぼたん","#d6458f"]]],
  ["深い",[["蘇芳","すおう","#8e2440"],["弁柄","べんがら","#8f2e14"],["代赭","たいしゃ","#a85220"],["琥珀","こはく","#a8702a"],["苔色","こけいろ","#66792a"],["千歳緑","ちとせみどり","#2c5f41"],["鉄色","てついろ","#0b5148"],["納戸","なんど","#17637a"],["縹","はなだ","#215f93"],["紺","こん","#223a70"],["紫紺","しこん","#46224f"],["葡萄","えび","#74284f"]]],
  ["白・墨・金銀",[["白","しろ","#fbfaf6"],["生成り","きなり","#efe6d3"],["灰桜","はいざくら","#e0d2d2"],["白鼠","しろねず","#cfd3d6"],["鼠","ねず","#949495"],["鈍色","にびいろ","#64696f"],["墨","すみ","#26282b"],["金","きん","#c9a24a"],["白金","しろきん","#ddd0ab"],["赤金","あかがね","#c78a66"],["銀","ぎん","#c2c8ce"],["黒銀","くろぎん","#767d86"]]]
];
export const swatchRows=rows.map(([label,items])=>({label,items:items.map(([name,reading,hex])=>({name,reading,hex}))}));
export const swatches=swatchRows.flatMap(row=>row.items);
const names=new Map(swatches.map(s=>[s.hex,s.name]));
const readings=new Map(swatches.map(s=>[s.hex,s.reading]));
const metals=new Set(["#c9a24a","#ddd0ab","#c78a66","#c2c8ce","#767d86"]);
export const nameOf=hex=>names.get(hex.toLowerCase())??hex.toUpperCase();
export const readingOf=hex=>readings.get(hex.toLowerCase())??"";
/** 金銀の見本は金属の照りで描く。色の値だけを保存し、質感は見本から決まる。 */
export const isMetal=hex=>metals.has(hex.toLowerCase());
const c=name=>swatches.find(s=>s.name===name).hex;

/**
 * 取り合わせ。`layers` は平安装束の「襲の色目」で、表の衣から単まで外側から順に並ぶ色を、そのまま水引の並びに置く。
 * 名前・重ねる順・季節は出典の記載に従い、色の値だけを上の色見本から当てた（「青」はいまの緑）。
 * 出典: ウィキペディア「襲の色目」 https://ja.wikipedia.org/wiki/襲の色目 （2026-12-26 参照。諸説ある）
 * 「水引」の組はこのアプリで作った取り合わせ。`blend` は端から端へのぼかし、`halves` は二つに分ける。`turns` は本数ぶん繰り返す。
 * 松の雪・若葉の露・若葉は、利用者の水引の飾り（相生結び 七つ輪、玉、琵琶結び）の写真から色を当てた。
 */
const layers=(name,reading,colours)=>({name,reading,kind:"layers",stops:colours.split(" ").map(c)});
const own=(name,reading,kind,colours)=>({name,reading,kind,stops:colours.split(" ").map(c)});
export const seasons=[
  {name:"春",pairings:[
    layers("雪の下","ゆきのした","白 白 薄紅 石竹 鴇色 常磐"),
    layers("梅重ね","うめがさね","鴇色 鴇色 薄紅 紅 蘇芳 紫紺"),
    layers("花山吹","はなやまぶき","杏色 杏色 杏色 杏色 杏色 常磐"),
    layers("裏山吹","うらやまぶき","山吹 山吹 山吹 山吹 山吹 常磐")]},
  {name:"夏",pairings:[
    layers("藤","ふじ","藤紫 藤紫 薄紫 白 白 白"),
    layers("菖蒲","しょうぶ","常磐 若竹 白 薄紅 鴇色 白"),
    layers("杜若","かきつばた","藤紫 藤色 藤色 常磐 若竹 紅"),
    layers("花橘","はなたちばな","杏色 洗柿 白 常磐 若竹 白")]},
  {name:"秋冬",pairings:[
    layers("紅紅葉","くれないもみじ","紅 杏色 山吹 常磐 若竹 紅"),
    layers("櫨紅葉","はじもみじ","山吹 玉子色 杏色 紅 蘇芳 紅"),
    layers("青紅葉","あおもみじ","常磐 若竹 山吹 杏色 紅 蘇芳"),
    layers("黄菊","きぎく","蘇芳 石竹 石竹 玉子色 玉子色 常磐")]},
  {name:"通年",pairings:[
    layers("紅梅の匂","こうばいのにおい","鴇色 薄紅 薄紅 紅 紅 常磐"),
    layers("松重","まつがさね","蘇芳 石竹 萌黄 若草 若芽色 紅"),
    layers("柳","やなぎ","白 白 白 白 白 紅")]},
  {name:"水引",pairings:[
    own("紅白","こうはく","halves","紅 白"),
    own("金銀","きんぎん","halves","金 銀"),
    own("朝顔","あさがお","blend","瑠璃 紅碧 藤色 白"),
    own("墨流し","すみながし","blend","墨 鼠 白"),
    own("松の雪","まつのゆき","turns","常磐 銀"),
    own("若葉","わかば","layers","常磐 萌黄 白緑"),
    own("若葉の露","わかばのつゆ","layers","常磐 萌黄 白緑 白緑 銀")]}
];
export const pairings=seasons.flatMap(season=>season.pairings);
export const pairingNamed=name=>pairings.find(p=>p.name===name);
export function arrange({kind,stops},count){
  if(kind==="blend")return blend(stops,count);
  if(kind==="turns")return Array.from({length:count},(_,i)=>stops[i%stops.length]);
  // The first and last layers stay at the edges whatever the number of cords.
  if(kind==="layers")return Array.from({length:count},(_,i)=>stops[count===1?0:Math.round(i*(stops.length-1)/(count-1))]);
  return Array.from({length:count},(_,i)=>stops[Math.min(stops.length-1,Math.floor(i*stops.length/count))]);
}
