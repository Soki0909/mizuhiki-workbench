// 水引1本の色と種類。文字列一つで表すので、色を配る・並べ替える・比べる処理は一色のときと変わらない。
//   #rrggbb              絹巻（見本の金銀は金属）
//   #rrggbb-種類         一色の種類
//   #rrggbb-種類-rrggbb  二色の種類
// 種類の名は売り場でよく使われるもの。作りの説明は有高扇山堂「水引の種類について」を参照した
// （https://shop.aritaka.jp/?mode=f7 、2026-12-27）。名と作りは店によって違うことがある。
import {isMetal,nameOf as nameOfHex} from "./swatches.mjs";

export const kinds=[
  {key:"silk",label:"絹巻",note:"細い糸を巻いた、やわらかな艶。"},
  {key:"paper",label:"色水引",note:"和紙のこよりを染めた、艶のない水引。"},
  {key:"film",label:"光",note:"フィルムを巻いた、金属のような光沢。"},
  {key:"lame",label:"羽衣",note:"糸に細いフィルムを添えた、ラメの光。"},
  {key:"wound",label:"曙",note:"フィルムの上に、糸を間をあけて巻いた二色。",two:["巻いた糸","下地"]},
  {key:"half",label:"染め分け",note:"中ほどで色が変わる二色。紅白など。",two:["片側","もう片側"]}
];
const pattern=/^#[0-9a-f]{6}(?:-(?:paper|film|lame)|-(?:wound|half)-[0-9a-f]{6})?$/;
export const validCord=cord=>typeof cord==="string"&&pattern.test(cord);
export const baseOf=cord=>cord.slice(0,7);
export const isPlain=cord=>cord.length===7;
export function parseCord(cord){
  const [,kind="silk",second]=cord.split("-");
  return {base:baseOf(cord),kind,second:second?"#"+second:null};
}
export function makeCord({base,kind="silk",second}){
  const two=kinds.find(k=>k.key===kind).two;
  return kind==="silk"?base:base+"-"+kind+(two?"-"+(second??"#fbfaf6").slice(1):"");
}
export function nameOf(cord){
  const {base,kind,second}=parseCord(cord), name=nameOfHex(base)+(second?"×"+nameOfHex(second):"");
  return kind==="silk"?name:name+"（"+kinds.find(k=>k.key===kind).label+"）";
}
/** Give an element the look of a cord; the stylesheets draw each kind from these. */
export function dress(node,cord){
  const {base,kind,second}=parseCord(cord), look=kind==="silk"&&isMetal(base)||kind==="film"?"metal":kind;
  node.style.setProperty("--c",base);node.style.setProperty("--d",second??base);
  if(look==="silk")delete node.dataset.kind;else node.dataset.kind=look;
}
const looks=["silk","metal","film","lame","paper","wound","half"];
/** Number of the look in the cord shader. */
export const lookOf=cord=>{const {base,kind}=parseCord(cord);return looks.indexOf(kind==="silk"&&isMetal(base)?"metal":kind);};
